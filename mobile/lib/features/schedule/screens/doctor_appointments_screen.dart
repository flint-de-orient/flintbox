import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/api/api_client.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../bookings_loader.dart';
import '../data/schedule_api.dart';
import '../schedule_format.dart';
import '../widgets/schedule_widgets.dart';

// pages/DoctorAppointments.tsx — "Register Appointment" for medical tenants.
// The desktop table's per-row actions (mark done, edit, reschedule, cancel)
// live in the details sheet here, since the phone shows the compact card list.
enum _Filter { active, completed, all }

class DoctorAppointmentsScreen extends ConsumerStatefulWidget {
  const DoctorAppointmentsScreen({super.key});

  @override
  ConsumerState<DoctorAppointmentsScreen> createState() => _DoctorAppointmentsScreenState();
}

class _DoctorAppointmentsScreenState extends ConsumerState<DoctorAppointmentsScreen> with BookingsLoader {
  // Which appointments to show. Default "active" so completed visits don't bury new ones.
  _Filter _filter = _Filter.active;
  String _dateFilter = ''; // "" = all dates, else "YYYY-MM-DD"
  // The web reads this from the header search (?q=); the phone has it inline.
  final _search = TextEditingController();
  String _query = '';

  String get _tenantSlug {
    final s = ref.read(authProvider).session?.tenantSlug ?? '';
    return s.isEmpty ? 'doctor' : s;
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  // ── Actions ──────────────────────────────────────────────────────────────

  /// Cancel (delete) a booking.
  Future<void> _cancelBooking(Booking lead) async {
    if (lead.completed) {
      showToast(context, "Completed appointments can't be cancelled", error: true);
      return;
    }
    final ok = await confirmYesNo(
      context,
      title: 'Cancel the appointment for ${lead.name}?',
      noLabel: 'Cancel',
      yesLabel: 'OK',
      destructive: true,
    );
    if (!ok || !mounted) return;
    try {
      await scheduleApi.delete(lead.id);
      if (!mounted) return;
      setState(() => leads = leads.where((l) => l.id != lead.id).toList());
      showToast(context, 'Appointment cancelled');
    } catch (_) {
      if (mounted) showToast(context, 'Failed to cancel appointment', error: true);
    }
  }

  /// Mark consultation done / pending.
  Future<void> _setStatus(Booking lead, String status) async {
    try {
      await scheduleApi.update(lead.id, {'status': status});
      if (!mounted) return;
      setState(() => leads = [for (final l in leads) l.id == lead.id ? l.merge({'status': status}) : l]);
      showToast(context, status == 'Completed' ? 'Marked consultation done' : 'Marked as pending');
    } catch (_) {
      if (mounted) showToast(context, 'Failed to update status', error: true);
    }
  }

  Future<void> _openEdit(Booking lead) async {
    pauseSilentRefresh = true;
    final saved = await showBrandSheet<bool>(
      context,
      title: 'Edit Appointment',
      subtitle: lead.name.isNotEmpty ? lead.name : 'Update the booking details',
      icon: LucideIcons.squarePen,
      builder: (_) => _EditForm(
        lead: lead,
        onSave: (payload) async {
          final data = await scheduleApi.update(lead.id, payload);
          final id = '${data['_id']}';
          if (mounted) setState(() => leads = [for (final l in leads) l.id == id ? Booking(data) : l]);
        },
      ),
    );
    pauseSilentRefresh = false;
    if (saved == true && mounted) showToast(context, 'Appointment updated');
  }

  /// Reschedule = create a NEW appointment for the same patient at the new slot.
  /// The original booking is left untouched (so a completed visit stays on record).
  Future<void> _openReschedule(Booking lead) async {
    final created = await showBrandSheet<bool>(
      context,
      title: 'Reschedule Appointment',
      subtitle: lead.chamber.isNotEmpty ? '${lead.name} · ${lead.chamber}' : lead.name,
      icon: LucideIcons.calendarClock,
      builder: (_) => _RescheduleForm(lead: lead, api: scheduleApi, tenantSlug: _tenantSlug),
    );
    if (created == true && mounted) {
      showToast(context, 'New appointment created');
      fetchLeads(silent: true);
    }
  }

  void _openDetails(Booking lead) {
    showAppSheet<void>(
      context,
      title: lead.name,
      builder: (ctx) {
        // Each action closes the sheet first so its toast shows on the page.
        void then(void Function() action) {
          Navigator.of(ctx).pop();
          action();
        }

        final done = lead.completed;
        return SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 8, 20, 20 + MediaQuery.of(ctx).padding.bottom),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DetailGrid(items: [
                (DetailField('Doctor', lead.project), false),
                (DetailField('Chamber', lead.chamber), false),
                (DetailField('Visit Date', lead.visitDate), false),
                (DetailField('Visit Time', lead.visitTime), false),
                (DetailField('Gender', lead.gender), false),
                (DetailField('Mobile', lead.phone), false),
                (DetailField('Email', lead.email), true),
                (DetailField('Address', lead.address), true),
                (DetailField('Booked On', bookingDateTime(lead.createdAt)), true),
              ]),
              const SizedBox(height: 20),
              // The desktop row's "mark done" and "reschedule" buttons.
              Row(
                children: [
                  Expanded(
                    child: _ActionTile(
                      icon: done ? LucideIcons.circleCheck : LucideIcons.check,
                      label: done ? 'Consultation done' : 'Mark consultation done',
                      hint: done ? 'Tap to undo' : null,
                      tone: _Tone.emerald,
                      filled: done,
                      onTap: () => then(() => _setStatus(lead, done ? 'Pending' : 'Completed')),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _ActionTile(
                      icon: LucideIcons.calendarClock,
                      label: 'Reschedule',
                      tone: _Tone.blue,
                      onTap: () => then(() => _openReschedule(lead)),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: _CancelButton(
                      enabled: !done,
                      onTap: () => then(() => _cancelBooking(lead)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Btn(
                      label: 'Edit',
                      icon: LucideIcons.squarePen,
                      variant: BtnVariant.emerald,
                      expand: true,
                      onPressed: () => then(() => _openEdit(lead)),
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

  Future<void> _pickDateFilter() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: parseIsoDay(_dateFilter) ?? now,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year + 5),
    );
    if (picked != null) setState(() => _dateFilter = isoDay(picked));
  }

  // ── Build ────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final today = todayIso();
    final doneCount = leads.where((l) => l.completed).length;
    final pendingCount = leads.length - doneCount;
    final upcomingCount = leads.where((l) => l.visitDate.isNotEmpty && l.visitDate.compareTo(today) >= 0).length;

    // Search (name / phone / email / chamber / doctor) + status + date.
    final q = _query.trim().toLowerCase();
    final visible = leads.where((l) {
      if (q.isNotEmpty) {
        final hay = [l.name, l.phone, l.email, l.chamber, l.project].where((s) => s.isNotEmpty).join(' ').toLowerCase();
        if (!hay.contains(q)) return false;
      }
      if (_dateFilter.isNotEmpty && l.visitDate != _dateFilter) return false;
      // While searching, match across all statuses so the patient is always found.
      if (q.isNotEmpty) return true;
      return switch (_filter) {
        _Filter.completed => l.completed,
        _Filter.active => !l.completed,
        _Filter.all => true,
      };
    }).toList();

    return PageBody(
      onRefresh: refresh,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      children: [
        _Hero(
          count: leads.length,
          stats: [
            ('Total', leads.length, LucideIcons.calendarCheck),
            ('Upcoming', upcomingCount, LucideIcons.calendarRange),
            ('Completed', doneCount, LucideIcons.circleCheck),
            ('Pending', pendingCount, LucideIcons.clock3),
          ],
        ),
        const SizedBox(height: 20),
        if (error.isNotEmpty) ...[ErrorBanner(error), const SizedBox(height: 16)],
        if (loading && error.isEmpty) const ListSkeleton(),
        if (!loading && error.isEmpty && leads.isEmpty)
          EmptyCard(
            icon: LucideIcons.inbox,
            iconBox: Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: Theme.of(context).brightness == Brightness.dark
                      ? const [Color(0x33064E3B), Color(0x331E3A8A)]
                      : const [Color(0xFFECFDF5), Color(0xFFEFF6FF)],
                ),
                borderRadius: BorderRadius.circular(Radii.xl),
              ),
              child: const Icon(LucideIcons.inbox, size: 32, color: Brand.secondary),
            ),
            title: 'No bookings yet',
            message: 'Bookings from the appointment form will appear here.',
            bold: true,
          ),
        if (!loading && leads.isNotEmpty) ...[
          SearchField(
            controller: _search,
            hint: 'Search name, phone, chamber…',
            onChanged: (v) => setState(() => _query = v),
          ),
          if (q.isNotEmpty) ...[
            const SizedBox(height: 8),
            _SearchChip(
              query: _query.trim(),
              matches: visible.length,
              onClear: () => setState(() {
                _search.clear();
                _query = '';
              }),
            ),
          ],
          const SizedBox(height: 12),
          _Filters(
            filter: _filter,
            counts: {_Filter.active: pendingCount, _Filter.completed: doneCount, _Filter.all: leads.length},
            onFilter: (f) => setState(() => _filter = f),
            dateFilter: _dateFilter,
            today: today,
            onToday: () => setState(() => _dateFilter = today),
            onPickDate: _pickDateFilter,
            onClearDate: () => setState(() => _dateFilter = ''),
          ),
          const SizedBox(height: 16),
          if (visible.isEmpty)
            EmptyCard(
              icon: LucideIcons.circleCheck,
              vPad: 64,
              iconBox: Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(color: context.colors.muted, borderRadius: BorderRadius.circular(Radii.xl)),
                child: Icon(LucideIcons.circleCheck, size: 28, color: context.colors.mutedForeground.withValues(alpha: 0.6)),
              ),
              title: _dateFilter.isNotEmpty
                  ? 'No ${_filter != _Filter.all ? '${_filter.name} ' : ''}appointments on ${bookingDate(_dateFilter)}.'
                  : _filter == _Filter.active
                      ? 'No active appointments — all caught up! 🎉'
                      : 'Nothing here for this filter.',
              action: _dateFilter.isEmpty
                  ? null
                  : Btn(
                      label: 'Clear date filter',
                      variant: BtnVariant.outline,
                      size: BtnSize.sm,
                      onPressed: () => setState(() => _dateFilter = ''),
                    ),
            )
          else
            for (final lead in visible) ...[
              _AppointmentCard(lead: lead, onTap: () => _openDetails(lead)),
              const SizedBox(height: 10),
            ],
        ],
      ],
    );
  }
}

// ── Pieces ───────────────────────────────────────────────────────────────────

class _Hero extends StatelessWidget {
  const _Hero({required this.count, required this.stats});
  final int count;
  final List<(String, int, IconData)> stats;

  @override
  Widget build(BuildContext context) {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: Brand.gradientPrimary,
        borderRadius: BorderRadius.circular(Radii.xl),
        boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 15, offset: Offset(0, 10))],
      ),
      child: Stack(
        children: [
          // The soft emerald / blue glows in the corners.
          Positioned(right: -64, top: -64, child: _Glow(208, const Color(0x3334D399))),
          Positioned(right: 112, bottom: -80, child: _Glow(160, const Color(0x2660A5FA))),
          Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(Radii.lg),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
                      ),
                      child: const Icon(LucideIcons.calendarCheck, size: 20, color: Colors.white),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Appointment Bookings',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                  fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.4, color: Colors.white)),
                          const SizedBox(height: 2),
                          Text(
                            '$count booking${count != 1 ? 's' : ''} received'
                            '${count > 0 ? ' · tap a booking to view full details' : ''}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.7)),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                if (count > 0) ...[
                  const SizedBox(height: 20),
                  GridView(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      mainAxisSpacing: 12,
                      crossAxisSpacing: 12,
                      mainAxisExtent: 70,
                    ),
                    children: [
                      for (final (label, value, icon) in stats)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(Radii.lg),
                            border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(children: [
                                Icon(icon, size: 14, color: Colors.white.withValues(alpha: 0.7)),
                                const SizedBox(width: 6),
                                Text(label,
                                    style: TextStyle(
                                        fontSize: 11, fontWeight: FontWeight.w500, color: Colors.white.withValues(alpha: 0.7))),
                              ]),
                              const Spacer(),
                              Text('$value',
                                  style: const TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w700,
                                    height: 1.1,
                                    color: Colors.white,
                                    fontFeatures: [FontFeature.tabularFigures()],
                                  )),
                            ],
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Glow extends StatelessWidget {
  const _Glow(this.size, this.color);
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
          ),
        ),
      );
}

