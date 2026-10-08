import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';

// components/ContactFollowUp.tsx (+ its NotesDialog and components/FollowUpPicker):
// the notebook button in the chat header. It reads/writes the shared,
// tenant-scoped /contact-status store, so it stays in sync with Contacts.

const _followUpOptions = [
  ('not_contacted', 'Not contacted'),
  ('contacted', 'Contacted'),
  ('closed_won', 'Closed Won'),
  ('closed_lost', 'Closed Lost'),
];
final _statusLabel = {for (final (v, l) in _followUpOptions) v: l};

Color _statusColor(String s, AppColors c, bool dark) => switch (s) {
      'closed_won' => dark ? const Color(0xFF34D399) : const Color(0xFF059669),
      'closed_lost' => dark ? const Color(0xFFF87171) : const Color(0xFFDC2626),
      'contacted' => dark ? const Color(0xFF38BDF8) : const Color(0xFF0284C7),
      _ => c.mutedForeground,
    };

const _noteTypes = [
  ('call', 'Call', LucideIcons.phone),
  ('message', 'Message', LucideIcons.messageSquare),
  ('email', 'Email', LucideIcons.mail),
];

IconData _noteTypeIcon(String? t) =>
    t == 'call' ? LucideIcons.phone : (t == 'email' ? LucideIcons.mail : LucideIcons.messageSquare);

class NoteEntry {
  const NoteEntry({required this.text, required this.author, required this.at, this.type, this.followUpAt});
  final String text, author, at;
  final String? type, followUpAt;

  factory NoteEntry.fromJson(Map j) => NoteEntry(
        text: '${j['text'] ?? ''}',
        author: '${j['author'] ?? ''}',
        at: '${j['at'] ?? ''}',
        type: j['type'] as String?,
        followUpAt: j['followUpAt'] as String?,
      );

  NoteEntry copyWith({String? text}) =>
      NoteEntry(text: text ?? this.text, author: author, at: at, type: type, followUpAt: followUpAt);

  // JSON.stringify drops undefined fields; so do we.
  Map<String, dynamic> toJson() => {
        'text': text,
        'author': author,
        'at': at,
        if (type != null) 'type': type,
        if (followUpAt != null) 'followUpAt': followUpAt,
      };
}

/// Status + notes for one contact, loaded once and saved on every change.
class _FollowUpState extends ChangeNotifier {
  _FollowUpState(this.dio, this.channel, this.contactId);
  final Dio dio;
  final String channel, contactId;
  String contactName = '';
  String userName = 'Admin';

  String status = 'not_contacted';
  List<NoteEntry> notes = const [];

