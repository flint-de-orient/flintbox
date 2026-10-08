import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/router/drill_down.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/lead_score.dart';
import '../../../core/providers.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/follow_up.dart';
import '../data/spreadsheet.dart';
import '../widgets/compact_select.dart';
import '../widgets/notes_sheet.dart';

// pages/Contacts.tsx — every lead across the channels with its follow-up
// status, notes, lead score and (Admin) assignment. Employees see the same page
// as "My Leads", filtered to the contacts assigned to them. The desktop table
// becomes one card per contact carrying the same columns.

enum _DateFilter { newest, oldest, today, yesterday, week }

const _dateFilterOptions = [
  (_DateFilter.newest, 'Newest contacts'),
  (_DateFilter.oldest, 'Oldest contacts'),
  (_DateFilter.today, 'Today'),
  (_DateFilter.yesterday, 'Yesterday'),
  (_DateFilter.week, 'Last 1 week'),
];

// The four bands from the scheme, kept distinct rather than folded into the
// three-label CRM view — Priority Hot is a human-sales queue, so it needs to be
// filterable on its own. Matched against `temperature`, so "Hot leads" means
// 55-74 exactly and does not include the Priority Hot band above it.
const _leadFilterOptions = [
  ('all', 'All leads'),
  ('PRIORITY_HOT', 'Priority hot'),
  ('HOT', 'Hot leads'),
  ('WARM', 'Warm leads'),
  ('COLD', 'Cold leads'),
];

const _channels = [
  ('all', 'All'),
  ('whatsapp', 'WhatsApp'),
  ('facebook', 'Facebook'),
  ('instagram', 'Instagram'),
  ('email', 'Email'),
];

const _exportHeaders = [
  'Name', 'Handle', 'Channel', 'Status', 'Lead', 'Score',
  'Intent level', 'Next best action', 'Assigned', 'Last activity',
];

class _Contact {
  _Contact(this.channel, String id, String name, this.handle, this.lastMessageAt)
      : id = '$channel-$id',
        name = name.isEmpty ? handle : name;
  final String id, name, handle, channel, lastMessageAt;
  final String status = 'open';

  Channel get channelEnum => Channel.values.byName(channel);
  int get ts => DateTime.tryParse(lastMessageAt)?.millisecondsSinceEpoch ?? 0;
}

class _Employee {
  _Employee(this.id, this.name);
  final String id, name;
}

class ContactsScreen extends ConsumerStatefulWidget {
  const ContactsScreen({super.key});

  @override
  ConsumerState<ContactsScreen> createState() => _ContactsScreenState();
}

class _ContactsScreenState extends ConsumerState<ContactsScreen> {
  String _query = '';
  String _active = 'all';
  _DateFilter _dateFilter = _DateFilter.newest;
  String _leadFilter = 'all';
  bool _exporting = false;
  bool _loading = true;

  List<_Contact> _contacts = [];
  Map<String, FollowUp> _followUp = {};
  List<_Employee> _employees = [];
  Map<String, String> _assignments = {}; // contactId -> employeeId
  Map<String, String> _assignedNames = {}; // contactId -> employeeName

