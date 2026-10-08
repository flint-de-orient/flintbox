import 'package:flutter/material.dart';

import '../../core/lead_score.dart';
import '../../core/theme/app_colors.dart';

// components/ui/badge.tsx — rounded-full border px-2.5 py-0.5 text-xs font-semibold.
enum BadgeVariant { primary, secondary, destructive, outline, emerald }

class AppBadge extends StatelessWidget {
  const AppBadge(
    this.label, {
    super.key,
    this.variant = BadgeVariant.primary,
    this.bg,
    this.fg,
    this.border,
    this.icon,
    this.dense = false,
  });

  final String label;
  final BadgeVariant variant;
  final Color? bg, fg, border;
  final IconData? icon;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (Color b, Color f, Color br) = switch (variant) {
      BadgeVariant.primary => (c.primary, c.primaryForeground, Colors.transparent),
      BadgeVariant.secondary => (c.secondary, c.secondaryForeground, Colors.transparent),
      BadgeVariant.destructive => (c.destructive, Colors.white, Colors.transparent),
      BadgeVariant.outline => (Colors.transparent, c.foreground, c.border),
      BadgeVariant.emerald => (Brand.secondary, Colors.white, Colors.transparent),
    };
    final fgc = fg ?? f;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: dense ? 8 : 10, vertical: 2),
      decoration: BoxDecoration(
        color: bg ?? b,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border ?? br),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: 12, color: fgc), const SizedBox(width: 4)],
          Text(
            label,
            style: TextStyle(
              fontSize: dense ? 11 : 12,
              fontWeight: dense ? FontWeight.w500 : FontWeight.w600,
              height: 1.4,
              color: fgc,
            ),
          ),
        ],
      ),
    );
  }
}

/// components/LeadBadge.tsx — band label, optional score, CALL flag. A dash when unscored.
class LeadBadge extends StatelessWidget {
  const LeadBadge({super.key, this.score, this.showScore = false});
  final LeadScore? score;
  final bool showScore;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final s = score;
    if (s == null) return Text('—', style: TextStyle(fontSize: 12, color: c.mutedForeground));
    final dark = Theme.of(context).brightness == Brightness.dark;
    final col = leadBadgeColors(s.temperature, dark);
    final level = s.intentLevel.replaceFirst(RegExp(r'^L\d_'), '').replaceAll('_', ' ').toLowerCase();
    return Tooltip(
      message: '${s.leadScore}/100 · $level · ${s.nextBestAction}',
      child: Wrap(
        spacing: 6,
        runSpacing: 4,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          AppBadge(leadLabel[s.temperature] ?? s.temperature,
              bg: col.bg, fg: col.fg, border: col.border, dense: true),
          if (showScore)
            Text('${s.leadScore}',
                style: TextStyle(fontSize: 11, color: c.mutedForeground, fontFeatures: const [FontFeature.tabularFigures()])),
          if (s.humanHandoff)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
              decoration: BoxDecoration(
                color: dark ? const Color(0x802E1065) : const Color(0xFFEDE9FE),
                borderRadius: BorderRadius.circular(4),
              ),
              child: Text('CALL',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: dark ? const Color(0xFFC4B5FD) : const Color(0xFF6D28D9),
                  )),
            ),
        ],
      ),
    );
  }
}

/// components/Avatar.tsx — image, or a muted circle with a person outline.
class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, this.src, this.size = 40, this.name});
  final String? src;
  final String? name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final decoration = BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c.border), color: c.muted);
    if (src != null && src!.isNotEmpty) {
      return Container(
        width: size,
        height: size,
        decoration: decoration,
        clipBehavior: Clip.antiAlias,
        child: Image.network(src!, fit: BoxFit.cover, errorBuilder: (_, __, ___) => _fallback(c)),
      );
    }
    return Container(width: size, height: size, decoration: decoration, child: _fallback(c));
  }

  Widget _fallback(AppColors c) =>
      Center(child: Icon(Icons.person_outline_rounded, size: size * 0.55, color: c.mutedForeground));
}
