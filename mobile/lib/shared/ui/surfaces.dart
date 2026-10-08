import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_theme.dart';
import 'buttons.dart';

/// shadcn `<Card>`: rounded-lg border bg-card shadow-sm.
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    required this.child,
    this.title,
    this.subtitle,
    this.trailing,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
  });
  final Widget child;
  final String? title;
  final String? subtitle;
  final Widget? trailing;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final body = Padding(
      padding: padding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (title != null) ...[
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title!, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, letterSpacing: -0.2)),
                      if (subtitle != null) ...[
                        const SizedBox(height: 2),
                        Text(subtitle!, style: TextStyle(fontSize: 13, color: c.mutedForeground)),
                      ],
                    ],
                  ),
                ),
                if (trailing != null) trailing!,
              ],
            ),
            const SizedBox(height: 12),
          ],
          child,
        ],
      ),
    );
    return Material(
      color: c.card,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: c.border),
            boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: body,
        ),
      ),
    );
  }
}

/// Scrollable page body with pull-to-refresh and the app's page padding.
class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.children, this.onRefresh, this.padding});
  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) {
    final list = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: padding ?? const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: children,
    );
    if (onRefresh == null) return list;
    return RefreshIndicator(color: Brand.secondary, onRefresh: onRefresh!, child: list);
  }
}

/// Dashboard-style KPI tile.
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.icon, this.hint, this.accent});
  final String label;
  final String value;
  final IconData? icon;
  final String? hint;
  final Color? accent;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SectionCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: c.mutedForeground)),
                const SizedBox(height: 6),
                Text(value, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.5)),
                if (hint != null) ...[
                  const SizedBox(height: 2),
                  Text(hint!, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                ],
              ],
            ),
          ),
          if (icon != null)
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: (accent ?? Brand.secondary).withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(Radii.md),
              ),
              child: Icon(icon, size: 18, color: accent ?? Brand.secondary),
            ),
        ],
      ),
    );
  }
}

/// shadcn `<Tabs>` list: muted pill track, active tab on card.
class AppTabs<T> extends StatelessWidget {
  const AppTabs({super.key, required this.value, required this.tabs, required this.onChanged});
  final T value;
  final List<(T, String)> tabs;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(Radii.md)),
        child: Row(
          children: [
            for (final (v, l) in tabs)
              GestureDetector(
                onTap: () => onChanged(v),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 150),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: v == value ? c.card : Colors.transparent,
                    borderRadius: BorderRadius.circular(Radii.sm),
                    boxShadow: v == value
                        ? const [BoxShadow(color: Color(0x0F000000), blurRadius: 2, offset: Offset(0, 1))]
                        : null,
                  ),
                  child: Text(
                    l,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: v == value ? c.foreground : c.mutedForeground,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// A horizontal row of filter chips (the web's pill filters).
class FilterChips<T> extends StatelessWidget {
  const FilterChips({super.key, required this.value, required this.options, required this.onChanged});
  final T value;
  final List<(T, String)> options;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SizedBox(
      height: 32,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: options.length,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (_, i) {
          final (v, l) = options[i];
          final on = v == value;
          return GestureDetector(
            onTap: () => onChanged(v),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: on ? Brand.secondary : c.card,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: on ? Brand.secondary : c.border),
              ),
              child: Text(l,
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: on ? Colors.white : c.foreground)),
            ),
          );
        },
      ),
    );
  }
}

/// Bottom sheet styled like the web's `<Dialog>`: card surface, title, close button.
Future<T?> showAppSheet<T>(
  BuildContext context, {
  required String title,
  String? description,
  required Widget Function(BuildContext) builder,
  bool fullHeight = false,
}) {
  final c = context.colors;
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: c.card,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl))),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * (fullHeight ? 0.95 : 0.9)),
        child: Column(
          mainAxisSize: fullHeight ? MainAxisSize.max : MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                margin: const EdgeInsets.only(top: 8),
                width: 36,
                height: 4,
                decoration: BoxDecoration(color: c.border, borderRadius: BorderRadius.circular(2)),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 8, 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, letterSpacing: -0.3)),
                        if (description != null) ...[
                          const SizedBox(height: 4),
                          Text(description, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                        ],
                      ],
                    ),
                  ),
                  Btn.icon(icon: LucideIcons.x, onPressed: () => Navigator.of(ctx).pop(), tooltip: 'Close'),
                ],
              ),
            ),
            Flexible(
              fit: fullHeight ? FlexFit.tight : FlexFit.loose,
              child: Builder(builder: builder),
            ),
          ],
        ),
      ),
    ),
  );
}

/// shadcn `<AlertDialog>`.
Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  String? message,
  String confirmLabel = 'Continue',
  bool destructive = false,
}) async {
  final c = context.colors;
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: c.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: BorderSide(color: c.border)),
      title: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
      content: message == null ? null : Text(message, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
      actions: [
        Btn(label: 'Cancel', variant: BtnVariant.outline, onPressed: () => Navigator.pop(ctx, false)),
        Btn(
          label: confirmLabel,
          variant: destructive ? BtnVariant.destructive : BtnVariant.primary,
          onPressed: () => Navigator.pop(ctx, true),
        ),
      ],
    ),
  );
  return ok ?? false;
}

/// One row in a list (contact, conversation, client): leading, title, subtitle, trailing.
class ListRow extends StatelessWidget {
  const ListRow({
    super.key,
    required this.title,
    this.subtitle,
    this.leading,
    this.trailing,
    this.onTap,
    this.selected = false,
    this.bottom,
  });
  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;
  final Widget? bottom;
  final VoidCallback? onTap;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: selected ? c.accent : Colors.transparent,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (leading != null) ...[leading!, const SizedBox(width: 12)],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    if (subtitle != null && subtitle!.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(subtitle!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 13, color: c.mutedForeground)),
                    ],
                    if (bottom != null) ...[const SizedBox(height: 6), bottom!],
                  ],
                ),
              ),
              if (trailing != null) ...[const SizedBox(width: 8), trailing!],
            ],
          ),
        ),
      ),
    );
  }
}
