import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/follow_up.dart';
import 'compact_select.dart';
import 'follow_up_picker.dart';

// NotesDialog from pages/Contacts.tsx / components/ContactFollowUp.tsx as a
// bottom sheet: a timeline of notes (Call / Message / Email) with add + edit,
// and — from a chat — the follow-up status on top.
//
// The sheet keeps its own copy of the notes and status so it redraws as soon
// as something is saved; every change is also handed to the caller, which owns
// the request (optimistic, as on the web).
Future<void> showNotesSheet(
  BuildContext context, {
  required String status,
  required List<NoteEntry> notes,
  required String userName,
  required void Function(List<NoteEntry> notes, String status) onPersist,
  bool showStatus = false,
  ValueChanged<String>? onStatusChange,
}) {
  final c = context.colors;
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: c.card,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.xl))),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.9),
        child: _NotesSheet(
          status: status,
          notes: notes,
          userName: userName,
          showStatus: showStatus,
          onStatusChange: onStatusChange,
          onPersist: onPersist,
        ),
      ),
    ),
  );
}

const _noteTypes = [
  ('call', 'Call', LucideIcons.phone),
  ('message', 'Message', LucideIcons.messageSquare),
  ('email', 'Email', LucideIcons.mail),
];

IconData _noteTypeIcon(String? t) =>
    t == 'call' ? LucideIcons.phone : (t == 'email' ? LucideIcons.mail : LucideIcons.messageSquare);

class _NotesSheet extends StatefulWidget {
  const _NotesSheet({
    required this.status,
    required this.notes,
    required this.userName,
    required this.showStatus,
    required this.onStatusChange,
    required this.onPersist,
  });
  final String status;
  final List<NoteEntry> notes;
  final String userName;
  final bool showStatus;
  final ValueChanged<String>? onStatusChange;
  final void Function(List<NoteEntry> notes, String status) onPersist;

  @override
  State<_NotesSheet> createState() => _NotesSheetState();
}

class _NotesSheetState extends State<_NotesSheet> {
  late String _status = widget.status;
  late List<NoteEntry> _notes = [...widget.notes];
  final _add = TextEditingController();
  final _edit = TextEditingController();
  String _noteType = 'call';
  DateTime? _followUpDate;
  TimeOfDay? _followUpTime;
  int? _editIndex;
  bool _showAll = false;

  @override
  void initState() {
    super.initState();
    _add.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _add.dispose();
    _edit.dispose();
    super.dispose();
  }

  // Newest first for display only — notes stay in write order underneath, so
  // each row carries its original index for editing.
  List<(NoteEntry, int)> get _ordered {
    int ts(NoteEntry n) => DateTime.tryParse(n.at)?.millisecondsSinceEpoch ?? 0;
    final list = [for (var i = 0; i < _notes.length; i++) (_notes[i], i)];
    list.sort((a, b) {
      final d = ts(b.$1) - ts(a.$1);
      return d != 0 ? d : b.$2 - a.$2; // undated notes fall back to write order
    });
    return list;
  }

  void _persist(List<NoteEntry> next) {
    setState(() => _notes = next);
    widget.onPersist(next, _status);
  }

  void _addNote() {
    final text = _add.text.trim();
    if (text.isEmpty) return;
    final at = _followUpDate == null
        ? null
        : toFollowUpISO(_followUpDate, hour: _followUpTime?.hour ?? 9, minute: _followUpTime?.minute ?? 0);
    _persist([
      ..._notes,
      NoteEntry(
        text: text,
        author: widget.userName,
        at: DateTime.now().toUtc().toIso8601String(),
        type: _noteType,
        followUpAt: at,
      ),
    ]);
    _add.clear();
    setState(() {
      _followUpDate = null;
      _followUpTime = null;
    });
  }

