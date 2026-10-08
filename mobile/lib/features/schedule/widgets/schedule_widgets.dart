import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../shared/ui/ui.dart';

// Pieces shared by ScheduleLeads and DoctorAppointments.

/// `Field` in both pages: a small uppercase caption over the full, wrapping value.
class DetailField extends StatelessWidget {
  const DetailField(this.label, this.value, {super.key});
  final String label;
  final String? value;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final v = value?.trim() ?? '';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Caption(label),
        const SizedBox(height: 2),
        Text(v.isEmpty ? '—' : v, style: TextStyle(fontSize: 14, color: c.foreground)),
      ],
    );
  }
}

/// text-[10px] font-semibold uppercase tracking-wide text-muted-foreground
class Caption extends StatelessWidget {
  const Caption(this.text, {super.key, this.icon});
  final String text;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final label = Text(
      text.toUpperCase(),
      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: c.mutedForeground),
    );
    if (icon == null) return label;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [Icon(icon, size: 12, color: c.mutedForeground), const SizedBox(width: 6), label],
    );
  }
}

/// grid-cols-2 gap-x-4 gap-y-3, where a `(widget, true)` entry spans both columns.
class DetailGrid extends StatelessWidget {
  const DetailGrid({super.key, required this.items});
  final List<(Widget, bool)> items;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (_, box) {
      const gap = 16.0;
      final half = (box.maxWidth - gap) / 2;
      return Wrap(
        spacing: gap,
        runSpacing: 12,
        children: [
          for (final (w, full) in items) SizedBox(width: full ? box.maxWidth : half, child: w),
        ],
      );
    });
  }
}

/// Visit status pill — display only.
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final done = status == 'Completed';
    final fg = done ? (dark ? Brand.emerald400 : Brand.emerald600) : c.mutedForeground;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: done ? Brand.secondary.withValues(alpha: 0.1) : c.muted,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: done ? Brand.secondary.withValues(alpha: 0.3) : c.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(done ? LucideIcons.circleCheck : LucideIcons.clock, size: 10, color: fg),
          const SizedBox(width: 2),
          Text(done ? 'Completed' : 'Pending',
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg, height: 1.3)),
        ],
      ),
    );
  }
}

/// Error banner: rounded-xl border-destructive/30 bg-destructive/10.
class ErrorBanner extends StatelessWidget {
  const ErrorBanner(this.message, {super.key, this.dense = false});
  final String message;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(horizontal: dense ? 12 : 16, vertical: dense ? 8 : 12),
      decoration: BoxDecoration(
        color: c.destructive.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(dense ? Radii.md : Radii.lg),
        border: Border.all(color: c.destructive.withValues(alpha: 0.3)),
      ),
      child: Text(message, style: TextStyle(fontSize: dense ? 12 : 14, color: c.destructive)),
    );
  }
}

/// The 4 pulsing h-20 rounded-2xl placeholders shown while the list loads.
class ListSkeleton extends StatefulWidget {
  const ListSkeleton({super.key, this.count = 4, this.height = 80, this.columns = 1});
  final int count;
  final double height;
  final int columns;

  @override
  State<ListSkeleton> createState() => _ListSkeletonState();
}

class _ListSkeletonState extends State<ListSkeleton> with SingleTickerProviderStateMixin {
  late final _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    Widget box() => Container(
          height: widget.height,
          decoration: BoxDecoration(
            color: c.muted,
            borderRadius: BorderRadius.circular(widget.columns == 1 ? Radii.xl : Radii.md),
          ),
        );
    return FadeTransition(
      opacity: Tween(begin: 1.0, end: 0.5).animate(_pulse),
      child: widget.columns == 1
          ? Column(children: [
              for (var i = 0; i < widget.count; i++) ...[if (i > 0) const SizedBox(height: 12), box()],
            ])
          : GridView(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: widget.columns,
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                mainAxisExtent: widget.height,
              ),
              children: [for (var i = 0; i < widget.count; i++) box()],
            ),
    );
  }
}

/// The dashed "nothing here" card (rounded-2xl border-dashed bg-card).
class EmptyCard extends StatelessWidget {
  const EmptyCard({
    super.key,
    required this.icon,
    required this.title,
    this.message,
    this.action,
    this.iconBox,
    this.bold = false,
    this.vPad = 96,
  });
  final IconData icon;
  final String title;
  final String? message;
  final Widget? action;
  final Widget? iconBox; // a custom tile instead of the plain icon
  final bool bold;
  final double vPad;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.symmetric(vertical: vPad, horizontal: 24),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: Column(
        children: [
          iconBox ?? Icon(icon, size: 48, color: c.mutedForeground.withValues(alpha: 0.4)),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 18,
              fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
              color: bold ? c.foreground : c.mutedForeground,
            ),
          ),
          if (message != null) ...[
            const SizedBox(height: 4),
            Text(message!, textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
          ],
          if (action != null) ...[const SizedBox(height: 12), action!],
        ],
      ),
    );
  }
}

/// A read-only input that opens a picker (the web's <input type="date|time">).
class PickerInput extends StatelessWidget {
  const PickerInput({
    super.key,
    required this.value,
    required this.placeholder,
    required this.icon,
    required this.onTap,
    this.onClear,
  });
  final String value;
  final String placeholder;
  final IconData icon;
  final VoidCallback onTap;

