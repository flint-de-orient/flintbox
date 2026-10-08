import 'package:flutter/material.dart';
import '../../../core/router/drill_down.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

// Small pieces shared by the leads screens. Tailwind colours the web pages
// hard-code (red-50, emerald-600…) are spelled out here once.

class Tw {
  static const red50 = Color(0xFFFEF2F2);
  static const red200 = Color(0xFFFECACA);
  static const red400 = Color(0xFFF87171);
  static const red500 = Color(0xFFEF4444);
  static const red600 = Color(0xFFDC2626);
  static const red900 = Color(0xFF7F1D1D);
  static const red950 = Color(0xFF450A0A);
  static const emerald50 = Color(0xFFECFDF5);
  static const emerald200 = Color(0xFFA7F3D0);
  static const emerald400 = Color(0xFF34D399);
  static const emerald500 = Color(0xFF10B981);
  static const emerald600 = Color(0xFF059669);
  static const emerald700 = Color(0xFF047857);
  static const emerald900 = Color(0xFF064E3B);
  static const emerald950 = Color(0xFF022C22);
  static const slate50 = Color(0xFFF8FAFC);
  static const slate100 = Color(0xFFF1F5F9);
  static const slate200 = Color(0xFFE2E8F0);
  static const slate600 = Color(0xFF475569);
  static const slate700 = Color(0xFF334155);
  static const gray400 = Color(0xFF9CA3AF);
  static const gray600 = Color(0xFF4B5563);
  static const neutral500 = Color(0xFF737373);
  static const neutral900 = Color(0xFF171717);
}

bool isDark(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

/// The Listings pages' confirm modals: a title, a line of context, No / Yes.
Future<bool> confirmYesNo(BuildContext context, {required String title, String? message}) async {
  final c = context.colors;
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: c.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.xl), side: BorderSide(color: c.border)),
      title: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.3)),
      content: message == null ? null : Text(message, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
      actions: [
        Btn(label: 'No', variant: BtnVariant.outline, onPressed: () => Navigator.pop(ctx, false)),
        Btn(label: 'Yes', onPressed: () => Navigator.pop(ctx, true)),
      ],
    ),
  );
  return ok ?? false;
}

/// Sold / Available pill with a dot (the Listings table's Status column).
class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.sold, this.onTap});
  final bool sold;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final dark = isDark(context);
    final (Color border, Color bg, Color fg) = sold
        ? (dark ? Tw.red900 : Tw.red200, dark ? Tw.red950.withValues(alpha: 0.4) : Tw.red50, dark ? Tw.red400 : Tw.red600)
        : (
            dark ? Tw.emerald900 : Tw.emerald200,
            dark ? Tw.emerald950.withValues(alpha: 0.4) : Tw.emerald50,
            dark ? Tw.emerald400 : Tw.emerald600,
          );
    return Tooltip(
      message: 'Tap to change status',
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 6,
                height: 6,
                decoration: BoxDecoration(shape: BoxShape.circle, color: sold ? Tw.red500 : Tw.emerald500),
              ),
              const SizedBox(width: 4),
              Text(sold ? 'Sold' : 'Available',
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg)),
            ],
          ),
        ),
      ),
    );
  }
}

/// "N units · X sold · Y available" line.
class SoldSummary extends StatelessWidget {
  const SoldSummary({super.key, required this.total, required this.sold, required this.noun});
  final int total, sold;
  final String Function(int) noun;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final base = TextStyle(fontSize: 14, color: c.mutedForeground);
    return Text.rich(TextSpan(style: base, children: [
      TextSpan(text: '$total ${noun(total)} · '),
      TextSpan(text: '$sold sold', style: const TextStyle(fontWeight: FontWeight.w500, color: Tw.red600)),
      const TextSpan(text: ' · '),
      TextSpan(
          text: '${total - sold} available',
          style: const TextStyle(fontWeight: FontWeight.w500, color: Tw.emerald600)),
    ]));
  }
}

/// Uppercase micro label over a compact input (the Listings / project forms).
class MiniField extends StatelessWidget {
  const MiniField({super.key, required this.label, required this.child});
  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label.toUpperCase(),
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                letterSpacing: 0.5,
                color: context.colors.mutedForeground,
              )),
          const SizedBox(height: 4),
          child,
        ],
      );
}

/// h-9 input used inside the Listings and project forms.
class CompactInput extends StatelessWidget {
  const CompactInput({
    super.key,
    required this.controller,
    this.hint,
    this.numeric = false,
    this.enabled = true,
    this.focusNode,
    this.onSubmitted,
    this.suggestions,
    this.mono = false,
    this.maxLength,
  });
  final TextEditingController controller;
  final String? hint;
  final bool numeric, enabled, mono;
  final FocusNode? focusNode;
  final VoidCallback? onSubmitted;
  final int? maxLength;

