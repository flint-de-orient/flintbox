import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/core/tenant.dart';
import 'package:flintbox/features/auth/auth_controller.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/features/contacts/data/tenant_conversion.dart';
import 'package:flintbox/features/platform/platform_models.dart';
import 'package:flintbox/shared/layout/nav_items.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

// What the app has to do the same way the web does. The web is the reference
// here: these are the pieces that drifted from it, so each one is pinned.

Session session({String slug = 'someclient', String category = 'realestate', String webhook = ''}) => Session(
      token: 'tok',
      userId: 'u1',
      name: 'Admin',
      email: 'admin@example.com',
      role: 'Admin',
      tenantId: 't1',
      tenantSlug: slug,
      tenantCategory: category,
      tenantWebhook: webhook,
    );

/// Keeps the session in memory: the real one talks to the platform keystore.
class FakeStorage extends SessionStorage {
  FakeStorage(this.saved);
  Session? saved;
  int writes = 0;

  @override
  Future<Session?> read() async => saved;

  @override
  Future<void> write(Session s) async {
    saved = s;
    writes++;
  }

  @override
  Future<void> clear() async => saved = null;
}

/// Answers every request with one canned body, so nothing leaves the machine.
class StubAdapter implements HttpClientAdapter {
  StubAdapter(this.body);
  Map<String, dynamic> body;
  final paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    paths.add(options.path);
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
    );
  }
}

Future<ProviderContainer> signedIn(FakeStorage storage, StubAdapter adapter) async {
  final container = ProviderContainer(overrides: [
    sessionStorageProvider.overrideWithValue(storage),
    apiProvider.overrideWith((ref) {
      final client = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
      client.dio.httpClientAdapter = adapter;
      return client;
    }),
  ]);
  addTearDown(container.dispose);
  container.listen(authProvider, (_, __) {}, fireImmediately: true);
  // The saved session is read asynchronously at startup.
  while (container.read(authProvider).restoring) {
    await Future<void>.delayed(Duration.zero);
  }
  return container;
}