  /// Shown as an × once a value is set, as a native date/time input can be cleared.
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: c.background,
      borderRadius: BorderRadius.circular(Radii.md),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.md),
        onTap: onTap,
        child: Container(
          height: 40,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: c.input),
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  value.isEmpty ? placeholder : value,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 14, color: value.isEmpty ? c.mutedForeground : c.foreground),
                ),
              ),
              if (onClear != null && value.isNotEmpty)
                GestureDetector(
                  onTap: onClear,
                  behavior: HitTestBehavior.opaque,
                  child: Padding(
                    padding: const EdgeInsets.only(left: 4, right: 6),
                    child: Icon(LucideIcons.x, size: 14, color: c.mutedForeground),
                  ),
                )
              else
                Icon(icon, size: 16, color: c.mutedForeground),
            ],
          ),
        ),
      ),
    );
  }
}

/// AlertDialog with the web's own button wording ("No" / "Yes, update").
Future<bool> confirmYesNo(
  BuildContext context, {
  required String title,
  String? message,
  required String yesLabel,
  String noLabel = 'No',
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
        Btn(label: noLabel, variant: BtnVariant.outline, onPressed: () => Navigator.pop(ctx, false)),
        Btn(
          label: yesLabel,
          variant: destructive ? BtnVariant.destructive : BtnVariant.primary,
          onPressed: () => Navigator.pop(ctx, true),
        ),
      ],
    ),
  );
  return ok ?? false;
}

/// DoctorAppointments' dialogs: a teal-gradient header with an icon tile,
/// title and subtitle, a scrolling body and a muted footer.
Future<T?> showBrandSheet<T>(
  BuildContext context, {
  required String title,
  required String subtitle,
  required IconData icon,
  required Widget Function(BuildContext) builder,
}) {
  final c = context.colors;
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: c.card,
    clipBehavior: Clip.antiAlias,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl))),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.9),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              decoration: const BoxDecoration(gradient: Brand.gradientPrimary),
              padding: const EdgeInsets.fromLTRB(20, 20, 8, 20),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(Radii.lg),
                      border: Border.all(color: Colors.white.withValues(alpha: 0.2)),
                    ),
                    child: Icon(icon, size: 20, color: Colors.white),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.3, color: Colors.white)),
                        const SizedBox(height: 2),
                        Text(subtitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.7))),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close',
                    icon: Icon(LucideIcons.x, size: 18, color: Colors.white.withValues(alpha: 0.8)),
                    onPressed: () => Navigator.of(ctx).pop(),
                  ),
                ],
              ),
            ),
            Flexible(child: Builder(builder: builder)),
          ],
        ),
      ),
    ),
  );
}

/// Footer bar of a brand sheet: border-t bg-muted/30 px-5 py-4.
class SheetFooter extends StatelessWidget {
  const SheetFooter({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 16 + MediaQuery.of(context).padding.bottom),
      decoration: BoxDecoration(
        color: c.muted.withValues(alpha: 0.3),
        border: Border(top: BorderSide(color: c.border)),
      ),
      child: Row(mainAxisAlignment: MainAxisAlignment.end, children: children),
    );
  }
}

/// A gradient-filled action button (from-#10B981 to-#34d399 on the web).
class GradientBtn extends StatelessWidget {
  const GradientBtn({super.key, required this.label, required this.icon, this.onPressed, this.loading = false});
  final String label;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    return Opacity(
      opacity: enabled ? 1 : 0.6,
      child: Material(
        color: Colors.transparent,
        child: Ink(
          decoration: BoxDecoration(
            gradient: const LinearGradient(colors: [Brand.secondary, Brand.emerald400]),
            borderRadius: BorderRadius.circular(Radii.md),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(Radii.md),
            onTap: enabled ? onPressed : null,
            child: Container(
              height: 40,
              padding: const EdgeInsets.symmetric(horizontal: 20),
              alignment: Alignment.center,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, size: 16, color: Colors.white),
                  const SizedBox(width: 6),
                  Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The header "Schedule" button on the web opens the public booking page in a
/// new tab. On the phone the same link can be opened, copied or shared.
Future<void> showBookingLinkSheet(BuildContext context, String url) {
  return showAppSheet<void>(
    context,
    title: 'Schedule',
    description: 'Open the public booking page',
    builder: (ctx) {
      final c = ctx.colors;
      return SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 8, 20, 20 + MediaQuery.of(ctx).padding.bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: c.muted,
                borderRadius: BorderRadius.circular(Radii.md),
                border: Border.all(color: c.border),
              ),
              child: Row(
                children: [
                  Icon(LucideIcons.link, size: 14, color: c.mutedForeground),
                  const SizedBox(width: 8),
                  Expanded(child: SelectableText(url, style: const TextStyle(fontSize: 13))),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Btn(
              label: 'Open booking page',
              icon: LucideIcons.externalLink,
              variant: BtnVariant.brand,
              expand: true,
              onPressed: () async {
                final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
                if (!ok && context.mounted) showToast(context, 'Could not open the booking page', error: true);
              },
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: Btn(
                    label: 'Copy link',
                    icon: LucideIcons.copy,
                    variant: BtnVariant.outline,
                    expand: true,
                    onPressed: () async {
                      await Clipboard.setData(ClipboardData(text: url));
                      // Toast on the page, not under the sheet.
                      if (ctx.mounted) Navigator.of(ctx).pop();
                      if (context.mounted) showToast(context, 'Booking link copied');
                    },
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Btn(
                    label: 'Share',
                    icon: LucideIcons.share2,
                    variant: BtnVariant.outline,
                    expand: true,
                    onPressed: () => SharePlus.instance.share(ShareParams(text: url)),
                  ),
                ),
              ],
            ),
          ],
        ),
      );
    },
  );
}