class _SearchChip extends StatelessWidget {
  const _SearchChip({required this.query, required this.matches, required this.onClear});
  final String query;
  final int matches;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Row(
      children: [
        Flexible(
          child: Container(
            padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
            decoration: BoxDecoration(
              color: c.card,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: c.border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Flexible(
                  child: Text('Search: “$query”',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                ),
                const SizedBox(width: 6),
                Semantics(
                  label: 'Clear search',
                  button: true,
                  child: GestureDetector(
                    onTap: onClear,
                    child: Icon(LucideIcons.x, size: 14, color: c.mutedForeground),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: 8),
        Text('$matches match${matches != 1 ? 'es' : ''}', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
      ],
    );
  }
}

/// Status tabs (keep completed out of the way) + date filter.
class _Filters extends StatelessWidget {
  const _Filters({
    required this.filter,
    required this.counts,
    required this.onFilter,
    required this.dateFilter,
    required this.today,
    required this.onToday,
    required this.onPickDate,
    required this.onClearDate,
  });
  final _Filter filter;
  final Map<_Filter, int> counts;
  final ValueChanged<_Filter> onFilter;
  final String dateFilter, today;
  final VoidCallback onToday, onPickDate, onClearDate;

  static const _labels = {_Filter.active: 'Active', _Filter.completed: 'Completed', _Filter.all: 'All'};

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final f in _Filter.values)
              _Pill(
                on: filter == f,
                onGradient: Brand.gradientPrimary,
                onTap: () => onFilter(f),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(_labels[f]!,
                        style: TextStyle(
                            fontSize: 12, fontWeight: FontWeight.w600, color: filter == f ? Colors.white : c.mutedForeground)),
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                      decoration: BoxDecoration(
                        color: filter == f ? Colors.white.withValues(alpha: 0.2) : c.muted,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text('${counts[f] ?? 0}',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: filter == f ? Colors.white : c.mutedForeground,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          )),
                    ),
                  ],
                ),
              ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            _Pill(
              on: dateFilter == today,
              onGradient: const LinearGradient(colors: [Brand.secondary, Brand.emerald400]),
              onTap: onToday,
              child: Text('Today',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: dateFilter == today ? Colors.white : c.mutedForeground)),
            ),
            const SizedBox(width: 8),
            _Pill(
              on: false,
              onTap: onPickDate,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(LucideIcons.calendarRange, size: 14, color: c.mutedForeground),
                  const SizedBox(width: 6),
                  Text(dateFilter.isEmpty ? 'dd/mm/yyyy' : bookingDate(dateFilter),
                      style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: dateFilter.isEmpty ? c.mutedForeground : c.foreground)),
                ],
              ),
            ),
            if (dateFilter.isNotEmpty) ...[
              const SizedBox(width: 8),
              Tooltip(
                message: 'Clear date filter',
                child: InkWell(
                  onTap: onClearDate,
                  customBorder: const CircleBorder(),
                  child: Container(
                    width: 28,
                    height: 28,
                    decoration: BoxDecoration(color: c.card, shape: BoxShape.circle, border: Border.all(color: c.border)),
                    child: Icon(LucideIcons.x, size: 14, color: c.mutedForeground),
                  ),
                ),
              ),
            ],
          ],
        ),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.on, required this.onTap, required this.child, this.onGradient});
  final bool on;
  final VoidCallback onTap;
  final Widget child;
  final Gradient? onGradient;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        decoration: BoxDecoration(
          color: on ? null : c.card,
          gradient: on ? onGradient : null,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: on ? Colors.transparent : c.border),
          boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
        ),
        child: child,
      ),
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.lead, required this.onTap});
  final Booking lead;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final what = lead.project.isNotEmpty ? lead.project : (lead.chamber.isNotEmpty ? lead.chamber : '—');
    final when = [lead.visitDate, lead.visitTime].where((s) => s.isNotEmpty).join(' · ');
    return Material(
      color: c.card,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: c.border),
            boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Row(
            children: [
              _InitialsAvatar(name: lead.name),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(lead.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        ),
                        if (lead.completed) ...[
                          const SizedBox(width: 6),
                          const Icon(LucideIcons.circleCheck, size: 14, color: Brand.secondary),
                        ],
                        const Spacer(),
                        const SizedBox(width: 8),
                        Text(bookingDate(lead.createdAt), style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$what${lead.phone.isNotEmpty ? ' · ${lead.phone}' : ''}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, color: c.mutedForeground),
                    ),
                    // Visit date/time — columns on the desktop table.
                    if (when.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        when,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: Theme.of(context).brightness == Brightness.dark ? Brand.emerald400 : Brand.emerald600,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Icon(LucideIcons.chevronRight, size: 16, color: c.mutedForeground),
            ],
          ),
        ),
      ),
    );
  }
}

