import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/api/api_client.dart';
import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../widgets/leads_widgets.dart';

// pages/AppointmentSetting.tsx — rendered on /leads for medical tenants. One
// chamber, the weekdays the doctor sits and one or more time ranges; set once,
// it repeats every week (backend: /api/schedule/settings).

const _brand = Color(0xFF10B981);

class _SlotSetting {
  _SlotSetting.fromJson(Map<String, dynamic> j)
      : id = '${j['_id']}',
        chamber = '${j['chamber'] ?? ''}',
        date = '${j['date'] ?? ''}',
        weekday = (j['weekday'] as num?)?.toInt(),
        startTime = '${j['startTime'] ?? ''}',
        endTime = '${j['endTime'] ?? ''}',
        slotMinutes = (j['slotMinutes'] as num?)?.toInt() ?? 30;

  final String id, chamber, date, startTime, endTime;
  final int? weekday; // 0=Sun .. 6=Sat for a weekly recurring block
  final int slotMinutes;
}

const _intervals = [10, 15, 20, 30, 45, 60];

// 0=Sun .. 6=Sat — the chip row starts on Saturday (common clinic week here).
const _weekdays = [
  (v: 6, short: 'Sat', long: 'Saturday'),
  (v: 0, short: 'Sun', long: 'Sunday'),
  (v: 1, short: 'Mon', long: 'Monday'),
  (v: 2, short: 'Tue', long: 'Tuesday'),
  (v: 3, short: 'Wed', long: 'Wednesday'),
  (v: 4, short: 'Thu', long: 'Thursday'),
  (v: 5, short: 'Fri', long: 'Friday'),
];

String _weekdayLong(int v) => _weekdays.where((d) => d.v == v).firstOrNull?.long ?? '';

int _toMinutes(String t) {
  final p = t.split(':');
  final h = int.tryParse(p.isNotEmpty ? p[0] : '') ?? 0;
  final m = int.tryParse(p.length > 1 ? p[1] : '') ?? 0;
  return h * 60 + m;
}

int _slotCount(_SlotSetting s) {
  final span = _toMinutes(s.endTime) - _toMinutes(s.startTime);
  final step = s.slotMinutes > 0 ? s.slotMinutes : 30;
  return span > 0 ? span ~/ step : 0;
}

String _fmtTime(String t) {
  final mins = _toMinutes(t);
  final h = mins ~/ 60, m = mins % 60;
  final ampm = h >= 12 ? 'PM' : 'AM';
  return '${h % 12 == 0 ? 12 : h % 12}:${'$m'.padLeft(2, '0')} $ampm';
}

String _fmtDate(String d) {
  if (d.isEmpty) return '';
  final p = d.split('-').map(int.tryParse).toList();
  if (p.length < 3 || p.contains(null)) return d;
  return DateFormat('EEE, d MMM yyyy').format(DateTime(p[0]!, p[1]!, p[2]!));
}

// The weekday name (recurring) or the date (one-off).
String _blockLabel(_SlotSetting s) =>
    s.weekday != null ? '${_weekdayLong(s.weekday!)} · every week' : _fmtDate(s.date);

String _hhmm(TimeOfDay t) => '${'${t.hour}'.padLeft(2, '0')}:${'${t.minute}'.padLeft(2, '0')}';

// A new range starts at 10:00–13:00, as the web's emptyRange().
class _Range {
  String startTime = '10:00', endTime = '13:00';
}

class AppointmentSettingScreen extends ConsumerStatefulWidget {
  const AppointmentSettingScreen({super.key});

  @override
  ConsumerState<AppointmentSettingScreen> createState() => _AppointmentSettingScreenState();
}

class _AppointmentSettingScreenState extends ConsumerState<AppointmentSettingScreen> {
  List<_SlotSetting> _settings = [];
  bool _loading = true;
  bool _saving = false;
  String _error = '';

  final _chamber = TextEditingController();
  int _slotMinutes = 30;
  List<int> _selectedDays = [];
  List<_Range> _ranges = [_Range()];

  @override
  void initState() {
    super.initState();
    _fetchSettings();
  }

  @override
  void dispose() {
    _chamber.dispose();
    super.dispose();
  }

  // Total bookable slots across all ranges (overlaps de-duped by the backend).
  int get _totalSlots => _ranges.fold(0, (sum, r) {
        final span = _toMinutes(r.endTime) - _toMinutes(r.startTime);
        return sum + (span > 0 ? span ~/ _slotMinutes : 0);
      });