  // The chat can close while the load is in flight.
  bool _disposed = false;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }

  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  Future<void> load() async {
    if (contactId.isEmpty) return;
    try {
      final res = await dio.get('/contact-status');
      if (res.data is! List) return;
      final row = (res.data as List)
          .whereType<Map>()
          .where((s) => s['channel'] == channel && '${s['contactId']}' == contactId)
          .firstOrNull;
      if (row != null) {
        final raw = row['notes'];
        notes = raw is List
            ? [for (final n in raw.whereType<Map>()) NoteEntry.fromJson(n)]
            : ((row['note'] is String && (row['note'] as String).isNotEmpty)
                ? [NoteEntry(text: row['note'] as String, author: '', at: '')]
                : []);
        status = (row['status'] as String?)?.isNotEmpty == true ? row['status'] as String : 'not_contacted';
      } else {
        status = 'not_contacted';
        notes = const [];
      }
      notifyListeners();
    } catch (_) {}
  }

  Future<bool> _post(Map<String, dynamic> body) async {
    try {
      await dio.post('/contact-status', data: {
        'channel': channel,
        'contactId': contactId,
        'contactName': contactName,
        ...body,
        'contactedBy': userName,
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> saveStatus(String s) {
    status = s;
    notifyListeners();
    return _post({'status': s});
  }

  Future<bool> persistNotes(List<NoteEntry> ns) {
    notes = ns;
    notifyListeners();
    return _post({'status': status, 'notes': [for (final n in ns) n.toJson()]});
  }
}

/// Compact follow-up control: the notebook icon with a note count; tap opens
/// the "… · Activities" sheet.
class ContactFollowUp extends ConsumerStatefulWidget {
  const ContactFollowUp({super.key, required this.channel, required this.contactId, this.contactName = ''});
  final String channel, contactId;

  /// Stored alongside the status so call-back reminders can name the person.
  final String contactName;

  @override
  ConsumerState<ContactFollowUp> createState() => _ContactFollowUpState();
}

class _ContactFollowUpState extends ConsumerState<ContactFollowUp> {
  late final _FollowUpState _s = _FollowUpState(ref.read(apiProvider).dio, widget.channel, widget.contactId);

  @override
  void initState() {
    super.initState();
    _s.contactName = widget.contactName;
    _s.load();
  }

  @override
  void didUpdateWidget(covariant ContactFollowUp old) {
    super.didUpdateWidget(old);
    _s.contactName = widget.contactName;
  }

  @override
  void dispose() {
    _s.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final name = ref.watch(authProvider).session?.name ?? '';
    _s.userName = name.isEmpty ? 'Admin' : name;
    return ListenableBuilder(
      listenable: _s,
      builder: (context, _) => Tooltip(
        message: 'Notes & status',
        child: InkResponse(
          radius: 22,
          onTap: () => _openNotes(context, _s),
          child: SizedBox(
            width: 40,
            height: 40,
            child: Stack(
              alignment: Alignment.center,
              clipBehavior: Clip.none,
              children: [
                Icon(LucideIcons.notebook, size: 21, color: c.mutedForeground),
                if (_s.notes.isNotEmpty)
                  Positioned(
                    right: 6,
                    top: 6,
                    child: Container(
                      constraints: const BoxConstraints(minWidth: 14),
                      height: 14,
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: Brand.secondary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: c.background),
                      ),
                      child: Text('${_s.notes.length}',
                          style: const TextStyle(
                              fontSize: 8, height: 1, fontWeight: FontWeight.w600, color: Colors.white)),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// showAppSheet's look, with a title that follows the status as it changes
// (the web's DialogTitle re-renders on every status pick).
Future<void> _openNotes(BuildContext context, _FollowUpState s) {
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
        child: Column(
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
              padding: const EdgeInsets.fromLTRB(20, 12, 8, 4),
              child: Row(
                children: [
                  Expanded(
                    child: ListenableBuilder(
                      listenable: s,
                      builder: (_, __) => Text(
                        '${_statusLabel[s.status] ?? 'Notes'} · Activities',
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.3),
                      ),
                    ),
                  ),
                  Btn.icon(icon: LucideIcons.x, onPressed: () => Navigator.of(ctx).pop(), tooltip: 'Close'),
                ],
              ),
            ),
            Flexible(child: _NotesBody(s: s)),
          ],
        ),
      ),
    ),
  );
}

class _NotesBody extends StatefulWidget {
  const _NotesBody({required this.s});
  final _FollowUpState s;

  @override
  State<_NotesBody> createState() => _NotesBodyState();
}

class _NotesBodyState extends State<_NotesBody> {
  final _add = TextEditingController();
  final _edit = TextEditingController();
  String _noteType = 'call';
  DateTime? _date;
  TimeOfDay? _time;
  int? _editIndex;
  bool _showAll = false;

  _FollowUpState get s => widget.s;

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

  Future<void> _persist(List<NoteEntry> ns) async {
    final ok = await s.persistNotes(ns);
    if (!ok && mounted) showToast(context, "Couldn't save note", error: true);
  }

  void _addNote() {
    final text = _add.text.trim();
    if (text.isEmpty) return;
    _persist([
      ...s.notes,
      NoteEntry(
        text: text,
        author: s.userName,
        at: DateTime.now().toUtc().toIso8601String(),
        type: _noteType,
        followUpAt: toFollowUpISO(_date, hour: _time?.hour ?? 9, minute: _time?.minute ?? 0),
      ),
    ]);
    _add.clear();
    setState(() {
      _date = null;
      _time = null;
    });
  }

  void _saveEdit() {
    final i = _editIndex;
    if (i == null) return;
    final text = _edit.text.trim();
    if (text.isNotEmpty) {
      _persist([for (var k = 0; k < s.notes.length; k++) k == i ? s.notes[k].copyWith(text: text) : s.notes[k]]);
    }
    setState(() => _editIndex = null);
    _edit.clear();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;

    return ListenableBuilder(
      listenable: s,
      builder: (context, _) {
        // Newest first for display only — notes stay in write order underneath,
        // so each row carries its original index for editing.
        final ordered = [for (var i = 0; i < s.notes.length; i++) (s.notes[i], i)]..sort((a, b) {
            int t(NoteEntry n) => DateTime.tryParse(n.at)?.millisecondsSinceEpoch ?? 0;
            final d = t(b.$1) - t(a.$1);
            return d != 0 ? d : b.$2 - a.$2; // undated notes fall back to write order
          });
        final shown = _showAll ? ordered : ordered.take(2).toList();

        return SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const _Caption('Follow-up status'),
              _StatusSelect(
                value: s.status,
                onChanged: (v) async {
                  final ok = await s.saveStatus(v);
                  if (!ok && context.mounted) showToast(context, "Couldn't update status", error: true);
                },
              ),
              const SizedBox(height: 16),
              if (s.notes.isEmpty)
                _Dashed(
                  child: Text('No activity yet. Log your first note below.',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                ),
              for (var k = 0; k < shown.length; k++)
                _TimelineItem(
                  last: k == shown.length - 1,
                  icon: _noteTypeIcon(shown[k].$1.type),
                  child: _editIndex == shown[k].$2
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            AppInput(controller: _edit, maxLines: 3, minLines: 2),
                            const SizedBox(height: 8),
                            Row(children: [
                              Btn(label: 'Save', size: BtnSize.sm, onPressed: _saveEdit),
                              const SizedBox(width: 8),
                              Btn(
                                label: 'Cancel',
                                size: BtnSize.sm,
                                variant: BtnVariant.ghost,
                                onPressed: () => setState(() {
                                  _editIndex = null;
                                  _edit.clear();
                                }),
                              ),
                            ]),
                          ],
                        )
                      : _NoteView(
                          note: shown[k].$1,
                          dark: dark,
                          onEdit: () => setState(() {
                            _editIndex = shown[k].$2;
                            _edit.text = shown[k].$1.text;
                          }),
                        ),
                ),
              if (s.notes.length > 2)
                Center(
                  child: TextButton(
                    onPressed: () => setState(() => _showAll = !_showAll),
                    child: Text(
                      _showAll ? 'Show less' : 'View all ${s.notes.length} Activities',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: dark ? Brand.emerald400 : Brand.emerald600,
                      ),
                    ),
                  ),
                ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: c.card,
                  borderRadius: BorderRadius.circular(Radii.md),
                  border: Border.all(color: c.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const _Caption('Activity type'),
                    Row(
                      children: [
                        for (final (v, l, icon) in _noteTypes) ...[
                          if (v != 'call') const SizedBox(width: 8),
                          Expanded(
                            child: _TypeButton(
                              label: l,
                              icon: icon,
                              selected: _noteType == v,
                              onTap: () => setState(() => _noteType = v),
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 12),
                    const _Caption('Note'),
                    AppInput(controller: _add, hint: 'Write what happened…', maxLines: 3, minLines: 2),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        const _Caption('Call back', bottom: 0),
                        _FollowUpPicker(
                          date: _date,
                          time: _time,
                          onDate: (d) => setState(() => _date = d),
                          onTime: (t) => setState(() => _time = t),
                          onClear: () => setState(() {
                            _date = null;
                            _time = null;
                          }),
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
              ),
            ],
          ),
        );
      },
    );
  }
}

class _Caption extends StatelessWidget {
  const _Caption(this.text, {this.bottom = 6});
  final String text;
  final double bottom;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(bottom: bottom),
        child: Text(
          text.toUpperCase(),
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.4,
            color: context.colors.mutedForeground,
          ),
        ),
      );
}

class _StatusSelect extends StatelessWidget {
  const _StatusSelect({required this.value, required this.onChanged});
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: _statusLabel.containsKey(value) ? value : 'not_contacted',
          isExpanded: true,
          dropdownColor: c.card,
          borderRadius: BorderRadius.circular(Radii.md),
          icon: Icon(LucideIcons.chevronDown, size: 16, color: c.mutedForeground),
          // The closed select shows the value in its status colour.
          selectedItemBuilder: (_) => [
            for (final (v, l) in _followUpOptions)
              Align(
                alignment: Alignment.centerLeft,
                child: Text(l,
                    style:
                        TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: _statusColor(v, c, dark))),
              ),
          ],
          items: [
            for (final (v, l) in _followUpOptions)
              DropdownMenuItem(value: v, child: Text(l, style: TextStyle(fontSize: 14, color: c.foreground))),
          ],
          onChanged: (v) {
            if (v != null) onChanged(v);
          },
        ),
      ),
    );
  }
}

