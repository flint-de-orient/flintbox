import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_theme.dart';

/// Search input with a leading magnifier, as the web's list filters.
class SearchField extends StatelessWidget {
  const SearchField({super.key, required this.onChanged, this.hint = 'Search…', this.controller});
  final ValueChanged<String> onChanged;
  final String hint;
  final TextEditingController? controller;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return TextField(
      controller: controller,
      onChanged: onChanged,
      style: const TextStyle(fontSize: 14),
      decoration: InputDecoration(
        hintText: hint,
        fillColor: c.card,
        prefixIcon: Icon(LucideIcons.search, size: 16, color: c.mutedForeground),
        prefixIconConstraints: const BoxConstraints(minWidth: 40, minHeight: 40),
      ),
    );
  }
}

/// Label above a field (shadcn `<Label>` + control).
class Field extends StatelessWidget {
  const Field({super.key, required this.label, required this.child, this.hint});
  final String label;
  final String? hint;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, height: 1)),
          const SizedBox(height: 8),
          child,
          if (hint != null) ...[
            const SizedBox(height: 6),
            Text(hint!, style: TextStyle(fontSize: 12, color: context.colors.mutedForeground)),
          ],
        ],
      );
}

/// Plain text input with the app's input styling.
class AppInput extends StatelessWidget {
  const AppInput({
    super.key,
    this.controller,
    this.hint,
    this.maxLines = 1,
    this.minLines,
    this.keyboardType,
    this.onChanged,
    this.validator,
    this.obscure = false,
    this.enabled = true,
    this.initialValue,
    this.suffix,
  });
  final TextEditingController? controller;
  final String? hint;
  final int? maxLines;
  final int? minLines;
  final TextInputType? keyboardType;
  final ValueChanged<String>? onChanged;
  final FormFieldValidator<String>? validator;
  final bool obscure;
  final bool enabled;
  final String? initialValue;
  final Widget? suffix;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: controller,
        initialValue: controller == null ? initialValue : null,
        maxLines: obscure ? 1 : maxLines,
        minLines: minLines,
        keyboardType: keyboardType,
        onChanged: onChanged,
        validator: validator,
        obscureText: obscure,
        enabled: enabled,
        style: const TextStyle(fontSize: 14),
        decoration: InputDecoration(hintText: hint, suffixIcon: suffix),
      );
}

/// shadcn `<Select>`: a bordered dropdown.
class AppSelect<T> extends StatelessWidget {
  const AppSelect({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
    this.hint,
    this.dense = false,
  });
  final T? value;
  final List<(T, String)> items;
  final ValueChanged<T?>? onChanged;
  final String? hint;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      height: dense ? 36 : 40,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.input),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: items.any((i) => i.$1 == value) ? value : null,
          isExpanded: true,
          isDense: true,
          hint: hint == null ? null : Text(hint!, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
          icon: Icon(LucideIcons.chevronDown, size: 16, color: c.mutedForeground),
          dropdownColor: c.card,
          borderRadius: BorderRadius.circular(Radii.md),
          style: TextStyle(fontSize: 14, color: c.foreground),
          items: [
            for (final (v, l) in items) DropdownMenuItem(value: v, child: Text(l, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: onChanged,
        ),
      ),
    );
  }
}

/// components/ToggleSwitch — emerald when on.
class AppSwitch extends StatelessWidget {
  const AppSwitch({super.key, required this.value, required this.onChanged});
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => Switch(
        value: value,
        onChanged: onChanged,
        activeColor: Colors.white,
        activeTrackColor: Brand.secondary,
        inactiveThumbColor: Colors.white,
        inactiveTrackColor: context.colors.input,
        trackOutlineColor: WidgetStateProperty.all(Colors.transparent),
      );
}