  void _saveEdit() {
    final i = _editIndex;
    if (i == null) return;
    final text = _edit.text.trim();
    if (text.isNotEmpty) {
      _persist([for (var j = 0; j < _notes.length; j++) j == i ? _notes[j].copyWith(text: text) : _notes[j]]);
    }
    setState(() => _editIndex = null);
    _edit.clear();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final ordered = _ordered;
    final shown = _showAll ? ordered : ordered.take(2).toList();

    return Column(
      mainAxisSize: MainAxisSize.min,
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
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 4),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  '${statusLabelMap[_status] ?? 'Notes'} · Activities',
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.3),
                ),
              ),
              Btn.icon(icon: LucideIcons.x, onPressed: () => Navigator.of(context).pop(), tooltip: 'Close'),
            ],
          ),
        ),
        Flexible(
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              if (widget.showStatus) ...[
                const _Caps('Follow-up status'),
                const SizedBox(height: 6),
                CompactSelect<String>(
                  value: _status,
                  items: followUpOptions,
                  height: 40,
                  fontSize: 14,
                  bold: true,
                  valueColor: statusTextColor(_status, dark) ?? c.mutedForeground,
                  onChanged: (s) {
                    setState(() => _status = s);
                    widget.onStatusChange?.call(s);
                  },
                ),
                const SizedBox(height: 16),
              ],
              if (_notes.isEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 20),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(Radii.xl),
                    border: Border.all(color: c.border),
                  ),
                  child: Text(
                    'No activity yet. Log your first note below.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 14, color: c.mutedForeground),
                  ),
                ),
              for (var k = 0; k < shown.length; k++)
                _TimelineItem(
                  note: shown[k].$1,
                  last: k == shown.length - 1,
                  editing: _editIndex == shown[k].$2,
                  editController: _edit,
                  onEdit: () => setState(() {
                    _editIndex = shown[k].$2;
                    _edit.text = shown[k].$1.text;
                  }),
                  onSave: _saveEdit,
                  onCancel: () => setState(() {
                    _editIndex = null;
                    _edit.clear();
                  }),
                ),
              if (_notes.length > 2)
                Center(
                  child: TextButton(
                    onPressed: () => setState(() => _showAll = !_showAll),
                    style: TextButton.styleFrom(
                      foregroundColor: dark ? Brand.emerald400 : Brand.emerald600,
                      textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                      minimumSize: const Size(0, 28),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                    ),
                    child: Text(_showAll ? 'Show less' : 'View all ${_notes.length} Activities'),
                  ),
                ),
              const SizedBox(height: 12),
              _addForm(c, dark),
            ],
          ),
        ),
      ],
    );
  }

  Widget _addForm(AppColors c, bool dark) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _Caps('Activity type'),
          const SizedBox(height: 6),
          Row(
            children: [
              for (final (v, l, icon) in _noteTypes) ...[
                if (v != 'call') const SizedBox(width: 8),
                Expanded(child: _typeButton(v, l, icon, c, dark)),
              ],
            ],
          ),
          const SizedBox(height: 12),
          const _Caps('Note'),
          const SizedBox(height: 6),
          TextField(
            controller: _add,
            minLines: 2,
            maxLines: 5,
            style: const TextStyle(fontSize: 14),
            decoration: const InputDecoration(hintText: 'Write what happened…'),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              const _Caps('Call back'),
              const SizedBox(width: 8),
              Flexible(
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: FollowUpPicker(
                    date: _followUpDate,
                    time: _followUpTime,
                    onDateChange: (d) => setState(() => _followUpDate = d),
                    onTimeChange: (t) => setState(() => _followUpTime = t),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Btn(
            label: 'Add note',
            variant: BtnVariant.emerald,
            size: BtnSize.sm,
            expand: true,
            onPressed: _add.text.trim().isEmpty ? null : _addNote,
          ),
        ],
      ),
    );
  }

  Widget _typeButton(String v, String l, IconData icon, AppColors c, bool dark) {
    final on = _noteType == v;
    final fg = on ? (dark ? Brand.emerald400 : const Color(0xFF047857)) : c.mutedForeground;
    return InkWell(
      onTap: () => setState(() => _noteType = v),
      borderRadius: BorderRadius.circular(Radii.md),
      child: Container(
        height: 32,
        decoration: BoxDecoration(
          color: on ? (dark ? const Color(0x66022C22) : const Color(0xFFECFDF5)) : null,
          borderRadius: BorderRadius.circular(Radii.md),
          border: Border.all(color: on ? const Color(0xFF10B981) : c.border),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 14, color: fg),
            const SizedBox(width: 4),
            Text(l, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: fg)),
          ],
        ),
      ),
    );
  }
}

