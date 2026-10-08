import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/features/settings/settings_screen.dart';
import 'package:flintbox/shared/layout/app_shell.dart';
import 'package:flintbox/shared/widgets/profile_avatar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

// Settings: the back button out of it, and what tapping the profile photo does.

// A 1x1 PNG, the shape Settings saves a photo in.
const photo =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

Session session() => const Session(
      token: 'tok',
      userId: 'u1',
      name: 'Flint De Orient Admin',
      email: 'hello@flintdeorient.in',
      role: 'Admin',
      tenantId: 't1',
      tenantSlug: 'flintdeorient',
      tenantCategory: 'it',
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

/// Profile answers with a photo; every list comes back empty.
class StubApi implements HttpClientAdapter {
  StubApi({this.avatarUrl = ''});
  final String avatarUrl;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async {
    final body = o.path == '/profile'
        ? jsonEncode({
            'name': 'Flint De Orient Admin',
            'email': 'hello@flintdeorient.in',
            'role': 'Admin',
            'avatarUrl': avatarUrl,
          })
        : jsonEncode(const []);
    return ResponseBody.fromString(body, 200, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType]
    });
  }
}

Widget wrap(Widget child, StubApi api) => ProviderScope(
      overrides: [
        sessionStorageProvider.overrideWithValue(FakeStorage(session())),
        apiProvider.overrideWith((ref) {
          final client = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
          client.dio.httpClientAdapter = api;
          return client;
        }),
      ],
      child: child,
    );

Future<void> pumpSettings(WidgetTester tester, {String avatarUrl = ''}) async {
  await tester.pumpWidget(wrap(
    MaterialApp(theme: AppTheme.light(), home: const Scaffold(body: SettingsScreen())),
    StubApi(avatarUrl: avatarUrl),
  ));
  await tester.pumpAndSettle();
  while (tester.takeException() != null) {} // the test font overflows narrow rows
}

/// The shell, so the system back button goes through its handler.
Future<GoRouter> pumpShell(WidgetTester tester, String start) async {
  final router = GoRouter(
    initialLocation: start,
    routes: [
      ShellRoute(
        builder: (_, state, child) => AppShell(location: state.matchedLocation, child: child),
        routes: [
          GoRoute(path: '/dashboard', pageBuilder: (_, st) => const NoTransitionPage(child: Text('dashboard'))),
          GoRoute(path: '/settings', pageBuilder: (_, st) => const NoTransitionPage(child: Text('settings'))),
          GoRoute(path: '/contacts', pageBuilder: (_, st) => const NoTransitionPage(child: Text('contacts'))),
        ],
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(wrap(
    MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
    StubApi(),
  ));
  for (var i = 0; i < 6; i++) {
    await tester.pump(const Duration(milliseconds: 50));
  }
  while (tester.takeException() != null) {}
  return router;
}

Future<bool> pressBack(WidgetTester tester) async {
  final handled = await tester.binding.handlePopRoute();
  await tester.pumpAndSettle();
  return handled;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('the back button', () {
    testWidgets('returns to the dashboard from Settings instead of closing the app', (tester) async {
      final router = await pumpShell(tester, '/settings');

      expect(await pressBack(tester), isTrue, reason: 'the app must not close');
      expect(router.state.matchedLocation, '/dashboard');
    });

    testWidgets('does the same from any other drawer screen', (tester) async {
      final router = await pumpShell(tester, '/contacts');

      expect(await pressBack(tester), isTrue);
      expect(router.state.matchedLocation, '/dashboard');
    });

    testWidgets('leaves the app from the dashboard itself, as Android expects', (tester) async {
      final router = await pumpShell(tester, '/dashboard');

      expect(await pressBack(tester), isFalse, reason: 'nothing behind the home screen');
      expect(router.state.matchedLocation, '/dashboard');
    });
  });

  group('the profile photo', () {
    testWidgets('offers view, change and remove when there is a photo', (tester) async {
      await pumpSettings(tester, avatarUrl: photo);

      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();

      expect(find.text('View photo'), findsOneWidget);
      expect(find.text('Change photo'), findsOneWidget);
      expect(find.text('Remove photo'), findsOneWidget);
    });

    testWidgets('shows Remove photo in red', (tester) async {
      await pumpSettings(tester, avatarUrl: photo);
      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();

      final label = tester.widget<Text>(find.text('Remove photo'));
      expect(label.style?.color, const Color(0xFFDC2626));
    });

    testWidgets('offers only adding one when there is no photo', (tester) async {
      await pumpSettings(tester);
      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();

      expect(find.text('Add photo'), findsOneWidget);
      expect(find.text('View photo'), findsNothing);
      expect(find.text('Remove photo'), findsNothing);
      expect(find.text('No photo yet'), findsOneWidget);
    });

    testWidgets('View photo opens it full size, and closes again', (tester) async {
      await pumpSettings(tester, avatarUrl: photo);
      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();

      await tester.tap(find.text('View photo'));
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveViewer), findsOneWidget);

      await tester.tap(find.byTooltip('Close'));
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveViewer), findsNothing);
    });

    testWidgets('Remove photo clears it and says it needs saving', (tester) async {
      await pumpSettings(tester, avatarUrl: photo);
      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();

      await tester.tap(find.text('Remove photo'));
      await tester.pumpAndSettle();

      expect(find.textContaining('Photo removed'), findsOneWidget);
      // The circle is back to the placeholder, and the menu now offers adding one.
      await tester.tap(find.byType(ProfileAvatar).first);
      await tester.pumpAndSettle();
      expect(find.text('Add photo'), findsOneWidget);
      expect(find.text('Remove photo'), findsNothing);
    });
  });
}
