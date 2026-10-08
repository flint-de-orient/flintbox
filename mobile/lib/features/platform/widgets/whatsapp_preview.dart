import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/app_theme.dart';
import '../platform_models.dart';

// components/templates/WhatsAppPreview.tsx — the message as WhatsApp will show
// it, with sample values filled in. Fixed WhatsApp colours in both themes.
class WhatsAppPreview extends StatelessWidget {
  const WhatsAppPreview({super.key, required this.t});
  final AdminTemplate t;

  static const _wallpaper = Color(0xFFECE5DD);
  static const _link = Color(0xFF00A5F4);

  @override
  Widget build(BuildContext context) {
    final header = renderWithSamples(t.headerText, t.headerSamples);
    final body = renderWithSamples(t.body, t.bodySamples);
    final now = DateFormat('hh:mm a', 'en_IN').format(DateTime.now()).toLowerCase();

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: _wallpaper, borderRadius: BorderRadius.circular(Radii.lg)),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 290),
          child: Column(
            children: [
              Container(
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(Radii.md),
                  boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (t.headerFormat == 'IMAGE')
                      AspectRatio(
                        aspectRatio: 4 / 3,
                        child: ColoredBox(
                          color: const Color(0xFFF5F5F5),
                          child: t.headerImage != null
                              ? Image.network(t.headerImage!.fullUrl, fit: BoxFit.cover, errorBuilder: (_, __, ___) => _imageHint())
                              : _imageHint(),
                        ),
                      ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (t.headerFormat == 'TEXT' && header.isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Text(header,
                                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Color(0xFF171717))),
                            ),
                          body.isNotEmpty
                              ? Text(body, style: const TextStyle(fontSize: 13, height: 1.375, color: Color(0xFF262626)))
                              : const Text('Your message will appear here.',
                                  style: TextStyle(fontSize: 13, color: Color(0xFFA3A3A3))),
                          if (t.footer.isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 6),
                              child: Text(t.footer, style: const TextStyle(fontSize: 11, color: Color(0xFF737373))),
                            ),
                          const SizedBox(height: 4),
                          Align(
                            alignment: Alignment.centerRight,
                            child: Text(now, style: const TextStyle(fontSize: 10, color: Color(0xFFA3A3A3))),
                          ),
                        ],
                      ),
                    ),
                    if (t.buttons.isNotEmpty)
                      Container(
                        decoration: const BoxDecoration(border: Border(top: BorderSide(color: Color(0xFFE5E5E5)))),
                        child: Column(
                          children: [
                            for (var i = 0; i < t.buttons.length; i++)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                                decoration: BoxDecoration(
                                  border: i == t.buttons.length - 1
                                      ? null
                                      : const Border(bottom: BorderSide(color: Color(0xFFF5F5F5))),
                                ),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    if (t.buttons[i].type == 'URL') ...[
                                      const Icon(LucideIcons.externalLink, size: 13, color: _link),
                                      const SizedBox(width: 6),
                                    ],
                                    if (t.buttons[i].type == 'PHONE_NUMBER') ...[
                                      const Icon(LucideIcons.phone, size: 13, color: _link),
                                      const SizedBox(width: 6),
                                    ],
                                    Flexible(
                                      child: Text(
                                        t.buttons[i].text.isEmpty ? 'Button' : t.buttons[i].text,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: _link),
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
              const SizedBox(height: 8),
              const Text('Preview with your example values',
                  textAlign: TextAlign.center, style: TextStyle(fontSize: 10, color: Color(0xFF737373))),
            ],
          ),
        ),
      ),
    );
  }

  Widget _imageHint() => const Center(
        child: Text('Header image', style: TextStyle(fontSize: 11, color: Color(0xFFA3A3A3))),
      );
}