  Future<void> _fetchSettings() async {
    setState(() => _loading = true);
    try {
      final res = await ref.read(apiProvider).dio.get('/api/schedule/settings');
      final list = res.data is List ? res.data as List : const [];
      if (mounted) {
        setState(() => _settings = [
              for (final s in list)
                if (s is Map<String, dynamic>) _SlotSetting.fromJson(s)
            ]);
      }
    } catch (_) {
      if (mounted) showToast(context, 'Failed to load settings', error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleAdd() async {
    FocusScope.of(context).unfocus();
    setState(() => _error = '');
    if (_chamber.text.trim().isEmpty || _selectedDays.isEmpty) {
      setState(() => _error = 'Please fill chamber and pick at least one weekday.');
      return;
    }
    if (_ranges.any((r) => _toMinutes(r.endTime) <= _toMinutes(r.startTime))) {
      setState(() => _error = 'Each end time must be after its start time.');
      return;
    }
    setState(() => _saving = true);
    try {
      await ref.read(apiProvider).dio.post('/api/schedule/settings', data: {
        'chamber': _chamber.text,
        'slotMinutes': _slotMinutes,
        'weekdays': _selectedDays,
        'ranges': [
          for (final r in _ranges) {'startTime': r.startTime, 'endTime': r.endTime}
        ],
      });
      if (!mounted) return;
      showToast(context, 'Weekly availability saved');
      _chamber.clear();
      setState(() {
        _selectedDays = [];
        _ranges = [_Range()];
      });
      _fetchSettings();
    } catch (e) {
      if (mounted) setState(() => _error = ApiClient.messageOf(e, failed: 'Failed to add setting'));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _handleDelete(String id) async {
    try {
      await ref.read(apiProvider).dio.delete('/api/schedule/settings/$id');
      if (!mounted) return;
      setState(() => _settings = _settings.where((s) => s.id != id).toList());
      showToast(context, 'Slot removed');
    } catch (_) {
      if (mounted) showToast(context, 'Failed to remove slot', error: true);
    }
  }

  Future<void> _pickTime(_Range r, bool start) async {
    final cur = _toMinutes(start ? r.startTime : r.endTime);
    final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: cur ~/ 60, minute: cur % 60));
    if (t == null) return;
    setState(() => start ? r.startTime = _hhmm(t) : r.endTime = _hhmm(t));
  }

  @override
  Widget build(BuildContext context) {
    // Group by chamber, the same weekday's ranges together.
    int order(_SlotSetting s) {
      if (s.weekday == null) return 99;
      final i = _weekdays.indexWhere((d) => d.v == s.weekday);
      return i == -1 ? 99 : i;
    }

    final byChamber = <String, List<_SlotSetting>>{};
    for (final s in _settings) {
      (byChamber[s.chamber] ??= []).add(s);
    }
    for (final list in byChamber.values) {
      list.sort((a, b) {
        final o = order(a) - order(b);
        return o != 0 ? o : _toMinutes(a.startTime) - _toMinutes(b.startTime);
      });
    }

    return PageBody(
      onRefresh: _fetchSettings,
      children: [
        _hero(byChamber.length),
        const SizedBox(height: 24),
        _form(),
        const SizedBox(height: 24),
        _configured(byChamber),
      ],
    );
  }

  Widget _hero(int chamberCount) {
    final totalConfigured = _settings.fold<int>(0, (sum, s) => sum + _slotCount(s));
    return Container(
      padding: const EdgeInsets.all(20),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.xl),
        gradient: Brand.gradientPrimary,
        boxShadow: const [BoxShadow(color: Color(0x33062127), blurRadius: 15, offset: Offset(0, 10))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(Radii.xl),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
                ),
                child: const Icon(LucideIcons.stethoscope, size: 24, color: Colors.white),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Appointment Setting',
                        style: TextStyle(
                            fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: Colors.white)),
                    const SizedBox(height: 2),
                    Text('Set the chamber, weekly days & time slots. Set once — it repeats every week.',
                        style: TextStyle(fontSize: 14, color: Colors.white.withValues(alpha: 0.7))),
                  ],
                ),
              ),
            ],
          ),
          if (!_loading && _settings.isNotEmpty) ...[
            const SizedBox(height: 20),
            Row(
              children: [
                for (final (i, s) in [
                  ('Chambers', chamberCount, LucideIcons.building2),
                  ('Configured blocks', _settings.length, LucideIcons.calendarDays),
                  ('Weekly slots', totalConfigured, LucideIcons.clock),
                ].indexed) ...[
                  if (i > 0) const SizedBox(width: 12),
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(Radii.lg),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(s.$3, size: 14, color: Colors.white.withValues(alpha: 0.7)),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text(s.$1,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w500,
                                        color: Colors.white.withValues(alpha: 0.7))),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text('${s.$2}',
                              style: const TextStyle(
                                fontSize: 24,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                                fontFeatures: [FontFeature.tabularFigures()],
                              )),
                        ],
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _label(IconData icon, String text) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(
          children: [
            Icon(icon, size: 14, color: _brand),
            const SizedBox(width: 6),
            Expanded(
              child: Text(text,
                  style: TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w600, color: context.colors.mutedForeground)),
            ),
          ],
        ),
      );

  Widget _form() {
    final c = context.colors;
    final total = _totalSlots;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Add availability', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
          const SizedBox(height: 20),

          _label(LucideIcons.building2, 'Chamber / Clinic'),
          AppInput(controller: _chamber, hint: 'e.g. Apollo Clinic, Salt Lake'),
          const SizedBox(height: 16),

          _label(LucideIcons.calendarDays, 'Days the doctor sits (repeats weekly)'),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final d in _weekdays)
                _DayChip(
                  label: d.short,
                  on: _selectedDays.contains(d.v),
                  onTap: () => setState(() => _selectedDays = _selectedDays.contains(d.v)
                      ? _selectedDays.where((w) => w != d.v).toList()
                      : [..._selectedDays, d.v]),
                ),
            ],
          ),
          const SizedBox(height: 16),

          _label(LucideIcons.clock, 'Slot length'),
          SizedBox(
            width: 220,
            child: AppSelect<int>(
              value: _slotMinutes,
              items: [for (final m in _intervals) (m, '$m minutes')],
              onChanged: (v) => setState(() => _slotMinutes = v ?? 30),
            ),
          ),
          const SizedBox(height: 16),

          _label(LucideIcons.clock, 'Time ranges'),
          for (final (i, r) in _ranges.indexed) ...[
            if (i > 0) const SizedBox(height: 8),
            Row(
              children: [
                Expanded(child: _TimeBox(value: _fmtTime(r.startTime), onTap: () => _pickTime(r, true))),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Text('to', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                ),
                Expanded(child: _TimeBox(value: _fmtTime(r.endTime), onTap: () => _pickTime(r, false))),
                const SizedBox(width: 4),
                Opacity(
                  opacity: _ranges.length == 1 ? 0.3 : 1,
                  child: IconButton(
                    tooltip: 'Remove time range',
                    onPressed: _ranges.length == 1
                        ? null
                        : () => setState(() => _ranges = [..._ranges]..removeAt(i)),
                    icon: Icon(LucideIcons.trash2, size: 16, color: c.mutedForeground),
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 10),
          GestureDetector(
            onTap: () => setState(() => _ranges = [..._ranges, _Range()]),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.plus, size: 14, color: _brand),
                SizedBox(width: 6),
                Text('Add another time range',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: _brand)),
              ],
            ),
          ),

          // Live preview of total slots per day across all ranges.
          if (total > 0) ...[
            const SizedBox(height: 12),
            Text.rich(TextSpan(
              style: TextStyle(fontSize: 12, color: c.mutedForeground),
              children: [
                const TextSpan(text: 'Creates '),
                TextSpan(
                    text: '$total slots', style: const TextStyle(fontWeight: FontWeight.w600, color: _brand)),
                TextSpan(text: ' of $_slotMinutes min each'),
                if (_ranges.length > 1) TextSpan(text: ' across ${_ranges.length} time ranges'),
                if (_selectedDays.isNotEmpty)
                  TextSpan(
                      text: ', every ${_selectedDays.length > 1 ? '${_selectedDays.length} selected days' : _weekdayLong(_selectedDays.first)}'),
                const TextSpan(text: '.'),
              ],
            )),
          ],

          if (_error.isNotEmpty) ...[
            const SizedBox(height: 12),
            Row(
              children: [
                const Icon(LucideIcons.circleAlert, size: 14, color: Tw.red500),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(_error,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Tw.red500)),
                ),
              ],
            ),
          ],
          const SizedBox(height: 20),
          Btn(
            label: _saving ? 'Saving…' : 'Save weekly availability',
            icon: LucideIcons.plus,
            variant: BtnVariant.emerald,
            expand: true,
            onPressed: _saving ? null : _handleAdd,
          ),
        ],
      ),
    );
  }

  Widget _configured(Map<String, List<_SlotSetting>> byChamber) {
    final c = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(LucideIcons.calendarDays, size: 16, color: c.mutedForeground),
            const SizedBox(width: 8),
            Text('CONFIGURED AVAILABILITY',
                style: TextStyle(
                    fontSize: 14, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: c.mutedForeground)),
          ],
        ),
        const SizedBox(height: 16),
        if (_loading)
          for (var i = 0; i < 2; i++) ...[
            Container(
              height: 112,
              decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(Radii.xl)),
            ),
            const SizedBox(height: 12),
          ]
        else if (_settings.isEmpty)
          _emptyCard()
        else
          for (final e in byChamber.entries) ...[
            _chamberCard(e.key, e.value),
            const SizedBox(height: 16),
          ],
      ],
    );
  }

  Widget _emptyCard() {
    final c = context.colors;
    return CustomPaint(
      painter: _DashedBorder(color: c.border, radius: Radii.xl),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(48),
        decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(Radii.xl)),
        child: Column(
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(Radii.xl),
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: isDark(context)
                      ? const [Color(0x33064E3B), Color(0x331E3A8A)]
                      : const [Tw.emerald50, Color(0xFFEFF6FF)],
                ),
              ),
              child: const Icon(LucideIcons.calendarDays, size: 32, color: Tw.emerald500),
            ),
            const SizedBox(height: 12),
            Text('No availability set yet. Add a chamber & time above.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.mutedForeground)),
          ],
        ),
      ),
    );
  }

  Widget _chamberCard(String chamber, List<_SlotSetting> list) {
    final c = context.colors;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: c.muted.withValues(alpha: 0.3),
              border: Border(bottom: BorderSide(color: c.border)),
            ),
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(Radii.md),
                    gradient: const LinearGradient(colors: [Color(0xFF3B82F6), Color(0xFF60A5FA)]),
                  ),
                  child: const Icon(LucideIcons.building2, size: 16, color: Colors.white),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(chamber, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(999)),
                  child: Text('${list.length} block${list.length != 1 ? 's' : ''}',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: c.mutedForeground)),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                for (final (i, s) in list.indexed) ...[
                  if (i > 0) const SizedBox(height: 8),
                  _blockRow(s),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _blockRow(_SlotSetting s) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 6, 12),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.border),
      ),
      child: Row(
        children: [
          Expanded(
            child: Wrap(
              spacing: 20,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(LucideIcons.calendarDays, size: 16, color: c.mutedForeground),
                    const SizedBox(width: 6),
                    Text(_blockLabel(s), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                  ],
                ),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(LucideIcons.clock, size: 16, color: c.mutedForeground),
                    const SizedBox(width: 6),
                    Text('${_fmtTime(s.startTime)} – ${_fmtTime(s.endTime)}',
                        style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                  decoration: BoxDecoration(
                    color: _brand.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text('${_slotCount(s)} slots × ${s.slotMinutes}m',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: _brand)),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Delete slot setting',
            onPressed: () => _handleDelete(s.id),
            icon: Icon(LucideIcons.trash2, size: 16, color: c.mutedForeground),
          ),
        ],
      ),
    );
  }
}

