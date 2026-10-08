import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/api/api_client.dart';
import '../../../core/tenant.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../bookings_loader.dart';
import '../data/schedule_api.dart';
import '../schedule_format.dart';
import '../schedule_tenant.dart';
import '../widgets/schedule_widgets.dart';

// pages/ScheduleLeads.tsx at phone width (its md:hidden card list). College
// tenants see "Admission Applications" (read-only, tap for full details);
// property (siteVisit) tenants see "Schedule Booking" with a status pill, an
// edit button per row, and "Add Visit" for walk-in / phone bookings.
class ScheduleLeadsScreen extends ConsumerStatefulWidget {
  const ScheduleLeadsScreen({super.key});

  @override
  ConsumerState<ScheduleLeadsScreen> createState() => _ScheduleLeadsScreenState();
}

class _ScheduleLeadsScreenState extends ConsumerState<ScheduleLeadsScreen> with BookingsLoader {
  // ── Add / edit a booking (property tenants only) ──────────────────────────
  // One sheet serves both: `editing` is the row being edited, or null when
  // adding a walk-in visit manually.
  Future<void> _openForm({Booking? editing, required List<String> projects}) async {
    pauseSilentRefresh = true; // the background poll must not clobber a row mid-edit
    await showAppSheet<void>(
      context,
      title: editing != null ? 'Edit Booking' : 'Add Site Visit',
      description: editing != null
          ? 'Booked on ${bookingDateTime(editing.createdAt)}'
          : 'Log a walk-in or phone booking',
      builder: (_) => _VisitForm(
        editing: editing,
        projects: projects,
        onSave: (payload) => _save(editing, payload),
      ),
    );
    pauseSilentRefresh = false;
  }

  /// Throws the message to show inside the form when the save fails.
  Future<void> _save(Booking? editing, Map<String, dynamic> payload) async {
    try {
      if (editing != null) {
        final body = await scheduleApi.update(editing.id, payload);
        final id = '${body['_id']}';
        if (!mounted) return;
        // Swap the saved row in place so the list reflects it immediately.
        setState(() => leads = [for (final l in leads) l.id == id ? l.merge(body) : l]);
      } else {
        // The POST route resolves the tenant from the x-tenant-id header the API
        // client attaches, so a manual add lands in this admin's own tenant.
        final created = await scheduleApi.create(payload);
        if (!mounted) return;
        if (created != null) {
          setState(() => leads = [created, ...leads]); // newest first, matching the server's sort
        } else {
          pauseSilentRefresh = false; // the sheet is closing — let the refetch through
          fetchLeads(silent: true);
        }
      }
    } catch (e) {
      throw ApiClient.messageOf(e, failed: editing != null ? 'Failed to update' : 'Failed to add');
    }
  }

