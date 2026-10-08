import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/socket/socket_service.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/features/auth/auth_controller.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/features/notifications/notifications_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

// The bell must only ever show the signed-in tenant's own reminders. The server
// decides that from the signed token (middleware/tenant.js), so what is checked
// here is the half the app owns: that it asks as the right tenant, that nothing
// from a previous session survives a switch, and that a slow answer for the
// tenant who just signed out cannot land in the next one's bell.

const tenantA = '66f0a1b2c3d4e5f6000000aa';
const tenantB = '66f0a1b2c3d4e5f6000000bb';

Session sessionFor(String tenantId, String slug) => Session(
      token: 'token-for-$slug',
      userId: 'user-$slug',
      name: '$slug admin',
      email: 'admin@$slug.com',
      role: 'Admin',
      tenantId: tenantId,
      tenantSlug: slug,
      tenantCategory: 'realestate',
      tenantWebhook: '',
    );

class FakeStorage extends SessionStorage {
  FakeStorage(this.saved);
  Session? saved;
  @override
  Future<Session?> read() async => saved;
  @override
  Future<void> write(Session s) async => saved = s;
  @override
  Future<void> clear() async => saved = null;
}

/// Answers each tenant with its own data, and records how it was asked.
class TenantApi implements HttpClientAdapter {
  TenantApi();

  /// Reminder rows per tenant id, as GET /contact-status/reminders returns them.
  final reminders = <String, List<Map<String, dynamic>>>{};

  /// Held open until completed, to model a slow network for one tenant.
  final slow = <String, Completer<void>>{};

  final asked = <({String path, String? tenant, String? auth})>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    final tenant = o.headers['x-tenant-id']?.toString();
    final auth = o.headers['Authorization']?.toString();
    asked.add((path: o.path, tenant: tenant, auth: auth));

    if (o.path == '/profile/login') {
      // dio hands the adapter whatever was passed as `data` — a Map here.
      final body = o.data is String
          ? jsonDecode(o.data as String) as Map<String, dynamic>
          : Map<String, dynamic>.from(o.data as Map);
      final slug = '${body['email']}'.split('@').last.split('.').first;
      final session = sessionFor(slug == 'a' ? tenantA : tenantB, slug);
      return _json({
        'token': session.token,
        'data': {
          '_id': session.userId,
          'name': session.name,
          'email': session.email,
          'role': 'Admin',
          'tenant_id': session.tenantId,
          'tenant_slug': session.tenantSlug,
          'tenant_category': session.tenantCategory,
        },
      });
    }

    final wait = slow[tenant];
    if (wait != null) await wait.future;

    if (o.path == '/contact-status/reminders') return _json(reminders[tenant] ?? const []);
    return _json(const []);
  }

  ResponseBody _json(Object body) => ResponseBody.fromString(
        jsonEncode(body),
        200,
        headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
      );
}

Map<String, dynamic> reminder(String number, String name) => {
      'channel': 'whatsapp',
      'contactId': number,
      'contactName': name,
      // Due right now, so it is inside the bell's window whenever this runs.
      'followUpAt': DateTime.now().toUtc().toIso8601String(),
      'text': 'Call back about the flat',
    };

ProviderContainer containerWith(FakeStorage storage, TenantApi api) {
  final container = ProviderContainer(overrides: [
    sessionStorageProvider.overrideWithValue(storage),
    // No real websocket in a test; the socket is keyed on (tenantId, token),
    // so it is rebuilt per session by construction.
    socketProvider.overrideWith((ref) => null),
    apiProvider.overrideWith((ref) {
      final client = ApiClient(
        token: () => ref.read(authProvider).session?.token,
        tenantId: () => ref.read(authProvider).session?.tenantId,
        onUnauthorized: () {},
      );
      client.dio.httpClientAdapter = api;
      return client;
    }),
  ]);
  addTearDown(container.dispose);
  return container;
}

