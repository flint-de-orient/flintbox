import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/time.dart';
import '../data/wp_models.dart';

// The WhatsApp look from pages/WhatsAppInbox.tsx. These colours are hard-coded
// on the web too (not theme tokens), so the chat looks the same in dark mode.
/// WhatsApp's own colours, in both themes.
///
/// The chat deliberately looks like WhatsApp rather than like the rest of the
/// app, so an agent sees roughly what the customer sees. In dark mode that
/// means WhatsApp's dark chat: near-black wallpaper, slate incoming bubbles and
/// deep-green outgoing ones — not the app's own dark surfaces.
class WaColors {
  const WaColors({
    required this.wallpaper,
    required this.wallpaperMark,
    required this.incoming,
    required this.outgoing,
    required this.text,
    required this.time,
    required this.ticks,
    required this.link,
    required this.composer,
    required this.composerBorder,
    required this.field,
    required this.icon,
    required this.hint,
    required this.divider,
    required this.chip,
    required this.dateChip,
    required this.sheetText,
  });

  /// Behind the messages, and the faint pattern drawn over it.
  final Color wallpaper, wallpaperMark;

  /// The contact's bubble, and ours.
  final Color incoming, outgoing;
  final Color text, time, ticks, link;

  /// The bar the message is typed in: its background, border, the field itself.
  final Color composer, composerBorder, field, icon, hint;

  /// Hairline above a message's buttons, the quick-reply chips, the day pill.
  final Color divider, chip, dateChip;

  /// Labels in the attachment sheet.
  final Color sheetText;

  static const light = WaColors(
    wallpaper: Color(0xFFECE5DD),
    wallpaperMark: Color(0x26C8B89A), // #c8b89a at 0.15
    incoming: Color(0xFFFFFFFF),
    outgoing: Color(0xFFDCF8C6),
    text: Color(0xFF111B21),
    time: Color(0xFF667781),
    ticks: Color(0xFF53BDEB),
    link: Color(0xFF027EB5),
    composer: Color(0xFFF0F2F5),
    composerBorder: Color(0xFFE9EDEF),
    field: Color(0xFFFFFFFF),
    icon: Color(0xFF54656F),
    hint: Color(0xFF9CA3AF),
    divider: Color(0x1A000000),
    chip: Color(0xB3FFFFFF),
    dateChip: Color(0xE6FFFFFF),
    sheetText: Color(0xFF374151),
  );

  /// WhatsApp's dark theme, as the app shows it on a phone.
  static const dark = WaColors(
    wallpaper: Color(0xFF0B141A),
    wallpaperMark: Color(0x0DFFFFFF), // white at 5%
    incoming: Color(0xFF202C33),
    outgoing: Color(0xFF005C4B),
    text: Color(0xFFE9EDEF),
    time: Color(0xFF8696A0),
    ticks: Color(0xFF53BDEB),
    link: Color(0xFF53BDEB),
    composer: Color(0xFF111B21),
    composerBorder: Color(0xFF222D34),
    field: Color(0xFF1F2C34),
    icon: Color(0xFF8696A0),
    hint: Color(0xFF8696A0),
    divider: Color(0x1AFFFFFF),
    chip: Color(0x1AFFFFFF),
    dateChip: Color(0xFF182229),
    sheetText: Color(0xFFE9EDEF),
  );

  static WaColors of(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? dark : light;

  // Plain greys used around the chat rather than inside it.
  static const gray400 = Color(0xFF9CA3AF);
  static const gray500 = Color(0xFF6B7280);
  static const gray600 = Color(0xFF4B5563);
  static const gray800 = Color(0xFF1F2937);
}

Future<void> _open(String url) async {
  final uri = Uri.tryParse(url);
  if (uri != null) await launchUrl(uri, mode: LaunchMode.externalApplication);
}

/// MessageBubble: the contact on the left in white, our side on the right in
/// WhatsApp green with blue double ticks.
class MessageBubble extends StatelessWidget {
  const MessageBubble({super.key, required this.msg});
  final WpMessage msg;

