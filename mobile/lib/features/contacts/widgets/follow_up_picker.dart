import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

// components/FollowUpPicker.tsx — a compact "call back on" control: a calendar
// chip, and a clock chip once a day is set. The chip shows only an icon until a
// value is picked, then the value itself. Tapping opens the platform pickers,
// tinted emerald like the web's focus colour.
class FollowUpPicker extends StatelessWidget {
  const FollowUpPicker({
    super.key,
    required this.date,
    required this.time,
    required this.onDateChange,
    required this.onTimeChange,
  });

  final DateTime? date;
  final TimeOfDay? time;
  final ValueChanged<DateTime?> onDateChange;
  final ValueChanged<TimeOfDay?> onTimeChange;

  static Widget _themed(BuildContext context, Widget? child) {
    final base = Theme.of(context);
    return Theme(
      data: base.copyWith(
        colorScheme: base.colorScheme.copyWith(primary: Brand.secondary, onPrimary: Colors.white),
        textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: Brand.secondary)),
      ),
      child: child!,
    );
  }

  Future<void> _pickDate(BuildContext context) async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: date ?? now,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year + 5),
      helpText: 'Call back date',
      builder: _themed,
    );
    if (picked != null) onDateChange(picked);
  }

  Future<void> _pickTime(BuildContext context) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: time ?? const TimeOfDay(hour: 9, minute: 0),
      helpText: 'Call back time',
      builder: _themed,
    );
    if (picked != null) onTimeChange(picked);
  }

  // prettyTime: "9:30 AM"
  static String _prettyTime(TimeOfDay t) =>
      '${t.hour % 12 == 0 ? 12 : t.hour % 12}:${t.minute.toString().padLeft(2, '0')} ${t.hour >= 12 ? 'PM' : 'AM'}';

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _Chip(
          icon: LucideIcons.calendar,
          label: date == null ? null : DateFormat('dd MMM yyyy', 'en_IN').format(date!),
          tooltip: 'Call back date',
          onTap: () => _pickDate(context),
        ),
        // The time is meaningless on its own, so it only appears once a day is set.
        if (date != null) ...[
          const SizedBox(width: 6),
          _Chip(
            icon: LucideIcons.clock,
            label: time == null ? null : _prettyTime(time!),
            tooltip: 'Call back time',
            onTap: () => _pickTime(context),
          ),
          const SizedBox(width: 6),
          SizedBox(
            width: 32,
            height: 32,
            child: IconButton(
              padding: EdgeInsets.zero,
              tooltip: 'Clear',
              iconSize: 14,
              color: context.colors.mutedForeground,
              onPressed: () {
                onDateChange(null);
                onTimeChange(null);
              },
              icon: const Icon(LucideIcons.x),
            ),
          ),
        ],
      ],
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.icon, required this.label, required this.tooltip, required this.onTap});
  final IconData icon;
  final String? label;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final on = label != null;
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.md),
        child: Container(
          height: 32,
          width: on ? null : 32,
          padding: on ? const EdgeInsets.symmetric(horizontal: 10) : null,
          decoration: BoxDecoration(
            color: c.background,
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: c.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon,
                  size: 14,
                  color: on ? (dark ? Brand.emerald400 : Brand.emerald600) : c.mutedForeground),
              if (on) ...[
                const SizedBox(width: 6),
                Text(label!, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