class _InitialsAvatar extends StatelessWidget {
  const _InitialsAvatar({required this.name});
  final String name;

  @override
  Widget build(BuildContext context) => Container(
        width: 40,
        height: 40,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: avatarGradient(name),
          boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))],
        ),
        child: Text(initials(name),
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Colors.white)),
      );
}

enum _Tone { emerald, blue }

/// The tinted square action buttons of the desktop row, as labelled tiles.
class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.label,
    required this.tone,
    required this.onTap,
    this.hint,
    this.filled = false,
  });
  final IconData icon;
  final String label;
  final String? hint;
  final _Tone tone;
  final bool filled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final (Color fg, Color bg, Color ring) = switch (tone) {
      _Tone.emerald => (
          const Color(0xFF059669),
          dark ? const Color(0x33064E3B) : const Color(0xFFECFDF5),
          dark ? const Color(0x66064E3B) : const Color(0xFFD1FAE5),
        ),
      _Tone.blue => (
          const Color(0xFF2563EB),
          dark ? const Color(0x331E3A8A) : const Color(0xFFEFF6FF),
          dark ? const Color(0x661E3A8A) : const Color(0xFFDBEAFE),
        ),
    };
    final color = filled ? Colors.white : fg;
    return Material(
      color: Colors.transparent,
      child: Ink(
        decoration: BoxDecoration(
          color: filled ? null : bg,
          gradient: filled ? const LinearGradient(colors: [Brand.secondary, Brand.emerald400]) : null,
          borderRadius: BorderRadius.circular(Radii.md),
          border: Border.all(color: filled ? Colors.transparent : ring),
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(Radii.md),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            child: Row(
              children: [
                Icon(icon, size: 18, color: color),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(label,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color, height: 1.2)),
                      if (hint != null)
                        Text(hint!, style: TextStyle(fontSize: 10, color: color.withValues(alpha: 0.8))),
                    ],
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

/// The red-outlined "Cancel" button; greyed out for a completed visit.
class _CancelButton extends StatelessWidget {
  const _CancelButton({required this.enabled, required this.onTap});
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fg = enabled ? const Color(0xFFDC2626) : c.mutedForeground.withValues(alpha: 0.5);
    return Tooltip(
      message: enabled ? 'Cancel appointment' : "Completed appointments can't be cancelled",
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: enabled ? onTap : null,
          borderRadius: BorderRadius.circular(Radii.md),
          child: Container(
            height: 40,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.md),
              border: Border.all(color: enabled ? const Color(0xFFFECACA) : c.border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.trash2, size: 14, color: fg),
                const SizedBox(width: 6),
                Text('Cancel', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: fg)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ── Edit appointment ─────────────────────────────────────────────────────────

class _EditForm extends StatefulWidget {
  const _EditForm({required this.lead, required this.onSave});
  final Booking lead;
  final Future<void> Function(Map<String, dynamic> payload) onSave;

  @override
  State<_EditForm> createState() => _EditFormState();
}

class _EditFormState extends State<_EditForm> {
  late final _name = TextEditingController(text: widget.lead.name);
  late final _phone = TextEditingController(text: widget.lead.phone);
  late final _email = TextEditingController(text: widget.lead.email);
  late final _chamber = TextEditingController(text: widget.lead.chamber);
  late final _time = TextEditingController(text: widget.lead.visitTime);
  late final _address = widget.lead.address; // not editable here, but sent back as the web does
  late String _date = widget.lead.visitDate;
  late String _gender = widget.lead.gender;
  bool _saving = false;
  String _error = '';

  @override
  void dispose() {
    for (final t in [_name, _phone, _email, _chamber, _time]) {
      t.dispose();
    }
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: parseIsoDay(_date) ?? now,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year + 5),
    );
    if (picked != null) setState(() => _date = isoDay(picked));
  }

  Future<void> _save() async {
    if (_name.text.trim().isEmpty || _phone.text.trim().isEmpty) {
      setState(() => _error = 'Name and mobile are required');
      return;
    }
    setState(() {
      _saving = true;
      _error = '';
    });
    try {
      // Only the fields the booking editor owns.
      await widget.onSave({
        'name': _name.text,
        'phone': _phone.text,
        'email': _email.text,
        'gender': _gender,
        'address': _address,
        'chamber': _chamber.text,
        'visit_date': _date,
        'visit_time': _time.text,
      });
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = ApiClient.messageOf(e, failed: 'Failed to update appointment'));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    Widget field(String label, Widget child) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.mutedForeground)),
            const SizedBox(height: 6),
            child,
          ],
        );
    const gap = SizedBox(height: 16);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                field('Name', AppInput(controller: _name)),
                gap,
                field('Mobile', AppInput(controller: _phone, keyboardType: TextInputType.phone)),
                gap,
                field('Email', AppInput(controller: _email, keyboardType: TextInputType.emailAddress)),
                gap,
                field('Chamber', AppInput(controller: _chamber)),
                gap,
                field(
                  'Visit Date',
                  PickerInput(
                    value: _date.isEmpty ? '' : bookingDate(_date),
                    placeholder: 'dd/mm/yyyy',
                    icon: LucideIcons.calendarDays,
                    onTap: _pickDate,
                    onClear: () => setState(() => _date = ''),
                  ),
                ),
                gap,
                field('Visit Time', AppInput(controller: _time)),
                gap,
                field(
                  'Gender',
                  AppSelect<String>(
                    value: _gender,
                    items: const [('', '—'), ('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')],
                    onChanged: (v) => setState(() => _gender = v ?? ''),
                  ),
                ),
                if (_error.isNotEmpty) ...[gap, ErrorBanner(_error, dense: true)],
              ],
            ),
          ),
        ),
        SheetFooter(children: [
          Btn(label: 'Cancel', variant: BtnVariant.outline, onPressed: () => Navigator.of(context).pop()),
          const SizedBox(width: 8),
          GradientBtn(
            label: _saving ? 'Saving…' : 'Save changes',
            icon: LucideIcons.check,
            loading: _saving,
            onPressed: _save,
          ),
        ]),
      ],
    );
  }
}