class _DayChip extends StatelessWidget {
  const _DayChip({required this.label, required this.on, required this.onTap});
  final String label;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          decoration: BoxDecoration(
            gradient: on ? const LinearGradient(colors: [Color(0xFF10B981), Color(0xFF34D399)]) : null,
            borderRadius: BorderRadius.circular(Radii.md),
            border: Border.all(color: on ? Colors.transparent : context.colors.border),
          ),
          child: Text(label,
              style: TextStyle(
                  fontSize: 12, fontWeight: FontWeight.w600, color: on ? Colors.white : context.colors.foreground)),
        ),
      );
}

/// The web's <input type="time">: shows the time, opens the picker on tap.
class _TimeBox extends StatelessWidget {
  const _TimeBox({required this.value, required this.onTap});
  final String value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 42,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        decoration: BoxDecoration(
          color: c.background,
          borderRadius: BorderRadius.circular(Radii.md),
          border: Border.all(color: c.input),
        ),
        child: Row(
          children: [
            Expanded(child: Text(value, style: const TextStyle(fontSize: 14))),
            Icon(LucideIcons.clock, size: 14, color: c.mutedForeground),
          ],
        ),
      ),
    );
  }
}

/// border-dashed for the empty state.
class _DashedBorder extends CustomPainter {
  _DashedBorder({required this.color, required this.radius});
  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final path = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(radius)));
    for (final m in path.computeMetrics()) {
      for (double d = 0; d < m.length; d += 9) {
        canvas.drawPath(m.extractPath(d, d + 5), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorder old) => old.color != color;
}
