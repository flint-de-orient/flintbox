import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/whatsapp/data/wp_models.dart';
import 'package:flintbox/features/whatsapp/widgets/message_bubble.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

// In dark mode the chat should look like WhatsApp's dark chat — near-black
// wallpaper, slate bubbles from the customer, deep green from us — not like the
// app's own dark surfaces. Light mode must stay exactly as it was.

WpMessage message({required bool fromUser, String text = 'hello'}) => WpMessage.fromJson({
      'sender': fromUser ? 'user' : 'bot',
      'message': text,
      'timestamp': DateTime(2026, 10, 8, 9, 30).toIso8601String(),
      'number': '917449366526',
    });

Future<void> pump(WidgetTester tester, Widget child, {required bool dark}) async {
  await tester.pumpWidget(MaterialApp(
    theme: dark ? AppTheme.dark() : AppTheme.light(),
    home: Scaffold(body: ChatWallpaper(child: child)),
  ));
  await tester.pumpAndSettle();
  while (tester.takeException() != null) {}
}

/// The colour a bubble is painted, found through its decoration.
Color bubbleColour(WidgetTester tester, {required bool fromUser}) {
  final container = tester.widget<Container>(
    find
        .descendant(of: find.byType(MessageBubble), matching: find.byType(Container))
        .first,
  );
  return ((container.decoration as BoxDecoration).color)!;
}

void main() {
  // main() does this before runApp; bubbles print a time.
  setUpAll(() => initializeDateFormatting('en_IN'));

  testWidgets('dark mode uses WhatsApp dark colours', (tester) async {
    await pump(tester, MessageBubble(msg: message(fromUser: true)), dark: true);

    expect(WaColors.of(tester.element(find.byType(MessageBubble))).wallpaper, const Color(0xFF0B141A));
    expect(bubbleColour(tester, fromUser: true), const Color(0xFF202C33));
  });

  testWidgets('our own messages are WhatsApp dark green', (tester) async {
    await pump(tester, MessageBubble(msg: message(fromUser: false)), dark: true);
    expect(bubbleColour(tester, fromUser: false), const Color(0xFF005C4B));
  });

  testWidgets('message text is readable on the dark bubble', (tester) async {
    await pump(tester, MessageBubble(msg: message(fromUser: true)), dark: true);

    final text = tester.widget<SelectableText>(find.byType(SelectableText));
    expect(text.style?.color, const Color(0xFFE9EDEF));
  });

  testWidgets('light mode is untouched', (tester) async {
    await pump(tester, MessageBubble(msg: message(fromUser: true)), dark: false);

    final wa = WaColors.of(tester.element(find.byType(MessageBubble)));
    expect(wa.wallpaper, const Color(0xFFECE5DD));
    expect(bubbleColour(tester, fromUser: true), const Color(0xFFFFFFFF));

    await pump(tester, MessageBubble(msg: message(fromUser: false)), dark: false);
    expect(bubbleColour(tester, fromUser: false), const Color(0xFFDCF8C6));
  });

  testWidgets('the day pill follows the theme', (tester) async {
    await pump(tester, DateDivider(timestamp: DateTime(2026, 10, 8).toIso8601String()), dark: true);
    final pill = tester.widget<Container>(
      find.descendant(of: find.byType(DateDivider), matching: find.byType(Container)).first,
    );
    expect((pill.decoration as BoxDecoration).color, const Color(0xFF182229));
  });

  test('the two palettes differ everywhere that matters', () {
    const l = WaColors.light;
    const d = WaColors.dark;
    for (final pair in [
      (l.wallpaper, d.wallpaper),
      (l.incoming, d.incoming),
      (l.outgoing, d.outgoing),
      (l.text, d.text),
      (l.composer, d.composer),
      (l.field, d.field),
    ]) {
      expect(pair.$1, isNot(pair.$2));
    }
  });
}
