import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/auth/auth_controller.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/shared/layout/app_shell.dart';
import 'package:flintbox/shared/widgets/profile_avatar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

// The account strip at the bottom of the drawer: it opens Settings, and it
// shows the photo stored on the user's own record rather than a placeholder.

// A 1x1 PNG, the shape Settings saves a photo in (resizeImage → data URL).
const _photo =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

Session session({String avatarUrl = '', String role = 'Admin'}) => Session(
      token: 'tok',
      userId: 'u1',
      name: 'Flint De Orient Admin',
      email: 'hello@flintdeorient.in',
      role: role,
      tenantId: 't1',
      tenantSlug: 'flintdeorient',
      tenantCategory: 'it',
      tenantWebhook: '',
      avatarUrl: avatarUrl,
    );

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

class StubAdapter implements HttpClientAdapter {
  StubAdapter(this.body);
  Map<String, dynamic> body;
  final paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    paths.add(o.path);
    return ResponseBody.fromString(
      jsonEncode(body),
      200,
      headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
    );
  }
}

/// The shell with one page behind it, and a router that records where it went.
Future<List<String>> pumpShell(WidgetTester tester, Session s, {StubAdapter? adapter}) async {
  final visited = <String>[];
  final router = GoRouter(
    initialLocation: '/dashboard',
    routes: [
      ShellRoute(
        builder: (_, state, child) {
          visited.add(state.matchedLocation);
          return AppShell(location: state.matchedLocation, child: child);
        },
        routes: [
          GoRoute(path: '/dashboard', builder: (_, __) => const Text('dashboard')),
          GoRoute(path: '/settings', builder: (_, __) => const Text('settings page')),
        ],
      ),
    ],
  );
  addTearDown(router.dispose);

  await tester.pumpWidget(ProviderScope(
    overrides: [
      sessionStorageProvider.overrideWithValue(FakeStorage(s)),
      apiProvider.overrideWith((ref) {
        final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
        api.dio.httpClientAdapter = adapter ?? StubAdapter({});
        return api;
      }),
    ],
    child: MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
  ));
  // Let the saved session load and the shell settle.
  for (var i = 0; i < 5; i++) {
    await tester.pump(const Duration(milliseconds: 50));
  }
  return visited;
}

Future<void> openDrawer(WidgetTester tester) async {
  final scaffold = tester.firstState<ScaffoldState>(find.byType(Scaffold));
  scaffold.openDrawer();
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('tapping the account opens Settings', (tester) async {
    final visited = await pumpShell(tester, session());
    await openDrawer(tester);

    expect(find.text('Flint De Orient Admin'), findsOneWidget);
    expect(find.text('hello@flintdeorient.in'), findsOneWidget);

    await tester.tap(find.text('Flint De Orient Admin'));
    await tester.pumpAndSettle();

    expect(visited.last, '/settings');
    expect(find.text('settings page'), findsOneWidget);
    // The drawer closed behind it.
    expect(find.text('hello@flintdeorient.in'), findsNothing);
  });

  testWidgets('the account shows the photo stored on the user record', (tester) async {
    await pumpShell(tester, session(avatarUrl: _photo));
    await openDrawer(tester);

    final avatar = tester.widget<ProfileAvatar>(find.byType(ProfileAvatar).first);
    expect(avatar.src, _photo);
    // Decoded as an image, not left as the placeholder person icon.
    expect(find.descendant(of: find.byType(ProfileAvatar), matching: find.byType(Image)), findsOneWidget);
  });

  testWidgets('falls back to the placeholder when no photo is saved', (tester) async {
    await pumpShell(tester, session());
    await openDrawer(tester);

    expect(find.byType(ProfileAvatar), findsOneWidget);
    expect(find.descendant(of: find.byType(ProfileAvatar), matching: find.byType(Image)), findsNothing);
  });

  testWidgets('signing out from the strip does not open Settings', (tester) async {
    final visited = await pumpShell(tester, session());
    await openDrawer(tester);

    await tester.tap(find.byTooltip('Sign out'));
    await tester.pumpAndSettle();

    expect(visited.contains('/settings'), isFalse);
  });

  group('the photo comes from the database', () {
    test('an admin picks up a photo changed elsewhere', () async {
      final storage = FakeStorage(session());
      final adapter = StubAdapter({
        'name': 'Flint De Orient Admin',
        'email': 'hello@flintdeorient.in',
        'role': 'Admin',
        'avatarUrl': _photo,
      });
      final container = ProviderContainer(overrides: [
        sessionStorageProvider.overrideWithValue(storage),
        apiProvider.overrideWith((ref) {
          final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
          api.dio.httpClientAdapter = adapter;
          return api;
        }),
      ]);
      addTearDown(container.dispose);
      container.listen(authProvider, (_, __) {}, fireImmediately: true);
      while (container.read(authProvider).restoring) {
        await Future<void>.delayed(Duration.zero);
      }

      await container.read(authProvider.notifier).refreshProfile();

      expect(adapter.paths, contains('/profile'));
      expect(container.read(authProvider).session!.avatarUrl, _photo);
      expect(storage.saved!.avatarUrl, _photo); // kept for the next launch
    });

    test('an employee is left alone, since /profile answers with the admin', () async {
      final storage = FakeStorage(session(role: 'employee'));
      final adapter = StubAdapter({'name': 'Someone Else', 'avatarUrl': _photo});
      final container = ProviderContainer(overrides: [
        sessionStorageProvider.overrideWithValue(storage),
        apiProvider.overrideWith((ref) {
          final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
          api.dio.httpClientAdapter = adapter;
          return api;
        }),
      ]);
      addTearDown(container.dispose);
      container.listen(authProvider, (_, __) {}, fireImmediately: true);
      while (container.read(authProvider).restoring) {
        await Future<void>.delayed(Duration.zero);
      }

      await container.read(authProvider.notifier).refreshProfile();

      expect(adapter.paths, isEmpty);
      expect(container.read(authProvider).session!.name, 'Flint De Orient Admin');
      expect(container.read(authProvider).session!.avatarUrl, '');
    });
  });
}
