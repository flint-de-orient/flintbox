import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

// Small pieces the two platform pages share.

/// Tailwind colours the platform pages hard-code (amber notices, red actions).
class Tw {
  static const amber50 = Color(0xFFFFFBEB);
  static const amber100 = Color(0xFFFEF3C7);
  static const amber200 = Color(0xFFFDE68A);
  static const amber300 = Color(0xFFFCD34D);
  static const amber400 = Color(0xFFFBBF24);
  static const amber600 = Color(0xFFD97706);
  static const amber800 = Color(0xFF92400E);
  static const amber900 = Color(0xFF78350F);
  static const amber950 = Color(0xFF451A03);
  static const red50 = Color(0xFFFEF2F2);
  static const red200 = Color(0xFFFECACA);
  static const red500 = Color(0xFFEF4444);
  static const red600 = Color(0xFFDC2626);
  static const red900 = Color(0xFF7F1D1D);
  static const emerald50 = Color(0xFFECFDF5);
  static const emerald700 = Color(0xFF047857);
  static const emerald950 = Color(0xFF022C22);
  static const blue50 = Color(0xFFEFF6FF);
  static const neutral900 = Color(0xFF171717);
  static const neutral500 = Color(0xFF737373);
}

bool isDark(BuildContext context) => Theme.of(context).brightness == Brightness.dark;

/// text-[10px] font-semibold uppercase tracking-wide text-muted-foreground
class UpperLabel extends StatelessWidget {
  const UpperLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.25,
          color: context.colors.mutedForeground,
        ),
      );
}

/// The red AlertCircle line under a form (text-xs font-medium text-red-500).
class FormErrorLine extends StatelessWidget {
  const FormErrorLine(this.message, {super.key});
  final String message;

  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: Icon(LucideIcons.circleAlert, size: 14, color: Tw.red500),
          ),
          const SizedBox(width: 6),
          Expanded(
            child: Text(message, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Tw.red500)),
          ),
        ],
      );
}

/// Label above a field in the platform dialogs (text-xs font-semibold text-muted-foreground).
class SmallField extends StatelessWidget {
  const SmallField({super.key, required this.label, required this.child, this.hint});
  final String label;
  final Widget child;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.mutedForeground)),
        const SizedBox(height: 4),
        child,
        if (hint != null) ...[
          const SizedBox(height: 4),
          Text(hint!, style: TextStyle(fontSize: 11, color: c.mutedForeground)),
        ],
      ],
    );
  }
}

/// A bordered text box: the dialogs' `fieldCls` input.
class PlainInput extends StatelessWidget {
  const PlainInput({
    super.key,
    required this.controller,
    this.hint,
    this.onChanged,
    this.mono = false,
    this.fontSize = 14,
    this.maxLines = 1,
    this.minLines,
    this.maxLength,
    this.keyboardType,
    this.autofocus = false,
  });
  final TextEditingController controller;
  final String? hint;
  final ValueChanged<String>? onChanged;
  final bool mono;
  final double fontSize;
  final int maxLines;
  final int? minLines;
  final int? maxLength;
  final TextInputType? keyboardType;
  final bool autofocus;

  @override
  Widget build(BuildContext context) => TextField(
        controller: controller,
        onChanged: onChanged,
        maxLines: maxLines,
        minLines: minLines,
        autofocus: autofocus,
        keyboardType: keyboardType,
        autocorrect: false,
        inputFormatters: maxLength == null ? null : [LengthLimitingTextInputFormatter(maxLength)],
        style: TextStyle(fontSize: fontSize, fontFamily: mono ? 'monospace' : null),
        decoration: InputDecoration(hintText: hint),
      );
}

/// Full-route screens sit over the shell, so they bring their own header:
/// card surface, border-bottom, back arrow, title.
class DetailScaffold extends StatelessWidget {
  const DetailScaffold({super.key, required this.title, required this.body, this.mono = false});
  final String title;
  final Widget body;
  final bool mono;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      backgroundColor: c.background,
      body: Column(
        children: [
          Container(
            decoration: BoxDecoration(color: c.card, border: Border(bottom: BorderSide(color: c.border))),
            child: SafeArea(
              bottom: false,
              child: SizedBox(
                height: 56,
                child: Row(
                  children: [
                    const SizedBox(width: 8),
                    IconButton(
                      tooltip: 'Back',
                      icon: Icon(LucideIcons.arrowLeft, size: 20, color: c.foreground),
                      onPressed: () => Navigator.of(context).maybePop(),
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        title,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context)
                            .textTheme
                            .titleLarge
                            ?.copyWith(fontFamily: mono ? 'monospace' : null, fontSize: mono ? 16 : null),
                      ),
                    ),
                    const SizedBox(width: 16),
                  ],
                ),
              ),
            ),
          ),
          Expanded(child: body),
        ],
      ),
    );
  }
}

/// navigator.clipboard.writeText + the web's copy toasts.
Future<void> copyText(BuildContext context, String text, String what) async {
  try {
    await Clipboard.setData(ClipboardData(text: text));
    if (context.mounted) showToast(context, '$what copied');
  } catch (_) {
    if (context.mounted) showToast(context, 'Could not copy', error: true);
  }
}

/// Sheet footer: Cancel + the action, as a DialogFooter stacked for a phone.
class SheetActions extends StatelessWidget {
  const SheetActions({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(child: children[i]),
          ],
        ],
      );
}

/// A button in colours the kit has no variant for (red-600 confirm, red outline,
/// amber outline, the emerald gradient "Add client"). Same shape as the web's
/// h-8 rounded-lg text-[13px] buttons.
class TintButton extends StatelessWidget {
  const TintButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.bg,
    this.gradient,
    required this.fg,
    this.border,
    this.loading = false,
    this.height = 36,
    this.fontSize = 13,
    this.bold = false,
    this.expand = false,
    this.radius = Radii.lg,
  });
  final String label;
  final VoidCallback? onPressed;
  final double radius;
  final IconData? icon;
  final Color? bg;
  final Gradient? gradient;
  final Color fg;
  final Color? border;
  final bool loading;
  final double height, fontSize;
  final bool bold;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    return Opacity(
      opacity: enabled || loading ? 1 : 0.6,
      child: Material(
        color: Colors.transparent,
        child: Ink(
          decoration: BoxDecoration(
            color: gradient == null ? (bg ?? Colors.transparent) : null,
            gradient: gradient,
            borderRadius: BorderRadius.circular(radius),
            border: border == null ? null : Border.all(color: border!),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(radius),
            onTap: enabled ? onPressed : null,
            child: SizedBox(
              height: height,
              width: expand ? double.infinity : null,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (loading)
                      SizedBox(width: 15, height: 15, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
                    else if (icon != null)
                      Icon(icon, size: 15, color: fg),
                    if (loading || icon != null) const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        label,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: fontSize,
                          fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
                          color: fg,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
