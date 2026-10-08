import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flintbox/core/api/api_client.dart';
import 'package:flintbox/core/providers.dart';
import 'package:flintbox/features/platform/platform_models.dart';
import 'package:flintbox/features/platform/screens/admin_clients_screen.dart';
import 'package:flintbox/features/platform/widgets/client_sheets.dart';
import 'package:flintbox/features/platform/widgets/usage_card.dart';
import 'package:flintbox/shared/ui/ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

// The platform panel's new screens, driven the way the FlintBox team uses them:
// the AI column on a client row, the usage card with its day/week/month
// window, and the edit sheet that moves a category or switches scoring off.

Client client({
  String slug = 'easymakan',
  String category = 'realestate',
  bool scoring = true,
  bool fromEnv = false,
  String webhook = '',
  AiSummary ai = AiSummary.empty,
}) =>
    Client(
      id: '66f0a1b2c3d4e5f600112233',
      name: 'Easymakan',
      slug: slug,
      createdAt: '2026-01-05T09:00:00.000Z',
      category: category,
      description: '',
      waWebhookUrl: webhook,
      waWebhookFromEnv: fromEnv,
      leadScoringEnabled: scoring,
      ai: ai,
      adminEmail: 'admin@easymakan.com',
      users: 3,
      messages: 1200,
      contacts: 80,
      bookings: 14,
      projects: 4,
      units: 36,
      lastActivity: '2026-10-05T09:00:00.000Z',
      perChannel: const {},
      channelsConfigured: const {},
    );

AiSummary ai({int tokens = 1412338, double? cost = 12.5, bool approximate = false}) => AiSummary(
      callsToday: 2,
      tokensToday: 3000,
      calls30d: 40,
      tokens30d: tokens,
      input30d: 1200000,
      output30d: 212338,
      failures30d: 0,
      cost30d: cost,
      costToday: 0.25,
      costApproximate: approximate,
      models: const [AiModel('gemini-3.6-flash', 40, 1412338, 12.5)],
    );

ClientTotals totals({bool priced = true}) => ClientTotals(
      clients: 6,
      users: 9,
      messages: 1200,
      contacts: 80,
      bookings: 14,
      aiCalls30d: 310,
      aiTokens30d: 2500000,
      aiCost30d: priced ? 42.12 : null,
      currency: 'INR',
      pricingConfigured: priced,
    );

/// Answers each path from a map, and records what was sent.
class StubAdapter implements HttpClientAdapter {
  StubAdapter(this.bodies);
  final Map<String, Map<String, dynamic>> bodies;
  final sent = <(String method, String path, Object? body)>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add((options.method, options.path, options.data));
    final match = bodies.entries.where((e) => options.path.startsWith(e.key)).firstOrNull;
    return ResponseBody.fromString(
      jsonEncode(match?.value ?? {}),
      200,
      headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
    );
  }
}

Map<String, dynamic> usageBody({bool priced = true, int days = 3}) => {
      'range': 'month',
      'days': days,
      'currency': 'INR',
      'pricing_configured': priced,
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
    };

Future<StubAdapter> pumpPanel(
  WidgetTester tester,
  Widget child, {
  Map<String, Map<String, dynamic>> bodies = const {},
}) async {
  final adapter = StubAdapter(bodies);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      apiProvider.overrideWith((ref) {
        final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
        api.dio.httpClientAdapter = adapter;
        return api;
      }),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  ));
  await tester.pumpAndSettle();
  return adapter;
}

