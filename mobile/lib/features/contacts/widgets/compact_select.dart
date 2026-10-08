import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

/// The web's small native `<select>` (h-7 / h-9, text-xs / text-[13px]), with an
/// optional colour for the chosen value — the follow-up status is tinted by state.
class CompactSelect<T> extends StatelessWidget {
  const CompactSelect({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
    this.valueColor,
    this.height = 32,
    this.fontSize = 12,
    this.bold = false,
  });

  final T value;
  final List<(T, String)> items;
  final ValueChanged<T>? onChanged;
  final Color? valueColor;
  final double height, fontSize;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final style = TextStyle(
      fontSize: fontSize,
      fontWeight: bold ? FontWeight.w500 : FontWeight.w400,
      color: c.foreground,
    );
    return Container(
      height: height,
      padding: const EdgeInsets.only(left: 8, right: 6),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: items.any((i) => i.$1 == value) ? value : null,
          isExpanded: true,
          isDense: true,
          icon: Icon(LucideIcons.chevronDown, size: 12, color: c.foreground.withValues(alpha: 0.7)),
          dropdownColor: c.card,
          borderRadius: BorderRadius.circular(Radii.md),
          style: style,
          selectedItemBuilder: (_) => [
            for (final (_, l) in items)
              Align(
                alignment: Alignment.centerLeft,
                child: Text(l, overflow: TextOverflow.ellipsis, style: style.copyWith(color: valueColor ?? c.foreground)),
              ),
          ],
          items: [
            for (final (v, l) in items)
              DropdownMenuItem(value: v, child: Text(l, overflow: TextOverflow.ellipsis, style: style)),
          ],
          onChanged: onChanged == null ? null : (v) => v is T ? onChanged!(v) : null,
        ),
      ),
    );
  }
}
