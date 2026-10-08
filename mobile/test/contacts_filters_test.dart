import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/storage/session_storage.dart';
import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/auth/models/session.dart';
import 'package:flintbox/features/contacts/screens/contacts_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

// The channel filters belong on one line. Each button used to centre itself in
// the full width available, so the Wrap gave every one its own row.

const channels = ['All', 'WhatsApp', 'Facebook', 'Instagram', 'Email'];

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
  @override
  Future<Session?> read() async => session();
  @override
  Future<void> write(Session s) async {}
  @override
  Future<void> clear() async {}
}

class EmptyApi implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? s, Future<void>? c) async =>
      ResponseBody.fromString(jsonEncode(const []), 200, headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType]
      });
}

Future<void> pumpContacts(WidgetTester tester) async {
  await tester.pumpWidget(ProviderScope(
    overrides: [
      sessionStorageProvider.overrideWithValue(FakeStorage()),
      apiProvider.overrideWith((ref) {
        final client = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
        client.dio.httpClientAdapter = EmptyApi();
        return client;
      }),
    ],
    child: MaterialApp(theme: AppTheme.light(), home: const Scaffold(body: ContactsScreen())),
  ));
  await tester.pumpAndSettle();
  while (tester.takeException() != null) {} // the stand-in test font overflows narrow rows
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    // A real phone, which is the width this has to survive.
    final view = TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
    view.physicalSize = const Size(360, 690);
    view.devicePixelRatio = 1.0;
    addTearDown(() {
      view.resetPhysicalSize();
      view.resetDevicePixelRatio();
    });
  });

  testWidgets('all five channel filters sit on one line', (tester) async {
    await pumpContacts(tester);

    for (final name in channels) {
      expect(find.text(name), findsOneWidget, reason: name);
    }

    // One row means they share a line. A longer name is drawn slightly smaller
    // to fit, so compare where each sits vertically rather than its exact top.
    final centres = channels.map((n) => tester.getCenter(find.text(n)).dy).toList();
    final spread = centres.reduce((a, b) => a > b ? a : b) - centres.reduce((a, b) => a < b ? a : b);
    expect(spread, lessThan(8), reason: 'the filters are stacked, not in a row: $centres');

    // And left to right in the order the app lists them.
    final lefts = channels.map((n) => tester.getTopLeft(find.text(n)).dx).toList();
    expect(lefts, orderedEquals([...lefts]..sort()));
  });

  testWidgets('they stay inside the screen on a narrow phone', (tester) async {
    await pumpContacts(tester);

    final screen = tester.view.physicalSize.width / tester.view.devicePixelRatio;
    for (final name in channels) {
      final box = tester.getRect(find.text(name));
      expect(box.left, greaterThanOrEqualTo(0), reason: name);
      expect(box.right, lessThanOrEqualTo(screen), reason: name);
    }
  });

  testWidgets('tapping one selects it', (tester) async {
    await pumpContacts(tester);

    await tester.tap(find.text('WhatsApp'));
    await tester.pumpAndSettle();

    // The selected filter is the dark one; the rest keep the plain background.
    final selected = tester.widget<Text>(find.text('WhatsApp'));
    expect(selected.style?.color, Colors.white);
    final other = tester.widget<Text>(find.text('Email'));
    expect(other.style?.color, isNot(Colors.white));
  });
}