  /// The web's <datalist>: free text, with a menu of common values.
  final List<String>? suggestions;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SizedBox(
      height: 40,
      child: TextField(
        controller: controller,
        focusNode: focusNode,
        enabled: enabled,
        maxLength: maxLength,
        keyboardType: numeric ? const TextInputType.numberWithOptions(decimal: true, signed: true) : null,
        textInputAction: onSubmitted != null ? TextInputAction.done : TextInputAction.next,
        onSubmitted: onSubmitted == null ? null : (_) => onSubmitted!(),
        style: TextStyle(fontSize: 14, fontFamily: mono ? 'monospace' : null),
        decoration: InputDecoration(
          hintText: hint,
          counterText: '',
          isDense: true,
          contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          suffixIconConstraints: const BoxConstraints(minWidth: 32, minHeight: 32),
          suffixIcon: suggestions == null
              ? null
              : PopupMenuButton<String>(
                  enabled: enabled,
                  tooltip: 'Suggestions',
                  padding: EdgeInsets.zero,
                  icon: Icon(LucideIcons.chevronDown, size: 16, color: c.mutedForeground),
                  color: c.card,
                  onSelected: (v) => controller.text = v,
                  itemBuilder: (_) => [
                    for (final s in suggestions!) PopupMenuItem(value: s, height: 40, child: Text(s)),
                  ],
                ),
        ),
      ),
    );
  }
}

/// Lays children out two to a row (the web's grid-cols-2 forms).
class TwoColumn extends StatelessWidget {
  const TwoColumn({super.key, required this.children, this.gap = 12, this.runGap = 10});
  final List<Widget> children;
  final double gap, runGap;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (_, box) {
          final w = (box.maxWidth - gap) / 2;
          return Wrap(
            spacing: gap,
            runSpacing: runGap,
            children: [for (final ch in children) SizedBox(width: w, child: ch)],
          );
        },
      );
}

/// Red alert line under a form (FormError on the web).
class FormError extends StatelessWidget {
  const FormError(this.message, {super.key});
  final String message;

  @override
  Widget build(BuildContext context) {
    if (message.isEmpty) return const SizedBox.shrink();
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 1),
          child: Icon(LucideIcons.circleAlert, size: 14, color: Tw.red600),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(message, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Tw.red600)),
        ),
      ],
    );
  }
}

/// rounded-xl border-red-200 bg-red-50 text-red-600 error box.
class ErrorBox extends StatelessWidget {
  const ErrorBox(this.message, {super.key});
  final String message;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Tw.red50,
          borderRadius: BorderRadius.circular(Radii.lg),
          border: Border.all(color: Tw.red200),
        ),
        child: Text(message, style: const TextStyle(fontSize: 14, color: Tw.red600)),
      );
}

// ── Per-channel lead pages ──────────────────────────────────────────────────

/// Back to Leads Box, the channel icon and the "N leads found" line. The page
/// title ("WhatsApp Leads"…) is already in the shell's top bar.
class ChannelLeadsHeader extends StatelessWidget {
  const ChannelLeadsHeader({super.key, required this.channel, required this.subtitle});
  final Channel channel;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    Widget box({required Widget child, Color? bg, VoidCallback? onTap, String? tip}) {
      Widget w = Material(
        color: bg ?? c.card,
        borderRadius: BorderRadius.circular(Radii.md),
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.md),
          onTap: onTap,
          child: Container(
            width: 40,
            height: 40,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.md),
              border: Border.all(color: c.border),
            ),
            child: child,
          ),
        ),
      );
      if (tip != null) w = Tooltip(message: tip, child: w);
      return w;
    }

    return Row(
      children: [
        box(
          tip: 'Back to Leads Box',
          onTap: () => context.backTo('/leads'),
          child: Icon(LucideIcons.arrowLeft, size: 16, color: c.mutedForeground),
        ),
        const SizedBox(width: 12),
        box(bg: c.muted, child: ChannelIcon(channel, size: 20, color: c.mutedForeground)),
        const SizedBox(width: 12),
        Expanded(child: Text(subtitle, style: TextStyle(fontSize: 14, color: c.mutedForeground))),
      ],
    );
  }
}

/// The rounded-full #F8FAFC search pill the lead pages use.
class PillSearch extends StatelessWidget {
  const PillSearch({super.key, required this.hint, required this.onChanged});
  final String hint;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: Tw.slate50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: c.border),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.search, size: 16, color: c.mutedForeground),
          const SizedBox(width: 8),
          Expanded(
            child: TextField(
              onChanged: onChanged,
              style: const TextStyle(fontSize: 14, color: Tw.neutral900),
              cursorColor: Tw.neutral900,
              decoration: InputDecoration(
                hintText: hint,
                hintStyle: const TextStyle(fontSize: 14, color: Tw.neutral500),
                isDense: true,
                filled: false,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One lead: avatar, name and a handle line, optional footer row.
class LeadCard extends StatelessWidget {
  const LeadCard({super.key, required this.name, required this.handle, required this.icon, this.footer});
  final String name, handle;
  final IconData icon;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const UserAvatar(size: 48),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name.isEmpty ? '—' : name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        Icon(icon, size: 12, color: c.mutedForeground),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(handle.isEmpty ? '—' : handle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (footer != null) ...[const SizedBox(height: 12), footer!],
        ],
      ),
    );
  }
}