void main() {
  group('The IT category', () {
    test('gets the plain lead interface, like CATEGORY_PRESETS.it', () {
      final flags = TenantFlags.of(session(category: 'it'));
      expect(flags.siteVisit, isFalse);
      expect(flags.medical, isFalse);
      expect(flags.platform, isFalse);
    });

    test('calls a converted lead an enquiry', () {
      final c = Conversion.of(session(category: 'it'));
      expect(c.label, 'Enquiries');
      expect(c.description, 'Project enquiries received');
      expect(c.column, 'Enquired');
    });

    test('books on the shared /schedule route, named by slug', () {
      expect(bookingUrl('flintdeorient', 'it'), '/schedule?tenant=flintdeorient');
    });

    test('is one of the products the panel can sell and move a client to', () {
      expect(clientCategories.map((c) => c.$1), containsAll(['doctor', 'realestate', 'college', 'it']));
      expect(categoryLabel('it'), 'IT / Software');
      expect(categoryFullLabel('college'), 'College / Institute');
    });

    test('still keeps the founding clients on their own interface', () {
      // A known slug wins outright, as TENANTS does on the web.
      expect(TenantFlags.of(session(slug: 'easymakan', category: 'it')).siteVisit, isTrue);
      expect(TenantFlags.of(session(slug: 'doctor', category: 'it')).medical, isTrue);
    });
  });

  group('The sidebar', () {
    List<String> paths(String category) => mainNavFor(session(category: category)).map((n) => n.path).toList();

    test('gives every client the Customers page, as adminNav does', () {
      for (final category in ['doctor', 'realestate', 'college', 'it']) {
        expect(paths(category), contains('/inbox/customers'), reason: category);
      }
    });

    test('gives every client the Template page', () {
      for (final category in ['doctor', 'realestate', 'college', 'it']) {
        expect(paths(category), contains('/templates'), reason: category);
      }
    });

    test('keeps the platform panel to clients and template requests', () {
      expect(paths('platform'), ['/clients', '/template-requests', '/settings']);
    });
  });

  group('A client row from GET /admin/clients', () {
    Map<String, dynamic> row(Map<String, dynamic> extra) => {
          '_id': 'c1',
          'name': 'Flint de Orient',
          'slug': 'flintdeorient',
          'category': 'it',
          'adminEmail': 'hello@flintdeorient.in',
          ...extra,
        };

    test('carries the scoring switch and the AI figures', () {
      final c = Client.fromJson(row({
        'leadScoringEnabled': false,
        'ai': {
          'calls_today': 2,
          'tokens_today': 3000,
          'calls_30d': 40,
          'tokens_30d': 1412338,
          'input_30d': 1200000,
          'output_30d': 212338,
          'failures_30d': 1,
          'cost_30d': 12.5,
          'cost_today': 0.25,
          'cost_approximate': true,
          'models': [
            {'model': 'gemini-3.6-flash', 'calls': 40, 'tokens': 1412338, 'cost': 12.5},
          ],
        },
      }));
      expect(c.leadScoringEnabled, isFalse);
      expect(c.ai.calls30d, 40);
      expect(c.ai.cost30d, 12.5);
      expect(c.ai.costApproximate, isTrue);
      expect(c.ai.models.single.model, 'gemini-3.6-flash');
      expect(compactTokens(c.ai.tokens30d), '1.4M');
    });

    test('defaults to scoring on and no AI work, as the server does', () {
      final c = Client.fromJson(row({}));
      expect(c.leadScoringEnabled, isTrue);
      expect(c.ai.tokens30d, 0);
      expect(c.ai.cost30d, isNull);
      expect(c.ai.models, isEmpty);
    });

    test('keeps cost null when the server has no rate for the model', () {
      final c = Client.fromJson(row({'ai': {'tokens_30d': 5000, 'cost_30d': null}}));
      expect(c.ai.cost30d, isNull);
      expect(money(c.ai.cost30d, 'INR'), '—');
    });
  });

  group('The totals of the clients hero', () {
    test('read the AI row and whether money can be shown at all', () {
      final t = ClientTotals.fromJson({
        'clients': 6,
        'users': 9,
        'messages': 1200,
        'contacts': 80,
        'bookings': 14,
        'ai_calls_30d': 310,
        'ai_tokens_30d': 2500000,
        'ai_cost_30d': 42.1234,
        'currency': 'INR',
        'pricing_configured': true,
      });
      expect(t.clients, 6);
      expect(t.aiCalls30d, 310);
      expect(compactTokens(t.aiTokens30d), '2.5M');
      expect(t.pricingConfigured, isTrue);
      expect(money(t.aiCost30d, t.currency), contains('42.12'));
    });

    test('says nothing about money until the rates are set', () {
      final t = ClientTotals.fromJson({'clients': 1, 'ai_tokens_30d': 900});
      expect(t.pricingConfigured, isFalse);
      expect(t.aiCost30d, isNull);
      expect(t.currency, 'INR');
      expect(compactTokens(t.aiTokens30d), '900');
    });
  });

  group('GET /admin/clients/:id/usage', () {
    final usage = ClientUsage.fromJson({
      'range': 'week',
      'days': 7,
      'currency': 'INR',
      'pricing_configured': true,
      'totals': {
        'calls': 12,
        'tokens': 24000,
        'input': 20000,
        'output': 4000,
        'failures': 2,
        'cost': 1.5,
        'cost_approximate': false,
      },
      'series': [
        {'day': '2026-10-01', 'calls': 0, 'tokens': 0, 'cost': null},
        {'day': '2026-10-02', 'calls': 8, 'tokens': 20000, 'cost': 1.25},
        {'day': '2026-10-03', 'calls': 4, 'tokens': 4000, 'cost': 0.25},
      ],
      'models': [
        {'model': 'gemini-3.6-flash', 'calls': 12, 'tokens': 24000, 'cost': 1.5},
      ],
    });

    test('parses the window, the totals and the day series', () {
      expect(usage.range, UsageRange.week);
      expect(usage.days, 7);
      expect(usage.totals.calls, 12);
      expect(usage.totals.failures, 2);
      expect(usage.series.length, 3);
      expect(usage.series.first.tokens, 0); // zero-filled days are kept
      expect(usage.models.single.calls, 12);
    });

    test('scales the bars against the busiest day', () {
      expect(usage.peakTokens, 20000);
      // A day with no work must not divide by zero.
      final quiet = ClientUsage.fromJson({
        'series': [
          {'day': '2026-10-01', 'calls': 0, 'tokens': 0},
        ],
      });
      expect(quiet.peakTokens, 1);
      expect(quiet.range, UsageRange.month); // the default window
      expect(quiet.pricingConfigured, isFalse);
    });

    test('shows four decimals for a figure under one rupee', () {
      expect(money(0.0025, 'INR'), contains('0.0025'));
      expect(money(1200.5, 'INR'), contains('1,200.5'));
    });
  });

  group('refreshTenantSettings', () {
    test('moves a signed-in session to the category the admin panel set', () async {
      final storage = FakeStorage(session(category: 'realestate'));
      final adapter = StubAdapter({
        'tenant_id': 't1',
        'tenant_slug': 'flintdeorient',
        'tenant_category': 'it',
        'tenant_webhook': 'https://flintn8n.example.com/webhook/flintdeorient',
      });
      final container = await signedIn(storage, adapter);

      expect(TenantFlags.of(container.read(authProvider).session!).siteVisit, isTrue);

      await container.read(authProvider.notifier).refreshTenantSettings();

      final s = container.read(authProvider).session!;
      expect(adapter.paths, contains('/profile/tenant'));
      expect(s.tenantCategory, 'it');
      expect(s.tenantSlug, 'flintdeorient');
      expect(s.tenantWebhook, 'https://flintn8n.example.com/webhook/flintdeorient');
      // The interface follows, and sending is on.
      expect(TenantFlags.of(s).siteVisit, isFalse);
      expect(Conversion.of(s).label, 'Enquiries');
      // Saved, so the next launch starts on the new interface.
      expect(storage.saved!.tenantCategory, 'it');
      expect(s.token, 'tok'); // the login itself is untouched
      expect(s.name, 'Admin');
    });

    test('writes nothing when the server says what the session already holds', () async {
      final storage = FakeStorage(session(slug: 'easymakan', category: 'realestate', webhook: 'https://w'));
      final adapter = StubAdapter({
        'tenant_slug': 'easymakan',
        'tenant_category': 'realestate',
        'tenant_webhook': 'https://w',
      });
      final container = await signedIn(storage, adapter);
      storage.writes = 0;

      await container.read(authProvider.notifier).refreshTenantSettings();
      expect(storage.writes, 0);
      expect(container.read(authProvider).session!.tenantCategory, 'realestate');
    });

    test('treats a tenant with no category as a college one, as the web does', () async {
      final storage = FakeStorage(session(category: 'it'));
      final adapter = StubAdapter({'tenant_slug': 'someclient', 'tenant_category': ''});
      final container = await signedIn(storage, adapter);

      await container.read(authProvider.notifier).refreshTenantSettings();
      expect(container.read(authProvider).session!.tenantCategory, 'college');
    });

    test('keeps the session when the server cannot be reached', () async {
      final storage = FakeStorage(session(category: 'realestate'));
      final adapter = _FailingAdapter();
      final container = ProviderContainer(overrides: [
        sessionStorageProvider.overrideWithValue(storage),
        apiProvider.overrideWith((ref) {
          final client = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
          client.dio.httpClientAdapter = adapter;
          return client;
        }),
      ]);
      addTearDown(container.dispose);
      container.listen(authProvider, (_, __) {}, fireImmediately: true);
      while (container.read(authProvider).restoring) {
        await Future<void>.delayed(Duration.zero);
      }

      await container.read(authProvider.notifier).refreshTenantSettings();
      expect(container.read(authProvider).session!.tenantCategory, 'realestate');
      expect(storage.writes, 0);
    });

    test('does nothing at all when nobody is signed in', () async {
      final storage = FakeStorage(null);
      final adapter = StubAdapter({'tenant_category': 'it'});
      final container = await signedIn(storage, adapter);

      await container.read(authProvider.notifier).refreshTenantSettings();
      expect(adapter.paths, isEmpty);
      expect(container.read(authProvider).session, isNull);
    });
  });
}

/// Offline: every request throws, as dio does with no connection.
class _FailingAdapter implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) {
    throw DioException.connectionError(requestOptions: options, reason: 'offline');
  }
}