Future<void> settle([int rounds = 8]) async {
  for (var i = 0; i < rounds; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

Future<void> signedIn(ProviderContainer container) async {
  container.listen(authProvider, (_, __) {}, fireImmediately: true);
  while (container.read(authProvider).restoring) {
    await Future<void>.delayed(Duration.zero);
  }
}

List<String> names(ProviderContainer container) => container
    .read(notificationsProvider)
    .items
    .map((i) => (i.data as CallBack).contactName)
    .toList();

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('the bell asks as the signed-in tenant, with its own token', () async {
    final api = TenantApi()..reminders[tenantA] = [reminder('919800000001', 'Asha')];
    final container = containerWith(FakeStorage(sessionFor(tenantA, 'a')), api);
    await signedIn(container);

    container.listen(notificationsProvider, (_, __) {}, fireImmediately: true);
    await settle();

    expect(names(container), ['Asha']);
    // Every call carried this tenant's id and its own bearer token.
    expect(api.asked, isNotEmpty);
    for (final call in api.asked) {
      expect(call.tenant, tenantA, reason: call.path);
      expect(call.auth, 'Bearer token-for-a', reason: call.path);
    }
  });

  test('another tenant signing in wipes the previous reminders', () async {
    final api = TenantApi()
      ..reminders[tenantA] = [reminder('919800000001', 'Asha')]
      ..reminders[tenantB] = [reminder('919800000002', 'Bikash')];
    final storage = FakeStorage(sessionFor(tenantA, 'a'));
    final container = containerWith(storage, api);
    await signedIn(container);
    container.listen(notificationsProvider, (_, __) {}, fireImmediately: true);
    await settle();
    expect(names(container), ['Asha']);

    await container.read(authProvider.notifier).logout();
    // Nothing is left over the moment the session goes.
    expect(container.read(notificationsProvider).items, isEmpty);

    await container.read(authProvider.notifier).login(email: 'admin@b.com', password: 'x');
    await settle();

    expect(names(container), ['Bikash']);
    expect(names(container), isNot(contains('Asha')));
    // And the later calls went out as the new tenant.
    expect(api.asked.where((c) => c.path == '/contact-status/reminders').last.tenant, tenantB);
  });

  test('a slow answer for the previous tenant never lands in the next one', () async {
    final api = TenantApi()
      ..reminders[tenantA] = [reminder('919800000001', 'Asha')]
      ..reminders[tenantB] = [reminder('919800000002', 'Bikash')]
      ..slow[tenantA] = Completer<void>(); // tenant A's request hangs
    final container = containerWith(FakeStorage(sessionFor(tenantA, 'a')), api);
    await signedIn(container);
    container.listen(notificationsProvider, (_, __) {}, fireImmediately: true);
    await settle();
    expect(container.read(notificationsProvider).items, isEmpty, reason: 'still in flight');

    // The user switches account while that request is still open.
    await container.read(authProvider.notifier).logout();
    await container.read(authProvider.notifier).login(email: 'admin@b.com', password: 'x');
    await settle();
    expect(names(container), ['Bikash']);

    // Tenant A's answer finally arrives.
    api.slow[tenantA]!.complete();
    await settle();

    expect(names(container), ['Bikash'], reason: "the previous tenant's data must be dropped");
  });

  test('signing out leaves nothing in the bell', () async {
    final api = TenantApi()..reminders[tenantA] = [reminder('919800000001', 'Asha')];
    final container = containerWith(FakeStorage(sessionFor(tenantA, 'a')), api);
    await signedIn(container);
    container.listen(notificationsProvider, (_, __) {}, fireImmediately: true);
    await settle();
    expect(names(container), ['Asha']);

    await container.read(authProvider.notifier).logout();
    await settle();

    expect(container.read(notificationsProvider).items, isEmpty);
    expect(container.read(notificationsProvider).callBacks, isEmpty);
  });

  test('dismissing a reminder does not hide the same one for another tenant', () async {
    final sameNumber = '919800000001';
    final at = DateTime.now().toUtc().toIso8601String();
    Map<String, dynamic> row(String name) => {
          'channel': 'whatsapp',
          'contactId': sameNumber,
          'contactName': name,
          'followUpAt': at,
          'text': '',
        };
    // The same person, due at the same moment, known to two clients.
    final api = TenantApi()
      ..reminders[tenantA] = [row('Asha at A')]
      ..reminders[tenantB] = [row('Asha at B')];

    final storage = FakeStorage(sessionFor(tenantA, 'a'));
    final container = containerWith(storage, api);
    await signedIn(container);
    container.listen(notificationsProvider, (_, __) {}, fireImmediately: true);
    await settle();
    await container
        .read(notificationsProvider.notifier)
        .dismiss(container.read(notificationsProvider).items.single);
    expect(container.read(notificationsProvider).items, isEmpty);

    await container.read(authProvider.notifier).logout();
    await container.read(authProvider.notifier).login(email: 'admin@b.com', password: 'x');
    await settle();

    expect(names(container), ['Asha at B'], reason: 'one tenant dismissing must not silence another');
  });
}
