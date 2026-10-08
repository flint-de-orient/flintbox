import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../data/template_models.dart';

// Small pieces the template screens share.

bool isDark(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

/// font-mono, used for template names and phone numbers.
TextStyle mono({double size = 12, FontWeight weight = FontWeight.w400, Color? color}) =>
    GoogleFonts.robotoMono(fontSize: size, fontWeight: weight, color: color);

/// Status pill with STATUS_STYLE colours.
class TemplateStatusBadge extends StatelessWidget {
  const TemplateStatusBadge(this.status, {super.key, this.small = false});
  final String status;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final s = statusColors(status,
        dark: isDark(context), muted: c.muted, mutedFg: c.mutedForeground, borderColor: c.border);
    return Container(
      padding: EdgeInsets.symmetric(horizontal: small ? 6 : 8, vertical: small ? 1 : 2),
      decoration: BoxDecoration(
        color: s.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: s.border),
      ),
      child: Text(statusLabel[status] ?? status,
          style: TextStyle(fontSize: small ? 10 : 11, fontWeight: FontWeight.w600, color: s.fg, height: 1.3)),
    );
  }
}

enum CalloutTone { amber, red, muted }

/// The bordered notes: amber notices, the red "needs changes" review note, and
/// the muted review note.
class Callout extends StatelessWidget {
  const Callout(this.text, {super.key, this.tone = CalloutTone.amber, this.icon, this.fontSize = 12});
  final String text;
  final CalloutTone tone;
  final IconData? icon;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = isDark(context);
    final (Color bg, Color fg, Color border) = switch (tone) {
      CalloutTone.amber => dark
          ? (const Color(0xFF451A03).withValues(alpha: 0.3), const Color(0xFFFDE68A), const Color(0xFF78350F))
          : (const Color(0xFFFFFBEB), const Color(0xFF78350F), const Color(0xFFFDE68A)),
      CalloutTone.red => dark
          ? (const Color(0xFF450A0A).withValues(alpha: 0.3), const Color(0xFFFCA5A5), const Color(0xFF7F1D1D))
          : (const Color(0xFFFEF2F2), const Color(0xFFB91C1C), const Color(0xFFFECACA)),
      CalloutTone.muted => (c.muted.withValues(alpha: 0.4), c.mutedForeground, c.border),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (icon != null) ...[
            Padding(padding: const EdgeInsets.only(top: 1), child: Icon(icon, size: 16, color: fg)),
            const SizedBox(width: 8),
          ],
          Expanded(child: Text(text, style: TextStyle(fontSize: fontSize, height: 1.5, color: fg))),
        ],
      ),
    );
  }
}

/// The web's form label: text-[10px] font-semibold uppercase tracking-wide muted.
class CapsLabel extends StatelessWidget {
  const CapsLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.5,
          color: context.colors.mutedForeground,
        ),
      );
}

/// Red inline error, as the builder's role="alert" line.
class InlineError extends StatelessWidget {
  const InlineError(this.text, {super.key, this.color = const Color(0xFFDC2626)});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.only(top: 1), child: Icon(LucideIcons.circleAlert, size: 14, color: color)),
          const SizedBox(width: 6),
          Expanded(child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: color))),
        ],
      );
}

/// sonner's toast.warning — showToast only has success and error.
void showWarningToast(BuildContext context, String message) {
  final c = context.colors;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(
        children: [
          Icon(LucideIcons.triangleAlert, size: 18, color: c.warning),
          const SizedBox(width: 10),
          Expanded(child: Text(message)),
        ],
      ),
    ));
}

/// Header bar for full-route screens: card surface, border-bottom, back arrow.
class FullScreenHeader extends StatelessWidget implements PreferredSizeWidget {
  const FullScreenHeader({super.key, required this.title, this.subtitle, this.onBack});
  final String title;
  final String? subtitle;
  final VoidCallback? onBack;

  @override
  Size get preferredSize => Size.fromHeight(subtitle == null ? 56 : 72);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: c.card,
      child: SafeArea(
        bottom: false,
        child: Container(
          height: preferredSize.height,
          padding: const EdgeInsets.only(left: 4, right: 16),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
          child: Row(
            children: [
              IconButton(
                tooltip: 'Back',
                icon: Icon(LucideIcons.arrowLeft, size: 20, color: c.foreground),
                onPressed: onBack ?? () => Navigator.of(context).maybePop(),
              ),
              const SizedBox(width: 4),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, letterSpacing: -0.3)),
                    if (subtitle != null)
                      Text(subtitle!,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Fixed footer bar for full-route screens (the dialog footer on the web).
class BottomBar extends StatelessWidget {
  const BottomBar({super.key, required this.children, this.top});
  final List<Widget> children;
  final Widget? top;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      decoration: BoxDecoration(color: c.card, border: Border(top: BorderSide(color: c.border))),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (top != null) ...[top!, const SizedBox(height: 8)],
              Row(mainAxisAlignment: MainAxisAlignment.end, children: children),
            ],
          ),
        ),
      ),
    );
  }
}