  void _openDetails(Booking lead, bool isSiteVisit, List<String> projects) {
    showAppSheet<void>(
      context,
      title: lead.name,
      builder: (ctx) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 8, 20, 20 + MediaQuery.of(ctx).padding.bottom),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            DetailGrid(
              items: isSiteVisit
                  ? [
                      (DetailField('Mobile', lead.phone), false),
                      (DetailField('Project', lead.project), false),
                      (DetailField('Visit Date', lead.visitDate), false),
                      (DetailField('Visit Time', lead.visitTime), false),
                      (
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [const Caption('Status'), const SizedBox(height: 4), StatusBadge(status: lead.status)],
                        ),
                        true
                      ),
                      (DetailField('Booked On', bookingDateTime(lead.createdAt)), true),
                    ]
                  : [
                      // The desktop's expanded row also lists these when a booking has them.
                      if (lead.project.isNotEmpty) (DetailField('Project', lead.project), false),
                      if (lead.visitDate.isNotEmpty) (DetailField('Visit Date', lead.visitDate), false),
                      if (lead.visitTime.isNotEmpty) (DetailField('Visit Time', lead.visitTime), false),
                      (DetailField('Gender', lead.gender), false),
                      (DetailField('DOB', bookingDate(lead.dob)), false),
                      (DetailField('Mobile', lead.phone), false),
                      (DetailField('Pincode', lead.pincode), false),
                      (DetailField('Email', lead.email), true),
                      (DetailField('Course', lead.course), false),
                      (DetailField('Qualification', lead.qualification), false),
                      (DetailField('Address', lead.address), true),
                      (DetailField('Applied On', bookingDateTime(lead.createdAt)), true),
                    ],
            ),
            if (isSiteVisit) ...[
              const SizedBox(height: 20),
              Btn(
                label: 'Edit',
                icon: LucideIcons.squarePen,
                variant: BtnVariant.outline,
                expand: true,
                onPressed: () {
                  Navigator.of(ctx).pop();
                  _openForm(editing: lead, projects: projects);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(authProvider).session;
    if (session == null) return const SizedBox.shrink();
    // Property tenants get a simplified site-visit view
    // (name/mobile/project/date/time); everyone else keeps the admissions list.
    final isSiteVisit = TenantFlags.of(session).siteVisit;
    // Same list the public booking form offers for this tenant.
    final projects = ScheduleTenant.of(session).projects;

    final noun = isSiteVisit ? 'booking' : 'application';
    return PageBody(
      onRefresh: refresh,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
      children: [
        _Header(
          isSiteVisit: isSiteVisit,
          subtitle: '${leads.length} $noun${leads.length != 1 ? 's' : ''} received'
              '${leads.isNotEmpty ? ' · tap to view details' : ''}',
          onSchedule: () => showBookingLinkSheet(context, ScheduleTenant.bookingUrl(session)),
          onAdd: isSiteVisit ? () => _openForm(projects: projects) : null,
        ),
        const SizedBox(height: 24),
        if (error.isNotEmpty) ...[ErrorBanner(error), const SizedBox(height: 16)],
        if (loading && error.isEmpty) const ListSkeleton(),
        if (!loading && error.isEmpty && leads.isEmpty)
          const EmptyCard(
            icon: LucideIcons.inbox,
            title: 'No applications yet',
            message: 'Submissions from the admission form will appear here.',
          ),
        if (!loading && leads.isNotEmpty)
          for (final lead in leads) ...[
            _LeadCard(
              lead: lead,
              isSiteVisit: isSiteVisit,
              onTap: () => _openDetails(lead, isSiteVisit, projects),
              onEdit: () => _openForm(editing: lead, projects: projects),
            ),
            const SizedBox(height: 10),
          ],
      ],
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.isSiteVisit, required this.subtitle, required this.onSchedule, this.onAdd});
  final bool isSiteVisit;
  final String subtitle;
  final VoidCallback onSchedule;
  final VoidCallback? onAdd;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Row(
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: Brand.primary,
            borderRadius: BorderRadius.circular(Radii.md),
            boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Icon(isSiteVisit ? LucideIcons.calendarCheck : LucideIcons.graduationCap, size: 16, color: Colors.white),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                isSiteVisit ? 'Schedule Booking' : 'Admission Applications',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.4),
              ),
              const SizedBox(height: 2),
              Text(subtitle,
                  maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            ],
          ),
        ),
        const SizedBox(width: 8),
        // The public booking page — used to live in the sidebar as "Schedule".
        Btn.icon(
          icon: LucideIcons.calendarDays,
          variant: BtnVariant.outline,
          tooltip: 'Open the public booking page',
          onPressed: onSchedule,
        ),
        if (onAdd != null) ...[
          const SizedBox(width: 8),
          Btn.icon(icon: LucideIcons.plus, variant: BtnVariant.brand, tooltip: 'Add Visit', onPressed: onAdd),
        ],
      ],
    );
  }
}