// ── Reschedule ───────────────────────────────────────────────────────────────

class _RescheduleForm extends StatefulWidget {
  const _RescheduleForm({required this.lead, required this.api, required this.tenantSlug});
  final Booking lead;
  final ScheduleApi api;
  final String tenantSlug;

  @override
  State<_RescheduleForm> createState() => _RescheduleFormState();
}

class _RescheduleFormState extends State<_RescheduleForm> {
  String _date = '';
  List<Slot> _slots = const [];
  String _slot = ''; // pick a fresh slot for the new appointment
  bool _loadingSlots = false;
  bool _saving = false;
  String _error = '';
  int _req = 0; // ignore slot answers for a date the user has since changed

  @override
  void initState() {
    super.initState();
    _loadSlots(widget.lead.visitDate.isNotEmpty ? widget.lead.visitDate : todayIso());
  }

  Future<void> _loadSlots(String date) async {
    final req = ++_req;
    setState(() {
      _date = date;
      _slots = const [];
      _slot = '';
    });
    if (date.isEmpty || widget.lead.chamber.isEmpty) return;
    setState(() => _loadingSlots = true);
    final slots = await widget.api.availability(tenantSlug: widget.tenantSlug, chamber: widget.lead.chamber, date: date);
    if (!mounted || req != _req) return;
    setState(() {
      _slots = slots;
      _loadingSlots = false;
    });
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final current = parseIsoDay(_date);
    final picked = await showDatePicker(
      context: context,
      initialDate: current != null && !current.isBefore(today) ? current : today,
      firstDate: today, // min={todayStr}
      lastDate: DateTime(now.year + 2),
    );
    if (picked != null) _loadSlots(isoDay(picked));
  }

