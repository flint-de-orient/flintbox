import 'package:flutter/material.dart';

import '../../../shared/ui/ui.dart';

// The .viz-root chart palette from index.css, light and dark. Charts read their
// colours from here rather than the semantic tokens, as the web's do.
class Viz {
  const Viz._({
    required this.cold,
    required this.warm,
    required this.hot,
    required this.priority,
    required this.other,
    required this.grid,
    required this.chWhatsapp,
    required this.chFacebook,
    required this.chInstagram,
    required this.chEmail,
    required this.won,
    required this.lost,
  });

  final Color cold, warm, hot, priority, other, grid;
  final Color chWhatsapp, chFacebook, chInstagram, chEmail;
  final Color won, lost;

  static const _light = Viz._(
    cold: Color(0xFF2A78D6),
    warm: Color(0xFFEDA100),
    hot: Color(0xFFE34948),
    priority: Color(0xFF4A3AA7),
    other: Color(0xFF9CA3AF),
    grid: Color(0xFFE6E6E3),
    chWhatsapp: Color(0xFF0E7C42),
    chFacebook: Color(0xFF1877F2),
    chInstagram: Color(0xFFC13584),
    chEmail: Color(0xFFF26D5B),
    won: Color(0xFF2A78D6),
    lost: Color(0xFFE34948),
  );

  static const _dark = Viz._(
    cold: Color(0xFF3987E5),
    warm: Color(0xFFC98500),
    hot: Color(0xFFCF4444),
    priority: Color(0xFF9085E9),
    other: Color(0xFF6B7280),
    grid: Color(0xFF2C2C2A),
    chWhatsapp: Color(0xFF17A05A),
    chFacebook: Color(0xFF3E92F5),
    chInstagram: Color(0xFFCE5C9C),
    chEmail: Color(0xFFE96652),
    won: Color(0xFF3987E5),
    lost: Color(0xFFCF4444),
  );

  static Viz of(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark ? _dark : _light;

  /// Temperature band colour by the server's key.
  Color band(String key) => switch (key) {
        'COLD' => cold,
        'WARM' => warm,
        'HOT' => hot,
        'PRIORITY_HOT' => priority,
        _ => other,
      };

  Color channel(String key) => switch (key) {
        'whatsapp' => chWhatsapp,
        'facebook' => chFacebook,
        'instagram' => chInstagram,
        _ => chEmail,
      };
}

const tabular = [FontFeature.tabularFigures()];

/// Thousands separators, like the web's toLocaleString().
String fmtInt(num n) {
  final s = n.round().abs().toString();
  final b = StringBuffer(n < 0 ? '-' : '');
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(',');
    b.write(s[i]);
  }
  return b.toString();
}

/// JS prints 12 and 12.5 for the same number type; Dart prints 12.0, so match JS.
String fmtNum(num n) => n == n.roundToDouble() ? '${n.round()}' : '$n';

/// The dashboard card: rounded-xl border bg-card with the 0 1px 4px brand shadow.
class DashCard extends StatelessWidget {
  const DashCard({super.key, required this.child, this.radius = Radii.xl, this.clip = false});
  final Widget child;
  final double radius;
  final bool clip;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      clipBehavior: clip ? Clip.antiAlias : Clip.none,
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.05), blurRadius: 4, offset: Offset(0, 1))],
      ),
      child: child,
    );
  }
}

/// Card header strip: title (+ subtitle) on the left, an optional trailing widget,
/// with a bottom border (px-5 py-4 border-b).
class CardHeader extends StatelessWidget {
  const CardHeader({super.key, required this.title, this.subtitle, this.trailing, this.below});
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final Widget? below;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(subtitle!, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                    ],
                  ],
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          if (below != null) ...[const SizedBox(height: 10), below!],
        ],
      ),
    );
  }
}

/// The web's `pill(active)` toggle button.
class Pill extends StatelessWidget {
  const Pill({super.key, required this.label, required this.active, required this.onTap, this.trailing, this.leading});
  final String label;
  final bool active;
  final VoidCallback? onTap;
  final Widget? trailing;
  final IconData? leading;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: active ? c.foreground : Colors.transparent,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: active ? c.foreground : c.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (leading != null) ...[
                Icon(leading, size: 14, color: active ? c.background : c.mutedForeground),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: active ? c.background : c.mutedForeground,
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 4), trailing!],
            ],
          ),
        ),
      ),
    );
  }
}

/// Amber notice used for load errors and server-version mismatches.
class AmberNotice extends StatelessWidget {
  const AmberNotice(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    const amber = Color(0xFFF59E0B);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: amber.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: amber.withValues(alpha: 0.30)),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, color: dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309)),
      ),
    );
  }
}

/// Small square swatch + label (chart legends).
class LegendDot extends StatelessWidget {
  const LegendDot({super.key, required this.color, required this.label, this.size = 10, this.fontSize = 11});
  final Color color;
  final String label;
  final double size, fontSize;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(size * 0.3)),
          ),
          const SizedBox(width: 6),
          Text(label, style: TextStyle(fontSize: fontSize, color: context.colors.mutedForeground)),
        ],
      );
}

/// Placeholder shown in a chart's slot while it has nothing to draw.
class ChartPlaceholder extends StatelessWidget {
  const ChartPlaceholder(this.text, {super.key, this.height = 220});
  final String text;
  final double height;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: height,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(text,
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 14, color: context.colors.mutedForeground)),
          ),
        ),
      );
}