// Compact card; tap to open full details.
class _LeadCard extends StatelessWidget {
  const _LeadCard({required this.lead, required this.isSiteVisit, required this.onTap, required this.onEdit});
  final Booking lead;
  final bool isSiteVisit;
  final VoidCallback onTap;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final what = lead.project.isNotEmpty ? lead.project : (lead.course.isNotEmpty ? lead.course : '—');
    return Material(
      color: c.card,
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
            Expanded(
              child: InkWell(
                onTap: onTap,
                borderRadius: BorderRadius.circular(Radii.md),
                child: Row(
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(color: c.muted, shape: BoxShape.circle),
                      child: Icon(LucideIcons.user, size: 16, color: c.mutedForeground),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(lead.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                              ),
                              const SizedBox(width: 8),
                              Text(bookingDate(lead.createdAt),
                                  style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '$what${lead.phone.isNotEmpty ? ' · ${lead.phone}' : ''}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, color: c.mutedForeground),
                          ),
                        ],
                      ),
                    ),
                    if (!isSiteVisit) ...[
                      const SizedBox(width: 8),
                      Icon(LucideIcons.chevronRight, size: 16, color: c.mutedForeground),
                    ],
                  ],
                ),
              ),
            ),
            if (isSiteVisit) ...[
              const SizedBox(width: 8),
              StatusBadge(status: lead.status),
              const SizedBox(width: 8),
              Semantics(
                label: 'Edit booking for ${lead.name}',
                button: true,
                child: InkWell(
                  onTap: onEdit,
                  borderRadius: BorderRadius.circular(Radii.md),
                  child: Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(Radii.md),
                      border: Border.all(color: c.border),
                    ),
                    child: Icon(LucideIcons.squarePen, size: 14, color: c.mutedForeground),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

const _statusOptions = ['Pending', 'Completed'];

/// The add / edit booking form inside the sheet.
class _VisitForm extends StatefulWidget {
  const _VisitForm({required this.editing, required this.projects, required this.onSave});
  final Booking? editing;
  final List<String> projects;

  /// Throws the error text on failure.
  final Future<void> Function(Map<String, dynamic> payload) onSave;

  @override
  State<_VisitForm> createState() => _VisitFormState();
}

class _VisitFormState extends State<_VisitForm> {
  late final _name = TextEditingController(text: widget.editing?.name ?? '');
  late final _phone = TextEditingController(text: widget.editing?.phone ?? '');
  late final _projectText = TextEditingController(text: widget.editing?.project ?? '');
  late String _project = widget.editing?.project ?? '';
  late String _visitDate = widget.editing?.visitDate ?? ''; // "YYYY-MM-DD"
  late String _visitTime = toTimeInput(widget.editing?.visitTime); // "HH:mm"
  late String _status = widget.editing?.completed == true ? 'Completed' : 'Pending';
  bool _saving = false;
  String _saveError = '';

  bool get _isEdit => widget.editing != null;

  @override
  void initState() {
    super.initState();
    // The submit button enables once name and mobile are filled.
    _name.addListener(_rebuild);
    _phone.addListener(_rebuild);
  }

  void _rebuild() => setState(() {});

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _projectText.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: parseIsoDay(_visitDate) ?? now,
      firstDate: DateTime(now.year - 5),
      lastDate: DateTime(now.year + 5),
    );
    if (picked != null) setState(() => _visitDate = isoDay(picked));
  }

  Future<void> _pickTime() async {
    final parts = _visitTime.split(':');
    final initial = parts.length == 2
        ? TimeOfDay(hour: int.tryParse(parts[0]) ?? 10, minute: int.tryParse(parts[1]) ?? 0)
        : TimeOfDay.now();
    final picked = await showTimePicker(context: context, initialTime: initial);
    if (picked != null) {
      setState(() => _visitTime =
          '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}');
    }
  }

  Future<void> _submit() async {
    setState(() => _saveError = '');
    final name = _name.text.trim();
    final ok = await confirmYesNo(
      context,
      title: _isEdit ? 'Are you sure to update?' : 'Are you sure to add this visit?',
      message: _isEdit
          ? "This will permanently update this booking's details."
          : 'This will add a new site visit for ${name.isNotEmpty ? name : 'this visitor'}.',
      yesLabel: _isEdit ? 'Yes, update' : 'Yes, add',
    );
    if (!ok || !mounted) return;

    setState(() => _saving = true);
    try {
      await widget.onSave({
        'name': name,
        'phone': _phone.text.trim(),
        'project': (widget.projects.isNotEmpty ? _project : _projectText.text).trim(),
        'visit_date': _visitDate,
        'visit_time': fromTimeInput(_visitTime),
        'status': _status,
      });
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _saveError = e is String ? e : 'Something went wrong');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    // Keep any legacy/unknown project value selectable instead of silently dropping it.
    final projectOptions = widget.projects.contains(_project) || _project.isEmpty
        ? widget.projects
        : [_project, ...widget.projects];
    final canSubmit = !_saving && _name.text.trim().isNotEmpty && _phone.text.trim().isNotEmpty;

    Widget labelled(String label, IconData icon, Widget child) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [Caption(label, icon: icon), const SizedBox(height: 6), child],
        );

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 12, 20, 16 + MediaQuery.of(context).padding.bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: labelled('Name', LucideIcons.user, AppInput(controller: _name, hint: 'Visitor name'))),
              const SizedBox(width: 12),
              Expanded(
                child: labelled(
                  'Mobile',
                  LucideIcons.phone,
                  AppInput(controller: _phone, hint: 'Contact number', keyboardType: TextInputType.phone),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          labelled(
            'Project',
            LucideIcons.building2,
            widget.projects.isNotEmpty
                ? AppSelect<String>(
                    value: _project,
                    items: [('', 'Select a project'), for (final p in projectOptions) (p, p)],
                    onChanged: (v) => setState(() => _project = v ?? ''),
                  )
                // No project list configured for this tenant yet, so the name
                // is typed in rather than picked from an empty dropdown.
                : AppInput(controller: _projectText, hint: 'Project name'),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: labelled(
                  'Visit Date',
                  LucideIcons.calendarDays,
                  PickerInput(
                    value: _visitDate.isEmpty ? '' : bookingDate(_visitDate),
                    placeholder: 'dd/mm/yyyy',
                    icon: LucideIcons.calendarDays,
                    onTap: _pickDate,
                    onClear: () => setState(() => _visitDate = ''),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: labelled(
                  'Visit Time',
                  LucideIcons.clock,
                  PickerInput(
                    value: fromTimeInput(_visitTime),
                    placeholder: '--:-- --',
                    icon: LucideIcons.clock,
                    onTap: _pickTime,
                    onClear: () => setState(() => _visitTime = ''),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          // Status is the field an admin comes back to change.
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: c.muted.withValues(alpha: 0.3),
              borderRadius: BorderRadius.circular(Radii.lg),
              border: Border.all(color: c.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Caption('Visit Status', icon: LucideIcons.circleCheck),
                const SizedBox(height: 6),
                AppSelect<String>(
                  value: _status,
                  items: [for (final o in _statusOptions) (o, o)],
                  onChanged: (v) => setState(() => _status = v ?? 'Pending'),
                ),
                const SizedBox(height: 6),
                Text(
                  _status == 'Completed' ? 'This visit has already taken place.' : 'This visit has not happened yet.',
                  style: TextStyle(
                    fontSize: 10,
                    height: 1.3,
                    // Completed is coloured so a done visit reads at a glance.
                    color: _status == 'Completed'
                        ? (dark ? Brand.emerald400 : Brand.emerald600)
                        : c.mutedForeground,
                  ),
                ),
              ],
            ),
          ),
          if (_saveError.isNotEmpty) ...[const SizedBox(height: 14), ErrorBanner(_saveError, dense: true)],
          const SizedBox(height: 14),
          Divider(height: 1, color: c.border),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Btn(
                  label: 'Cancel',
                  variant: BtnVariant.outline,
                  expand: true,
                  onPressed: _saving ? null : () => Navigator.of(context).pop(),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Btn(
                  label: _isEdit ? 'Save Changes' : 'Add Visit',
                  variant: BtnVariant.brand,
                  expand: true,
                  loading: _saving,
                  onPressed: canSubmit ? _submit : null,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