  Future<void> _create() async {
    if (_date.isEmpty || _slot.isEmpty) {
      setState(() => _error = 'Pick a date and time slot');
      return;
    }
    final l = widget.lead;
    setState(() {
      _saving = true;
      _error = '';
    });
    try {
      await widget.api.create({
        'name': l.name,
        'phone': l.phone,
        'email': l.raw['email'],
        'gender': l.raw['gender'],
        'address': l.raw['address'],
        'project': l.raw['project'],
        'chamber': l.raw['chamber'],
        'visit_date': _date,
        'visit_time': _slot,
        'tenant_slug': widget.tenantSlug,
      });
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = ApiClient.messageOf(e, failed: 'Failed to create appointment'));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    Widget label(String t) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Text(t, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.mutedForeground)),
        );

    Widget slots;
    if (_loadingSlots) {
      slots = const ListSkeleton(count: 8, height: 36, columns: 3);
    } else if (_slots.isEmpty) {
      slots = Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: c.border)),
        child: Column(
          children: [
            Icon(LucideIcons.clock3, size: 24, color: c.mutedForeground.withValues(alpha: 0.5)),
            const SizedBox(height: 8),
            Text('No slots for this date (doctor on break).',
                textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
            Text('Pick another date.', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          ],
        ),
      );
    } else {
      slots = GridView(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3,
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          mainAxisExtent: 36,
        ),
        children: [
          for (final s in _slots)
            // A new appointment can't reuse an already-booked slot.
            _SlotButton(
              time: s.time,
              booked: s.booked,
              active: _slot == s.time,
              onTap: () => setState(() => _slot = s.time),
            ),
        ],
      );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: dark ? const Color(0x331E3A8A) : const Color(0x99EFF6FF),
                    borderRadius: BorderRadius.circular(Radii.lg),
                    border: Border.all(color: dark ? const Color(0x661E3A8A) : const Color(0xFFDBEAFE)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 1),
                        child: Icon(LucideIcons.calendarRange, size: 16, color: Color(0xFF3B82F6)),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text.rich(
                          TextSpan(
                            style: TextStyle(fontSize: 12, color: c.mutedForeground, height: 1.4),
                            children: [
                              const TextSpan(text: 'A '),
                              TextSpan(
                                  text: 'new appointment',
                                  style: TextStyle(fontWeight: FontWeight.w600, color: c.foreground)),
                              const TextSpan(
                                  text: ' will be created at the slot you pick. The original booking stays unchanged.'),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                label('New date'),
                PickerInput(
                  value: _date.isEmpty ? '' : bookingDate(_date),
                  placeholder: 'dd/mm/yyyy',
                  icon: LucideIcons.calendarDays,
                  onTap: _pickDate,
                ),
                const SizedBox(height: 16),
                label('New time slot'),
                slots,
                if (_error.isNotEmpty) ...[const SizedBox(height: 16), ErrorBanner(_error, dense: true)],
              ],
            ),
          ),
        ),
        SheetFooter(children: [
          Btn(label: 'Close', variant: BtnVariant.outline, onPressed: () => Navigator.of(context).pop()),
          const SizedBox(width: 8),
          GradientBtn(
            label: _saving ? 'Creating…' : 'Create Appointment',
            icon: LucideIcons.calendarCheck,
            loading: _saving,
            onPressed: _slot.isEmpty ? null : _create,
          ),
        ]),
      ],
    );
  }
}

class _SlotButton extends StatelessWidget {
  const _SlotButton({required this.time, required this.booked, required this.active, required this.onTap});
  final String time;
  final bool booked, active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return GestureDetector(
      onTap: booked ? null : onTap,
      child: Container(
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? null : (booked ? c.muted : c.card),
          gradient: active ? const LinearGradient(colors: [Brand.secondary, Brand.emerald400]) : null,
          borderRadius: BorderRadius.circular(Radii.md),
          border: Border.all(color: active || booked ? Colors.transparent : c.border),
        ),
        child: Text(
          time,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: active ? Colors.white : (booked ? c.mutedForeground.withValues(alpha: 0.5) : c.foreground),
            decoration: booked ? TextDecoration.lineThrough : null,
          ),
        ),
      ),
    );
  }
}
