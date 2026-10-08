import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

/// `text-[11px] font-semibold uppercase tracking-wide text-muted-foreground`,
/// the small caption the web puts above its form controls.
class CapsLabel extends StatelessWidget {
  const CapsLabel(this.text, {super.key, this.size = 11});
  final String text;
  final double size;

  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: size,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.4,
          color: context.colors.mutedForeground,
        ),
      );
}

/// The red inline error line: circle-alert icon + text-xs font-medium text-red-600.
class InlineError extends StatelessWidget {
  const InlineError(this.message, {super.key, this.size = 12});
  final String message;
  final double size;

  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: Icon(LucideIcons.circleAlert, size: size + 2, color: const Color(0xFFDC2626)),
          ),
          const SizedBox(width: 6),
          Expanded(
            child: Text(message,
                style: TextStyle(fontSize: size, fontWeight: FontWeight.w500, color: const Color(0xFFDC2626))),
          ),
        ],
      );
}
