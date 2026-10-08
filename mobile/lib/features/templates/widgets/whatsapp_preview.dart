import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../data/template_models.dart';

// components/templates/WhatsAppPreview.tsx — the message as WhatsApp will show
// it, with sample values filled in. Fixed WhatsApp colours, not theme tokens:
// the chat looks the same in light and dark, as on the web.
class WhatsAppPreview extends StatelessWidget {
  const WhatsAppPreview({
    super.key,
    required this.headerFormat,
    required this.headerText,
    required this.headerSamples,
    required this.headerImage,
    required this.body,
    required this.bodySamples,
    required this.footer,
    required this.buttons,
  });

  /// From a template as stored.
  factory WhatsAppPreview.of(MessageTemplate t) => WhatsAppPreview(
        headerFormat: t.headerFormat,
        headerText: t.headerText,
        headerSamples: t.headerSamples,
        headerImage: t.headerImage == null ? null : NetworkImage(fileUrl(t.headerImage!)),
        body: t.body,
        bodySamples: t.bodySamples,
        footer: t.footer,
        buttons: t.buttons,
      );

  final String headerFormat, headerText;
  final List<String> headerSamples;
  /// A newly picked file (MemoryImage) or the stored image (NetworkImage).
  final ImageProvider? headerImage;
  final String body;
  final List<String> bodySamples;
  final String footer;
  final List<TemplateButton> buttons;

  static const _wallpaper = Color(0xFFECE5DD);
  static const _neutral100 = Color(0xFFF5F5F5);
  static const _neutral200 = Color(0xFFE5E5E5);
  static const _neutral400 = Color(0xFFA3A3A3);
  static const _neutral500 = Color(0xFF737373);
  static const _neutral800 = Color(0xFF262626);
  static const _neutral900 = Color(0xFF171717);
  static const _link = Color(0xFF00A5F4);

  @override
  Widget build(BuildContext context) {
    final renderedHeader = renderWithSamples(headerText, headerSamples);
    final renderedBody = renderWithSamples(body, bodySamples);
    final time = DateFormat('hh:mm a', 'en_IN').format(DateTime.now());

    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: CustomPaint(
        painter: _WallpaperPainter(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 290),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                      boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (headerFormat == 'IMAGE')
                          AspectRatio(
                            aspectRatio: 4 / 3,
                            child: ColoredBox(
                              color: _neutral100,
                              child: headerImage != null
                                  ? Image(
                                      image: headerImage!,
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, __, ___) => const _ImagePlaceholder(),
                                    )
                                  : const _ImagePlaceholder(),
                            ),
                          ),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (headerFormat == 'TEXT' && renderedHeader.isNotEmpty) ...[
                                Text(renderedHeader,
                                    style: const TextStyle(
                                        fontSize: 13, fontWeight: FontWeight.w700, color: _neutral900, height: 1.375)),
                                const SizedBox(height: 6),
                              ],
                              Text(
                                renderedBody.isNotEmpty ? renderedBody : 'Your message will appear here.',
                                style: TextStyle(
                                  fontSize: 13,
                                  height: 1.375,
                                  color: renderedBody.isNotEmpty ? _neutral800 : _neutral400,
                                ),
                              ),
                              if (footer.isNotEmpty) ...[
                                const SizedBox(height: 6),
                                Text(footer, style: const TextStyle(fontSize: 11, color: _neutral500)),
                              ],
                              const SizedBox(height: 4),
                              Text(time,
                                  textAlign: TextAlign.right,
                                  style: const TextStyle(fontSize: 10, color: _neutral400)),
                            ],
                          ),
                        ),
                        if (buttons.isNotEmpty)
                          Container(
                            decoration: const BoxDecoration(border: Border(top: BorderSide(color: _neutral200))),
                            child: Column(
                              children: [
                                for (var i = 0; i < buttons.length; i++)
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                    decoration: BoxDecoration(
                                      border: i == buttons.length - 1
                                          ? null
                                          : const Border(bottom: BorderSide(color: _neutral100)),
                                    ),
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        if (buttons[i].type == 'URL') ...[
                                          const Icon(LucideIcons.externalLink, size: 13, color: _link),
                                          const SizedBox(width: 6),
                                        ],
                                        if (buttons[i].type == 'PHONE_NUMBER') ...[
                                          const Icon(LucideIcons.phone, size: 13, color: _link),
                                          const SizedBox(width: 6),
                                        ],
                                        Flexible(
                                          child: Text(
                                            buttons[i].text.isNotEmpty ? buttons[i].text : 'Button',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                                fontSize: 13, fontWeight: FontWeight.w500, color: _link),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text('Preview with your example values',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 10, color: _neutral500)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ImagePlaceholder extends StatelessWidget {
  const _ImagePlaceholder();
  @override
  Widget build(BuildContext context) => const Center(
        child: Text('Header image', style: TextStyle(fontSize: 11, color: WhatsAppPreview._neutral400)),
      );
}

/// The web's inline SVG wallpaper: a 60px tile with four small plus signs in
/// #c8b89a at 15% over WhatsApp's beige.
class _WallpaperPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = WhatsAppPreview._wallpaper);
    final p = Paint()..color = const Color(0xFFC8B89A).withValues(alpha: 0.15);
    // One path, so the centre of each plus is not painted twice.
    final path = Path();
    for (double y = 0; y < size.height; y += 60) {
      for (double x = 0; x < size.width; x += 60) {
        for (final (cx, cy) in const [(5.0, 5.0), (35.0, 5.0), (5.0, 35.0), (35.0, 35.0)]) {
          // A 10×10 plus with 2px arms, centred on (cx, cy).
          path
            ..addRect(Rect.fromLTWH(x + cx - 1, y + cy - 5, 2, 10))
            ..addRect(Rect.fromLTWH(x + cx - 5, y + cy - 1, 10, 2));
        }
      }
    }
    canvas.drawPath(path, p);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
