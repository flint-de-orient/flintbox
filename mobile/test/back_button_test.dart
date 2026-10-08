import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/router/drill_down.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/features/inbox/screens/unified_inbox_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

// The phone's back button has to step back through the app, not out of it.
// Opening one channel from the unified inbox — or one channel's leads from
// Leads Box — leaves the screen it came from behind, which is what `go` did
// not do.

Session session() => const Session(
      token: 'tok',
      userId: 'u1',
      name: 'Admin',
      email: 'admin@easymakan.com',
      role: 'Admin',
      tenantId: 't1',
      tenantSlug: 'easymakan',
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

/// Lists come back empty, so the screens render without touching a network.
class EmptyApi implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async =>
      ResponseBody.fromString(
        jsonEncode(const []),
        200,
        headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
      );
}

/// Stand-ins for the real screens: this is about the stack, not their content.
GoRouter routerAt(String start, List<String> paths) => GoRouter(
      initialLocation: start,
      routes: [
        for (final p in paths)
          GoRoute(
            path: p,
            pageBuilder: (_, st) => NoTransitionPage(key: st.pageKey, child: _Screen(path: p)),
          ),
      ],
    );

class _Screen extends StatelessWidget {
  const _Screen({required this.path});
  final String path;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('screen $path'),
              // The three ways a screen moves to another one.
              TextButton(onPressed: () => context.drillTo('/inbox/whatsapp'), child: const Text('drill')),
              TextButton(onPressed: () => context.swapTo('/inbox/facebook'), child: const Text('swap')),
              TextButton(onPressed: () => context.backTo('/inbox'), child: const Text('back')),
            ],
          ),
        ),
      );
}

Future<void> pump(WidgetTester tester, GoRouter router) async {
  addTearDown(router.dispose);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      sessionStorageProvider.overrideWithValue(FakeStorage(session())),
      apiProvider.overrideWith((ref) {
        final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
        api.dio.httpClientAdapter = EmptyApi();
        return api;
      }),
    ],
    child: MaterialApp.router(theme: AppTheme.light(), routerConfig: router),
  ));
  await tester.pumpAndSettle();
}

/// What Android does when the hardware back button is pressed. Returns false
/// when nothing handled it — which is when the OS closes the app.
Future<bool> pressBack(WidgetTester tester) async {
  final handled = await tester.binding.handlePopRoute();
  await tester.pumpAndSettle();
  return handled;
}

String where(GoRouter r) => r.state.matchedLocation;

void main() {
  testWidgets('a channel opened from the inbox hands back to the inbox', (tester) async {
    final router = routerAt('/inbox', ['/inbox', '/inbox/whatsapp', '/inbox/facebook']);
    await pump(tester, router);

    await tester.tap(find.text('drill'));
    await tester.pumpAndSettle();
    expect(where(router), '/inbox/whatsapp');

    expect(await pressBack(tester), isTrue, reason: 'back must be handled, not close the app');
    expect(where(router), '/inbox');
  });

  testWidgets('moving between channels does not pile up the stack', (tester) async {
    final router = routerAt('/inbox', ['/inbox', '/inbox/whatsapp', '/inbox/facebook']);
    await pump(tester, router);

    await tester.tap(find.text('drill')); // inbox → whatsapp
    await tester.pumpAndSettle();
    await tester.tap(find.text('swap')); // whatsapp → facebook
    await tester.pumpAndSettle();
    expect(where(router), '/inbox/facebook');

    // One press, straight back to the list — not through WhatsApp first.
    expect(await pressBack(tester), isTrue);
    expect(where(router), '/inbox');
  });

  testWidgets('back from the hub itself leaves the app, as Android expects', (tester) async {
    final router = routerAt('/inbox', ['/inbox', '/inbox/whatsapp', '/inbox/facebook']);
    await pump(tester, router);

    expect(await pressBack(tester), isFalse, reason: 'nothing behind the first screen');
    expect(where(router), '/inbox');
  });

  testWidgets('a back control falls back to its hub when nothing is behind', (tester) async {
    // Reached directly, the way a push notification or the drawer arrives.
    final router = routerAt('/inbox/whatsapp', ['/inbox', '/inbox/whatsapp']);
    await pump(tester, router);

    await tester.tap(find.text('back'));
    await tester.pumpAndSettle();
    expect(where(router), '/inbox');
  });

  testWidgets('and pops when there is something behind', (tester) async {
    final router = routerAt('/inbox', ['/inbox', '/inbox/whatsapp']);
    await pump(tester, router);

    await tester.tap(find.text('drill'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('back'));
    await tester.pumpAndSettle();
    expect(where(router), '/inbox');
  });

  testWidgets('the real inbox tabs: WhatsApp opens, back returns to All', (tester) async {
    // The screens the app actually runs, with every list coming back empty.
    final router = GoRouter(
      initialLocation: '/inbox',
      routes: [
        GoRoute(path: '/inbox', pageBuilder: (_, st) => const NoTransitionPage(child: Scaffold(body: UnifiedInboxScreen()))),
        GoRoute(
          path: '/inbox/whatsapp',
          pageBuilder: (_, st) => const NoTransitionPage(child: Scaffold(body: Text('whatsapp inbox'))),
        ),
      ],
    );
    await pump(tester, router);
    await tester.pumpAndSettle();

    // The tab strip of the combined list.
    expect(find.text('All'), findsOneWidget);
    await tester.tap(find.text('WhatsApp'));
    await tester.pumpAndSettle();

    expect(where(router), '/inbox/whatsapp');
    expect(find.text('whatsapp inbox'), findsOneWidget);

    expect(await pressBack(tester), isTrue, reason: 'back must return to the combined inbox');
    expect(where(router), '/inbox');
    expect(find.text('All'), findsOneWidget);
  });
}