void main() {
  // main() does this before runApp; the dates in the series need it.
  setUpAll(() => initializeDateFormatting('en_IN'));

  group('A client row', () {
    testWidgets('shows what the AI cost over 30 days once rates are set', (tester) async {
      await pumpPanel(tester, ClientCard(client: client(ai: ai()), totals: totals()));
      expect(find.text('AI · 30d'.toUpperCase()), findsOneWidget);
      expect(find.textContaining('12.50'), findsOneWidget);
      // The magnitude of the tokens sits under the money.
      expect(find.text('1.4M tokens'), findsOneWidget);
    });

    testWidgets('falls back to tokens when the server has no rates', (tester) async {
      await pumpPanel(tester, ClientCard(client: client(ai: ai()), totals: totals(priced: false)));
      expect(find.text('1.4M'), findsOneWidget);
      expect(find.textContaining('12.50'), findsNothing);
      expect(find.text('1.4M tokens'), findsNothing);
    });

    testWidgets('marks a cost worked out from a bare total with ≈', (tester) async {
      await pumpPanel(
        tester,
        ClientCard(client: client(ai: ai(approximate: true)), totals: totals()),
      );
      expect(find.textContaining('≈'), findsOneWidget);
    });

    testWidgets('says "—" rather than zero when the model has no rate', (tester) async {
      await pumpPanel(tester, ClientCard(client: client(ai: ai(cost: null)), totals: totals()));
      expect(find.text('—'), findsOneWidget);
    });
  });

  group('The AI usage card', () {
    testWidgets('asks for this month by default and shows the figures', (tester) async {
      final adapter = await pumpPanel(
        tester,
        UsageCard(client: client()),
        bodies: {'/admin/clients': usageBody()},
      );

      expect(adapter.sent.single.$2, '/admin/clients/66f0a1b2c3d4e5f600112233/usage');
      expect(find.text('This month'), findsOneWidget);
      expect(find.text('AI usage · lead scoring'), findsOneWidget);
      // Cost, tokens, calls, input.
      expect(find.text('COST'), findsOneWidget);
      expect(find.text('INPUT'), findsOneWidget);
      expect(find.text('TOKENS'), findsOneWidget);
      expect(find.text('CALLS'), findsOneWidget);
      expect(find.textContaining('1.50'), findsWidgets); // the cost tile, and the model line
      expect(find.text('24.0K'), findsOneWidget); // tokens
      expect(find.text('12'), findsOneWidget); // calls
      expect(find.text('20.0K'), findsWidgets); // input, and the busiest day
      // The model line, with the rejected calls named.
      expect(find.textContaining('gemini-3.6-flash: 12 calls · 24.0K tokens'), findsOneWidget);
      expect(find.textContaining('2 rejected calls'), findsOneWidget);
      // Day by day, newest first.
      expect(find.text('03 Oct'), findsOneWidget);
      expect(find.text('01 Oct'), findsOneWidget);
      expect(find.text('8 calls'), findsOneWidget);
    });

    testWidgets('re-reads the window when another one is picked', (tester) async {
      final adapter = await pumpPanel(
        tester,
        UsageCard(client: client()),
        bodies: {'/admin/clients': usageBody()},
      );
      await tester.tap(find.text('This month'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Today').last);
      await tester.pumpAndSettle();

      expect(adapter.sent.length, 2);
      expect(adapter.sent.last.$2, endsWith('/usage'));
      expect(find.text('Today'), findsOneWidget); // the select now reads Today
    });

    testWidgets('says scoring is off, and what that means, for a client with it off', (tester) async {
      await pumpPanel(
        tester,
        UsageCard(client: client(scoring: false)),
        bodies: {'/admin/clients': usageBody()},
      );
      expect(find.text('Switched off'), findsOneWidget);
      expect(
        find.text('Scoring is off for this client, so nothing is read and nothing is charged.'),
        findsOneWidget,
      );
    });

    testWidgets('offers the .env rates when it cannot show money', (tester) async {
      await pumpPanel(
        tester,
        UsageCard(client: client()),
        bodies: {'/admin/clients': usageBody(priced: false)},
      );
      expect(find.text('OUTPUT'), findsOneWidget); // in place of the cost tile
      expect(find.textContaining('AI_PRICE_<MODEL>_INPUT'), findsOneWidget);
    });
  });

  group('The edit client sheet', () {
    Future<StubAdapter> open(WidgetTester tester, Client c) async {
      final adapter = StubAdapter({'/admin/clients': {'success': true, 'clients': []}});
      await tester.pumpWidget(ProviderScope(
        overrides: [
          apiProvider.overrideWith((ref) {
            final api = ApiClient(token: () => 'tok', tenantId: () => 't1', onUnauthorized: () {});
            api.dio.httpClientAdapter = adapter;
            return api;
          }),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => showEditClientSheet(context, c),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ));
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      return adapter;
    }

    testWidgets('offers every product, with the current one marked', (tester) async {
      await open(tester, client());
      expect(find.text('Doctor / Clinic'), findsOneWidget);
      expect(find.text('Real Estate'), findsOneWidget);
      expect(find.text('College / Institute'), findsOneWidget);
      expect(find.text('IT / Software'), findsOneWidget);
      expect(find.text('Current'), findsOneWidget);
      // Nothing changed yet, so no warning.
      expect(find.textContaining('Their screens change'), findsNothing);
    });

    testWidgets('leaves the booking link of a founding client alone', (tester) async {
      await open(tester, client());
      await tester.tap(find.text('IT / Software'));
      await tester.pumpAndSettle();
      // /easymakan-schedule is fixed for this slug, as TENANTS has it.
      expect(find.textContaining('their booking link is unchanged'), findsOneWidget);
    });

    testWidgets('warns that the booking link moves, then sends only the category', (tester) async {
      final adapter = await open(tester, client(slug: 'cityclinic', category: 'doctor'));
      await tester.tap(find.text('IT / Software'));
      await tester.pumpAndSettle();
      expect(find.textContaining('booking link moves to /schedule?tenant=cityclinic'), findsOneWidget);

      await tester.tap(find.text('Save changes'));
      await tester.pumpAndSettle();

      final patch = adapter.sent.firstWhere((r) => r.$1 == 'PATCH');
      expect(patch.$2, '/admin/clients/66f0a1b2c3d4e5f600112233');
      expect(patch.$3, {'category': 'it'});
    });

    testWidgets('switches lead scoring off on its own', (tester) async {
      final adapter = await open(tester, client());
      expect(find.text('On'), findsOneWidget);
      await tester.ensureVisible(find.byType(AppSwitch));
      await tester.pumpAndSettle();
      await tester.tap(find.byType(AppSwitch));
      await tester.pumpAndSettle();
      expect(find.text('Off'), findsOneWidget);

      await tester.tap(find.text('Save changes'));
      await tester.pumpAndSettle();
      expect(adapter.sent.firstWhere((r) => r.$1 == 'PATCH').$3, {'leadScoringEnabled': false});
    });

    testWidgets('sends nothing at all when nothing was touched', (tester) async {
      final adapter = await open(tester, client());
      await tester.tap(find.text('Save changes'));
      await tester.pumpAndSettle();
      expect(adapter.sent.where((r) => r.$1 == 'PATCH'), isEmpty);
    });

    testWidgets('says when the webhook comes from the server .env', (tester) async {
      await open(tester, client(fromEnv: true, webhook: 'https://w'));
      expect(find.text('Set in the server .env'), findsOneWidget);
      expect(find.text('The .env entry wins over anything typed here.'), findsOneWidget);
    });

    testWidgets('refuses a password that is too short, without sending it', (tester) async {
      final adapter = await open(tester, client());
      final password = find.widgetWithText(TextField, 'Leave blank to keep the current one');
      await tester.ensureVisible(password);
      await tester.pumpAndSettle();
      await tester.enterText(password, 'short');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Save changes'));
      await tester.pumpAndSettle();

      expect(find.text('Password must be at least 6 characters.'), findsOneWidget);
      expect(adapter.sent.where((r) => r.$1 == 'PATCH'), isEmpty);
    });
  });

  // A 360dp phone is the narrowest screen these are built for: an overflow in
  // any of them fails the test by itself.
  group('At phone width', () {
    setUp(() {
      // Nothing here depends on the device pixel ratio, so keep it at 1.
      final view = TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
      view.physicalSize = const Size(360, 690);
      view.devicePixelRatio = 1.0;
      addTearDown(() {
        view.resetPhysicalSize();
        view.resetDevicePixelRatio();
      });
    });

    testWidgets('the client row lays out with the AI column', (tester) async {
      await pumpPanel(tester, ClientCard(client: client(ai: ai()), totals: totals()));
      expect(tester.takeException(), isNull);
      expect(find.text('1.4M tokens'), findsOneWidget);
    });

    testWidgets('the usage card lays out with its window select', (tester) async {
      await pumpPanel(tester, UsageCard(client: client()), bodies: {'/admin/clients': usageBody()});
      expect(tester.takeException(), isNull);
      expect(find.text('This month'), findsOneWidget);
      expect(find.text('03 Oct'), findsOneWidget);
    });

    testWidgets('the usage card lays out for a client with scoring off', (tester) async {
      await pumpPanel(
        tester,
        UsageCard(client: client(scoring: false)),
        bodies: {'/admin/clients': usageBody()},
      );
      expect(tester.takeException(), isNull);
      expect(find.text('Switched off'), findsOneWidget);
    });
  });
}
