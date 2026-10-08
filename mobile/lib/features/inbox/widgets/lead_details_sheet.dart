import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';

// FacebookInbox.tsx "Lead details" side panel, as a bottom sheet. On the web
// these values live in component state only — nothing is sent to the backend —
// so here they live on the open thread screen and reset when it closes.
class LeadDetailsData {
  String assignedTo = 'Unassigned';
  final tags = <String>[];
  final notes = <({String text, String ts})>[];
}

// The panel's hard-coded assignee options.
const _assignees = ['Unassigned', 'Alex Chen', 'Sara Kim', 'John Doe'];

class LeadDetailsSheet extends StatefulWidget {
  const LeadDetailsSheet({super.key, required this.data, required this.name, required this.senderId});
  final LeadDetailsData data;
  final String name, senderId;

  @override
  State<LeadDetailsSheet> createState() => _LeadDetailsSheetState();
}

class _LeadDetailsSheetState extends State<LeadDetailsSheet> {
  final _tag = TextEditingController();
  final _note = TextEditingController();

  LeadDetailsData get d => widget.data;

  @override
  void dispose() {
    _tag.dispose();
    _note.dispose();
    super.dispose();
  }

  void _addTag() {
    final t = _tag.text.trim();
    if (t.isNotEmpty && !d.tags.contains(t)) {
      setState(() => d.tags.add(t));
      _tag.clear();
    }
  }

  void _addNote() {
    final n = _note.text.trim();
    if (n.isNotEmpty) {
      setState(() => d.notes.add((text: n, ts: DateTime.now().toUtc().toIso8601String())));
      _note.clear();
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final display = widget.name.isNotEmpty ? widget.name : widget.senderId;
    final handle = widget.name.isNotEmpty
        ? '@${widget.name.toLowerCase().replaceAll(RegExp(r'\s+'), '.')}'
        : '@${widget.senderId}';
    final muted = TextStyle(fontSize: 12, color: c.mutedForeground);

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Profile
          Container(
            padding: const EdgeInsets.only(top: 8, bottom: 16),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
            child: Column(
              children: [
                const UserAvatar(size: 56),
                const SizedBox(height: 12),
                Text(display, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                Text(handle, style: muted),
                const SizedBox(height: 8),
                AppBadge(
                  'new',
                  dense: true,
                  bg: dark ? const Color(0x4D1E3A8A) : const Color(0xFFEFF6FF),
                  fg: dark ? const Color(0xFF93C5FD) : const Color(0xFF2563EB),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Assigned to
          _Label(icon: LucideIcons.userPlus, text: 'Assigned to'),
          AppSelect<String>(
            value: d.assignedTo,
            items: [for (final a in _assignees) (a, a)],
            onChanged: (v) => setState(() => d.assignedTo = v ?? 'Unassigned'),
          ),
          const SizedBox(height: 20),

          // Tags
          _Label(icon: LucideIcons.tag, text: 'Tags'),
          if (d.tags.isEmpty)
            Text('No tags yet.', style: muted)
          else
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final t in d.tags)
                  Container(
                    padding: const EdgeInsets.only(left: 10, right: 6, top: 2, bottom: 2),
                    decoration: BoxDecoration(
                      color: dark ? const Color(0x4D581C87) : const Color(0xFFFAF5FF),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(t,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: dark ? const Color(0xFFD8B4FE) : const Color(0xFF7E22CE),
                            )),
                        const SizedBox(width: 4),
                        GestureDetector(
                          onTap: () => setState(() => d.tags.remove(t)),
                          child: Icon(LucideIcons.x,
                              size: 12, color: dark ? const Color(0xFFA855F7) : const Color(0xFFC084FC)),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: _MutedInput(controller: _tag, hint: 'Add tag…', onSubmitted: _addTag),
              ),
              const SizedBox(width: 8),
              // rounded-lg bg-muted px-3 py-1.5 text-xs font-medium
              Material(
                color: c.muted,
                borderRadius: BorderRadius.circular(Radii.md),
                child: InkWell(
                  borderRadius: BorderRadius.circular(Radii.md),
                  onTap: _addTag,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    child: Text('Add', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.foreground)),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),

          // Notes
          const _Label(text: 'Notes'),
          if (d.notes.isEmpty) Text('No notes yet.', style: muted),
          for (final n in d.notes)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(Radii.lg)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(n.text, style: TextStyle(fontSize: 14, color: c.foreground)),
                  const SizedBox(height: 4),
                  Text(formatTime(n.ts), style: TextStyle(fontSize: 10, color: c.mutedForeground)),
                ],
              ),
            ),
          const SizedBox(height: 8),
          _MutedInput(controller: _note, hint: 'Write a note…', minLines: 2),
          const SizedBox(height: 6),
          ValueListenableBuilder(
            valueListenable: _note,
            builder: (_, v, __) => Btn(
              label: 'Add note',
              size: BtnSize.sm,
              expand: true,
              onPressed: v.text.trim().isEmpty ? null : _addNote,
            ),
          ),
        ],
      ),
    );
  }
}

/// Uppercase tracking-wider section label with an optional icon.
class _Label extends StatelessWidget {
  const _Label({this.icon, required this.text});
  final IconData? icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        children: [
          if (icon != null) ...[Icon(icon, size: 14, color: c.mutedForeground), const SizedBox(width: 6)],
          Text(text.toUpperCase(),
              style: TextStyle(
                  fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.6, color: c.mutedForeground)),
        ],
      ),
    );
  }
}

/// `rounded-lg border bg-muted` input used inside the panel.
class _MutedInput extends StatelessWidget {
  const _MutedInput({required this.controller, required this.hint, this.minLines = 1, this.onSubmitted});
  final TextEditingController controller;
  final String hint;
  final int minLines;
  final VoidCallback? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(Radii.md),
      borderSide: BorderSide(color: c.border),
    );
    return TextField(
      controller: controller,
      minLines: minLines,
      maxLines: minLines == 1 ? 1 : 4,
      onSubmitted: onSubmitted == null ? null : (_) => onSubmitted!(),
      style: const TextStyle(fontSize: 12),
      decoration: InputDecoration(
        isDense: true,
        filled: true,
        fillColor: c.muted,
        hintText: hint,
        hintStyle: TextStyle(fontSize: 12, color: c.mutedForeground),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        border: border,
        enabledBorder: border,
        focusedBorder: border.copyWith(borderSide: const BorderSide(color: Color(0xFFD8B4FE))), // focus:border-purple-300
      ),
    );
  }
}