  Dio get _dio => ref.read(apiProvider).dio;

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  Future<void> _loadAll() async {
    final isAdmin = ref.read(authProvider).session?.isAdmin ?? false;
    await Future.wait([
      if (isAdmin) _loadEmployees(),
      _loadAssignments(),
      _loadContacts(),
      _loadFollowUps(),
    ]);
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _refresh() async {
    ref.invalidate(leadScoresProvider);
    await _loadAll();
  }

  Future<void> _loadEmployees() async {
    try {
      final res = await _dio.get('/profile/employees');
      if (res.data is List && mounted) {
        setState(() => _employees = [
              for (final e in res.data as List) _Employee('${e['_id']}', '${e['name'] ?? ''}'),
            ]);
      }
    } catch (_) {}
  }

  Future<void> _loadAssignments() async {
    try {
      final res = await _dio.get('/assignments');
      if (res.data is! List || !mounted) return;
      final map = <String, String>{}, names = <String, String>{};
      for (final a in res.data as List) {
        final to = a['assignedTo'];
        map['${a['contactId']}'] = to is Map ? '${to['_id'] ?? ''}' : '';
        names['${a['contactId']}'] = to is Map ? '${to['name'] ?? ''}' : '';
      }
      setState(() {
        _assignments = map;
        _assignedNames = names;
      });
    } catch (_) {}
  }

  // Promise.allSettled over the three inboxes: one failing channel must not
  // hide the others.
  Future<void> _loadContacts() async {
    Future<List?> get(String path) async {
      try {
        final r = await _dio.get(path);
        return r.data is List ? r.data as List : null;
      } catch (_) {
        return null;
      }
    }

    final results = await Future.wait([get('/conversations'), get('/fb/conversations'), get('/wp/conversations')]);
    String s(dynamic v) => v == null ? '' : '$v';
    final all = <_Contact>[
      for (final c in results[0] ?? const [])
        _Contact('email', s(c['email']), s(c['name']), s(c['email']), s(c['lastTimestamp'])),
      for (final c in results[1] ?? const [])
        _Contact('facebook', s(c['senderId']), s(c['name']), s(c['senderId']), s(c['lastTimestamp'])),
      for (final c in results[2] ?? const [])
        _Contact('whatsapp', s(c['number']), s(c['name']), s(c['number']), s(c['lastTimestamp'])),
    ];
    if (mounted) setState(() => _contacts = all);
  }

  Future<void> _loadFollowUps() async {
    try {
      final map = await loadFollowUps(_dio);
      if (mounted) setState(() => _followUp = map);
    } catch (_) {}
  }

  String get _userName => ref.read(authProvider).session?.name ?? '';

  // ── Follow-up ──

  Future<void> _saveStatus(_Contact l, String status) async {
    setState(() => _followUp = {..._followUp, l.id: FollowUp(status: status, notes: _followUp[l.id]?.notes ?? const [])});
    try {
      await saveFollowUp(_dio,
          channel: l.channel, contactId: l.handle, contactName: l.name, status: status, contactedBy: _userName);
    } catch (_) {
      if (mounted) showToast(context, "Couldn't update status", error: true);
    }
  }

  Future<void> _persistNotes(_Contact l, List<NoteEntry> notes, String status) async {
    setState(() => _followUp = {..._followUp, l.id: FollowUp(status: status, notes: notes)});
    try {
      await saveFollowUp(_dio,
          channel: l.channel,
          contactId: l.handle,
          contactName: l.name,
          status: status,
          notes: notes,
          contactedBy: _userName);
    } catch (_) {
      if (mounted) showToast(context, "Couldn't save note", error: true);
    }
  }

  // Changing the dropdown saves the status; an active status opens the notes.
  void _onSelectStatus(_Contact l, String status) {
    _saveStatus(l, status);
    if (status != 'not_contacted') _openNotes(l, status);
  }

  void _openNotes(_Contact l, String status) {
    showNotesSheet(
      context,
      status: status,
      notes: _followUp[l.id]?.notes ?? const [],
      userName: _userName,
      onPersist: (notes, _) => _persistNotes(l, notes, status),
    );
  }

  // ── Assignment (Admin) ──

  Future<void> _handleAssign(_Contact l, String employeeId) async {
    try {
      if (employeeId.isEmpty) {
        await _dio.delete('/assignments', data: {'contactId': l.id, 'channel': l.channel});
        setState(() {
          _assignments = {..._assignments}..remove(l.id);
          _assignedNames = {..._assignedNames}..remove(l.id);
        });
        if (mounted) showToast(context, 'Assignment removed');
        return;
      }
      final res = await _dio.post('/assignments', data: {'contactId': l.id, 'channel': l.channel, 'assignedTo': employeeId});
      final name = '${res.data['data']['assignedTo']['name']}';
      setState(() {
        _assignments = {..._assignments, l.id: employeeId};
        _assignedNames = {..._assignedNames, l.id: name};
      });
      if (mounted) showToast(context, 'Assigned to $name');
    } on DioException catch (e) {
      if (!mounted) return;
      final d = e.response?.data;
      showToast(
        context,
        e.response == null || employeeId.isEmpty
            ? 'Failed to assign contact'
            : (d is Map && d['error'] is String ? d['error'] as String : 'Failed to assign'),
        error: true,
      );
    } catch (_) {
      if (mounted) showToast(context, 'Failed to assign contact', error: true);
    }
  }

  // Open this contact's conversation in the right channel inbox.
  void _openConversation(_Contact l) {
    final h = Uri.encodeComponent(l.handle);
    switch (l.channel) {
      case 'facebook':
        context.drillTo('/inbox/facebook?senderId=$h');
      case 'instagram':
        context.drillTo('/inbox/instagram?senderId=$h');
      case 'email':
        context.drillTo('/inbox/email?email=$h');
      default:
        final d = digitsOf(l.handle);
        context.push('/inbox/whatsapp/chat/${d.isNotEmpty ? d : h}');
    }
  }

  // ── Filtering ──

  List<_Contact> _filtered(LeadScores scores, bool isAdmin, String userId) {
    LeadScore? scoreFor(_Contact l) => scores.scoreFor(l.handle, channel: l.channel);
    Iterable<_Contact> list = _contacts;

    // Employee sees only their assigned contacts.
    if (!isAdmin) list = list.where((l) => _assignments[l.id] == userId);
    if (_active != 'all') list = list.where((l) => l.channel == _active);
    // Unscored contacts drop out of a specific band rather than being lumped into Cold.
    if (_leadFilter != 'all') list = list.where((l) => scoreFor(l)?.temperature == _leadFilter);
    final q = _query.trim().toLowerCase();
    if (q.isNotEmpty) {
      list = list.where((l) =>
          l.name.toLowerCase().contains(q) ||
          l.handle.toLowerCase().contains(q) ||
          (leadLabel[scoreFor(l)?.temperature ?? ''] ?? '').toLowerCase().contains(q));
    }

    final now = DateTime.now();
    final todayStart = DateTime(now.year, now.month, now.day).millisecondsSinceEpoch;
    final yesterdayStart = DateTime(now.year, now.month, now.day - 1).millisecondsSinceEpoch;
    final weekStart = DateTime(now.year, now.month, now.day - 6).millisecondsSinceEpoch; // last 7 days incl. today
    switch (_dateFilter) {
      case _DateFilter.today:
        list = list.where((l) => l.ts >= todayStart);
      case _DateFilter.yesterday:
        list = list.where((l) => l.ts >= yesterdayStart && l.ts < todayStart);
      case _DateFilter.week:
        list = list.where((l) => l.ts >= weekStart);
      default:
        break;
    }
    // Newest first by default; "oldest" reverses it.
    final sorted = list.toList()..sort((a, b) => b.ts.compareTo(a.ts));
    return _dateFilter == _DateFilter.oldest ? sorted.reversed.toList() : sorted;
  }

  // ── Export ──

  // Whatever the filters show, in the order shown. Score stays a number so
  // Excel can sort and total it.
  List<List<Object?>> _exportRows(List<_Contact> rows, LeadScores scores) => [
        for (final l in rows)
          () {
            final s = scores.scoreFor(l.handle, channel: l.channel);
            return <Object?>[
              l.name, l.handle, l.channel, l.status,
              s == null ? '' : (leadLabel[s.temperature] ?? s.temperature),
              s == null ? '' : s.leadScore,
              s?.intentLevel ?? '',
              s?.nextBestAction ?? '',
              _assignedNames[l.id] ?? '', l.lastMessageAt,
            ];
          }(),
      ];

  Future<void> _exportCsv(List<_Contact> rows, LeadScores scores) async {
    final csv = buildCsv([_exportHeaders, ..._exportRows(rows, scores)]);
    try {
      await shareFile(utf8.encode(csv), 'flintbox-contacts-${DateTime.now().millisecondsSinceEpoch}.csv', 'text/csv');
      if (mounted) showToast(context, 'Contacts exported');
    } catch (_) {
      if (mounted) showToast(context, 'Could not export contacts', error: true);
    }
  }

  Future<void> _exportExcel(List<_Contact> rows, LeadScores scores) async {
    if (_exporting) return;
    setState(() => _exporting = true);
    try {
      final bytes = buildXlsx('Contacts', [_exportHeaders, ..._exportRows(rows, scores)],
          widths: [24, 22, 12, 12, 10, 8, 14, 34, 18, 22]);
      await shareFile(bytes, 'flintbox-contacts-${DateTime.now().millisecondsSinceEpoch}.xlsx', xlsxMime);
      if (mounted) {
        showToast(context, 'Exported ${rows.length} contact${rows.length == 1 ? '' : 's'} to Excel');
      }
    } catch (_) {
      if (mounted) showToast(context, 'Could not build the Excel file', error: true);
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  // ── UI ──

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final session = ref.watch(authProvider).session;
    final isAdmin = session?.isAdmin ?? false;
    final scores = ref.watch(leadScoresProvider).valueOrNull ?? const LeadScores({});
    final rows = _filtered(scores, isAdmin, session?.userId ?? '');

    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: _refresh,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            sliver: SliverList.list(children: [
              Text(isAdmin ? 'All leads across every channel.' : 'Your assigned leads.',
                  style: TextStyle(fontSize: 14, color: c.mutedForeground)),
              const SizedBox(height: 16),
              Row(children: [
                Expanded(
                  child: CompactSelect<String>(
                    value: _leadFilter,
                    items: _leadFilterOptions,
                    height: 36,
                    fontSize: 13,
                    onChanged: (v) => setState(() => _leadFilter = v),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: CompactSelect<_DateFilter>(
                    value: _dateFilter,
                    items: _dateFilterOptions,
                    height: 36,
                    fontSize: 13,
                    onChanged: (v) => setState(() => _dateFilter = v),
                  ),
                ),
              ]),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(
                  child: Btn(
                    label: 'Export CSV',
                    icon: LucideIcons.fileDown,
                    variant: BtnVariant.outline,
                    size: BtnSize.sm,
                    expand: true,
                    onPressed: () => _exportCsv(rows, scores),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Btn(
                    label: _exporting ? 'Exporting…' : 'Export Excel',
                    icon: LucideIcons.fileSpreadsheet,
                    variant: BtnVariant.outline,
                    size: BtnSize.sm,
                    expand: true,
                    onPressed: _exporting ? null : () => _exportExcel(rows, scores),
                  ),
                ),
              ]),
              const SizedBox(height: 16),
              SearchField(hint: 'Search by name, handle or tag…', onChanged: (v) => setState(() => _query = v)),
              const SizedBox(height: 12),
              // All five channels sit on one line, sharing the width equally.
              Row(
                children: [
                  for (var i = 0; i < _channels.length; i++) ...[
                    if (i > 0) const SizedBox(width: 6),
                    Expanded(
                      child: _ChannelButton(
                        label: _channels[i].$2,
                        active: _active == _channels[i].$1,
                        onTap: () => setState(() => _active = _channels[i].$1),
                      ),
                    ),
                  ],
                ],
              ),
            ]),
          ),
          if (_loading && _contacts.isEmpty)
            const SliverToBoxAdapter(child: LoadingState())
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              sliver: DecoratedSliver(
                decoration: BoxDecoration(
                  color: c.card,
                  borderRadius: BorderRadius.circular(Radii.xl),
                  border: Border.all(color: c.border),
                  boxShadow: const [BoxShadow(color: Color(0x0F062127), blurRadius: 12, offset: Offset(0, 4))],
                ),
                sliver: rows.isEmpty
                    ? SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 48),
                          child: Text(
                            isAdmin ? 'No contacts found.' : 'No contacts assigned to you yet.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 14, color: c.mutedForeground),
                          ),
                        ),
                      )
                    : SliverList.separated(
                        itemCount: rows.length,
                        separatorBuilder: (_, __) => Divider(height: 1, thickness: 1, color: c.border),
                        itemBuilder: (_, i) => _contactCard(rows[i], scores, isAdmin),
                      ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _contactCard(_Contact l, LeadScores scores, bool isAdmin) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final fu = _followUp[l.id] ?? const FollowUp();
    final noteLabel = fu.notes.isNotEmpty ? '${fu.notes.length} note${fu.notes.length > 1 ? 's' : ''}' : 'Add note';
    final assigned = _assignedNames[l.id];

    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const UserAvatar(size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    Text(l.handle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                    const SizedBox(height: 4),
                    LeadBadge(score: scores.scoreFor(l.handle, channel: l.channel)),
                  ],
                ),
              ),
              Tooltip(
                message: 'Open conversation',
                child: InkWell(
                  onTap: () => _openConversation(l),
                  borderRadius: BorderRadius.circular(Radii.md),
                  child: SizedBox(
                    width: 36,
                    height: 36,
                    child: Center(child: ChannelIcon(l.channelEnum, size: 18, color: c.mutedForeground)),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: CompactSelect<String>(
                  value: fu.status,
                  items: followUpOptions,
                  bold: true,
                  valueColor: statusTextColor(fu.status, dark) ?? c.mutedForeground,
                  onChanged: (s) => _onSelectStatus(l, s),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: isAdmin
                    ? CompactSelect<String>(
                        value: _assignments[l.id] ?? '',
                        items: [('', 'Unassigned'), for (final e in _employees) (e.id, e.name)],
                        onChanged: (id) => _handleAssign(l, id),
                      )
                    : Row(
                        children: [
                          Icon(LucideIcons.userCheck, size: 14, color: c.mutedForeground),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              (assigned == null || assigned.isEmpty) ? '—' : assigned,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 12,
                                color: (assigned == null || assigned.isEmpty) ? c.mutedForeground : c.foreground,
                              ),
                            ),
                          ),
                        ],
                      ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              if (fu.status != 'not_contacted')
                _NotesPill(label: noteLabel, onTap: () => _openNotes(l, fu.status)),
              const Spacer(),
              AppBadge(l.status[0].toUpperCase() + l.status.substring(1), variant: BadgeVariant.secondary, dense: true),
              const SizedBox(width: 8),
              Text(formatRelative(l.lastMessageAt), style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            ],
          ),
        ],
      ),
    );
  }
}

/// The channel filter buttons: brand-filled when active, outlined otherwise.
class _ChannelButton extends StatelessWidget {
  const _ChannelButton({required this.label, required this.active, required this.onTap});
  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: active ? Brand.primary : c.background,
      borderRadius: BorderRadius.circular(Radii.md),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.md),
        child: Container(
          height: 32,
          padding: const EdgeInsets.symmetric(horizontal: 4),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: active ? Brand.primary : c.border),
          ),
          // Five names across a phone is tight, so a long one shrinks to fit
          // rather than wrapping or being cut off.
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              label,
              maxLines: 1,
              style:
                  TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: active ? Colors.white : c.foreground),
            ),
          ),
        ),
      ),
    );
  }
}

/// "3 notes" / "Add note" pill under an active follow-up status.
class _NotesPill extends StatelessWidget {
  const _NotesPill({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
        decoration: BoxDecoration(
          color: c.background,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: c.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(LucideIcons.notebookPen, size: 12, color: c.mutedForeground),
            const SizedBox(width: 4),
            Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground)),
          ],
        ),
      ),
    );
  }
}