class _Dashed extends StatelessWidget {
  const _Dashed({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 20),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(Radii.xl),
          border: Border.all(color: context.colors.border),
        ),
        child: child,
      );
}

/// One activity on the timeline: the type icon in a ring, and the emerald line
/// down to the next entry.
class _TimelineItem extends StatelessWidget {
  const _TimelineItem({required this.icon, required this.child, required this.last});
  final IconData icon;
  final Widget child;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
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
                    color: c.background,
                    shape: BoxShape.circle,
                    border: Border.all(color: dark ? const Color(0xFF064E3B) : const Color(0xFFA7F3D0)),
                    boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                  ),
                  child: Icon(icon, size: 14, color: dark ? Brand.emerald400 : Brand.emerald600),
                ),
                if (!last)
                  Expanded(
                    child: Container(
                      width: 2,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(1),
                        gradient: const LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Color(0x1410B981), Brand.secondary, Color(0x1410B981)],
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
                child: child,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _NoteView extends StatelessWidget {
  const _NoteView({required this.note, required this.dark, required this.onEdit});
  final NoteEntry note;
  final bool dark;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final at = DateTime.tryParse(note.at)?.toLocal();
    final meta = '${note.author.isEmpty ? '—' : note.author}'
        '${at != null ? ' · ${DateFormat('d/M/yyyy, h:mm:ss a', 'en_IN').format(at)}' : ''}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(note.text, style: const TextStyle(fontSize: 14)),
        if (note.followUpAt != null && note.followUpAt!.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(top: 4),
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
                Text('Call back ${formatFollowUp(note.followUpAt)}',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w500,
                      color: dark ? Brand.emerald400 : const Color(0xFF047857),
                    )),
              ],
            ),
          ),
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: Text(meta,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 10, color: c.mutedForeground)),
            ),
            GestureDetector(
              onTap: onEdit,
              child: Padding(
                padding: const EdgeInsets.only(left: 8, top: 2, bottom: 2),
                child: Text('Edit', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.primary)),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _TypeButton extends StatelessWidget {
  const _TypeButton({required this.label, required this.icon, required this.selected, required this.onTap});
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final fg = selected ? (dark ? Brand.emerald400 : const Color(0xFF047857)) : c.mutedForeground;
    return Material(
      color: selected ? (dark ? const Color(0x66022C22) : const Color(0xFFECFDF5)) : Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.md),
        side: BorderSide(color: selected ? const Color(0xFF10B981) : c.border),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.md),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 14, color: fg),
              const SizedBox(width: 4),
              Flexible(
                child: Text(label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: fg)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// FollowUpPicker: a calendar chip, a clock chip once a day is set, and clear.
class _FollowUpPicker extends StatelessWidget {
  const _FollowUpPicker({
    required this.date,
    required this.time,
    required this.onDate,
    required this.onTime,
    required this.onClear,
  });
  final DateTime? date;
  final TimeOfDay? time;
  final ValueChanged<DateTime> onDate;
  final ValueChanged<TimeOfDay> onTime;
  final VoidCallback onClear;

  String _prettyTime(TimeOfDay t) =>
      '${t.hour % 12 == 0 ? 12 : t.hour % 12}:${t.minute.toString().padLeft(2, '0')} ${t.hour >= 12 ? 'PM' : 'AM'}';

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _PickerChip(
          icon: LucideIcons.calendar,
          label: date == null ? null : DateFormat('dd MMM yyyy', 'en_IN').format(date!),
          tooltip: 'Call back date',
          onTap: () async {
            final now = DateTime.now();
            final d = await showDatePicker(
              context: context,
              initialDate: date ?? now,
              firstDate: DateTime(now.year - 1),
              lastDate: DateTime(now.year + 5),
            );
            if (d != null) onDate(d);
          },
        ),
        // The time is meaningless on its own, so it only appears once a day is set.
        if (date != null) ...[
          const SizedBox(width: 6),
          _PickerChip(
            icon: LucideIcons.clock,
            label: time == null ? null : _prettyTime(time!),
            tooltip: 'Call back time',
            onTap: () async {
              final t = await showTimePicker(context: context, initialTime: time ?? const TimeOfDay(hour: 9, minute: 0));
              if (t != null) onTime(t);
            },
          ),
          const SizedBox(width: 6),
          Tooltip(
            message: 'Clear',
            child: InkWell(
              borderRadius: BorderRadius.circular(Radii.md),
              onTap: onClear,
              child: SizedBox(width: 32, height: 32, child: Icon(LucideIcons.x, size: 14, color: c.mutedForeground)),
            ),
          ),
        ],
      ],
    );
  }
}

class _PickerChip extends StatelessWidget {
  const _PickerChip({required this.icon, required this.label, required this.tooltip, required this.onTap});
  final IconData icon;
  final String? label;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final has = label != null;
    return Tooltip(
      message: tooltip,
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.md),
        onTap: onTap,
        child: Container(
          height: 32,
          width: has ? null : 32,
          padding: has ? const EdgeInsets.symmetric(horizontal: 10) : null,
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
                  size: 14, color: has ? (dark ? Brand.emerald400 : Brand.emerald600) : c.mutedForeground),
              if (has) ...[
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