/// text-[11px] font-semibold uppercase tracking-wide text-muted-foreground
class _Caps extends StatelessWidget {
  const _Caps(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.4,
          color: context.colors.mutedForeground,
        ),
      );
}

class _TimelineItem extends StatelessWidget {
  const _TimelineItem({
    required this.note,
    required this.last,
    required this.editing,
    required this.editController,
    required this.onEdit,
    required this.onSave,
    required this.onCancel,
  });
  final NoteEntry note;
  final bool last, editing;
  final TextEditingController editController;
  final VoidCallback onEdit, onSave, onCancel;

  // new Date(n.at).toLocaleString() in an en-IN browser.
  static String _localeString(String at) {
    final d = DateTime.tryParse(at)?.toLocal();
    return d == null ? at : DateFormat('d/M/yyyy, h:mm:ss a', 'en_IN').format(d);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final emerald = dark ? Brand.emerald400 : Brand.emerald600;

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 28,
            child: Column(
              children: [
                const SizedBox(height: 2),
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: c.background,
                    border: Border.all(color: dark ? const Color(0xFF064E3B) : const Color(0xFFA7F3D0)),
                    boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                  ),
                  child: Icon(_noteTypeIcon(note.type), size: 14, color: emerald),
                ),
                // The glowing connector between notes (.timeline-line).
                if (!last)
                  Expanded(
                    child: Container(
                      width: 2,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(1),
                        gradient: const LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Color(0x1410B981), Color(0xFF10B981), Color(0x1410B981)],
                        ),
                        boxShadow: const [BoxShadow(color: Color(0x8C10B981), blurRadius: 8)],
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 4 : 12),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: c.muted.withValues(alpha: 0.3),
                  borderRadius: BorderRadius.circular(Radii.md),
                  border: Border.all(color: c.border),
                ),
                child: editing ? _editor() : _body(c, dark),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _editor() => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            controller: editController,
            minLines: 2,
            maxLines: 5,
            autofocus: true,
            style: const TextStyle(fontSize: 14),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Btn(label: 'Save', size: BtnSize.sm, onPressed: onSave),
              const SizedBox(width: 8),
              Btn(label: 'Cancel', size: BtnSize.sm, variant: BtnVariant.ghost, onPressed: onCancel),
            ],
          ),
        ],
      );

  Widget _body(AppColors c, bool dark) {
    final f = note.followUpAt;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(note.text, style: const TextStyle(fontSize: 14, height: 1.4)),
        if (f != null && f.isNotEmpty) ...[
          const SizedBox(height: 4),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: dark ? const Color(0x66022C22) : const Color(0xFFECFDF5),
              borderRadius: BorderRadius.circular(4),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.clock, size: 10, color: dark ? Brand.emerald400 : const Color(0xFF047857)),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    'Call back ${formatFollowUp(f)}',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w500,
                      color: dark ? Brand.emerald400 : const Color(0xFF047857),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: Text(
                '${note.author.isEmpty ? '—' : note.author}${note.at.isNotEmpty ? ' · ${_localeString(note.at)}' : ''}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 10, color: c.mutedForeground),
              ),
            ),
            const SizedBox(width: 8),
            GestureDetector(
              onTap: onEdit,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Text('Edit', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.primary)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