  @override
  Widget build(BuildContext context) {
    final wa = WaColors.of(context);
    final isUser = msg.isUser;
    final maxW = MediaQuery.sizeOf(context).width * 0.8; // 60% on desktop; a phone needs more
    final chips = msg.buttonText.isNotEmpty && msg.buttonUrl.isEmpty
        ? msg.buttonText.split('|').map((l) => l.trim()).where((l) => l.isNotEmpty).toList()
        : const <String>[];

    return Align(
      alignment: isUser ? Alignment.centerLeft : Alignment.centerRight,
      child: Container(
        constraints: BoxConstraints(maxWidth: maxW),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: isUser ? wa.incoming : wa.outgoing,
          borderRadius: isUser
              ? const BorderRadius.only(
                  topRight: Radius.circular(8), bottomLeft: Radius.circular(8), bottomRight: Radius.circular(8))
              : const BorderRadius.only(
                  topLeft: Radius.circular(8), bottomLeft: Radius.circular(8), bottomRight: Radius.circular(8)),
          boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 2, offset: Offset(0, 1))],
        ),
        child: IntrinsicWidth(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (msg.image != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: GestureDetector(
                    onTap: () => _open(msg.image!),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxHeight: 240),
                        child: Image.network(
                          msg.image!,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => Container(
                            height: 80,
                            color: const Color(0x0D000000),
                            alignment: Alignment.center,
                            child: Icon(LucideIcons.image, color: wa.hint),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              if (msg.message.isNotEmpty)
                SelectableText(
                  msg.message,
                  style: TextStyle(fontSize: 14, height: 1.375, color: wa.text),
                ),
              if (msg.buttonText.isNotEmpty && msg.buttonUrl.isNotEmpty)
                _ButtonDivider(
                  colour: wa.divider,
                  child: InkWell(
                    onTap: () => _open(msg.buttonUrl),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(LucideIcons.externalLink, size: 14, color: wa.link),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(msg.buttonText,
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: wa.link)),
                        ),
                      ],
                    ),
                  ),
                ),
              // Quick-reply labels, "|"-separated.
              if (chips.isNotEmpty)
                _ButtonDivider(
                  colour: wa.divider,
                  child: Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final t in chips)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          decoration: BoxDecoration(
                            color: wa.chip,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: wa.link.withValues(alpha: 0.3)),
                          ),
                          child: Text(t,
                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: wa.link)),
                        ),
                    ],
                  ),
                ),
              const SizedBox(height: 4),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(formatTime(msg.timestamp), style: TextStyle(fontSize: 11, color: wa.time)),
                  if (!isUser) ...[
                    const SizedBox(width: 4),
                    Icon(LucideIcons.checkCheck, size: 14, color: wa.ticks),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// mt-2 border-t border-black/10 pt-2
class _ButtonDivider extends StatelessWidget {
  const _ButtonDivider({required this.child, required this.colour});
  final Widget child;
  final Color colour;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.only(top: 8),
        decoration: BoxDecoration(border: Border(top: BorderSide(color: colour))),
        child: child,
      );
}

/// "Today" / "Yesterday" / "5 Oct" pill between days.
class DateDivider extends StatelessWidget {
  const DateDivider({super.key, required this.timestamp});
  final String timestamp;

  @override
  Widget build(BuildContext context) {
    final wa = WaColors.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          decoration: BoxDecoration(
            color: wa.dateChip,
            borderRadius: BorderRadius.circular(6),
            boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Text(formatDateDivider(timestamp),
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: wa.time)),
        ),
      ),
    );
  }
}

/// The chat wallpaper: #ECE5DD with the faint plus-sign pattern of the web's
/// inline SVG (four 10px pluses per 60px tile, i.e. one every 30px).
class ChatWallpaper extends StatelessWidget {
  const ChatWallpaper({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final wa = WaColors.of(context);
    return ColoredBox(
      color: wa.wallpaper,
      child: CustomPaint(painter: _PlusPattern(wa.wallpaperMark), child: child),
    );
  }
}

class _PlusPattern extends CustomPainter {
  _PlusPattern(this.mark);
  final Color mark;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = mark;
    for (double y = 5; y < size.height + 5; y += 30) {
      for (double x = 5; x < size.width + 5; x += 30) {
        canvas.drawRect(Rect.fromLTWH(x - 5, y - 1, 10, 2), p);
        canvas.drawRect(Rect.fromLTWH(x - 1, y - 5, 2, 4), p);
        canvas.drawRect(Rect.fromLTWH(x - 1, y + 1, 2, 4), p);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _PlusPattern oldDelegate) => oldDelegate.mark != mark;
}
