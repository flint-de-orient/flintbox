import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../data/dashboard_data.dart';
import '../widgets/viz.dart';

// pages/DoctorDashboard.tsx — the clinic's appointments overview: a hero with
// the greeting, four stat cards, and day-wise / chamber-wise breakdowns.

String _pad2(int n) => n.toString().padLeft(2, '0');

/// Count items grouped by a key, skipping empty keys (insertion order kept).
List<MapEntry<String, int>> _tally(List<Booking> items, String? Function(Booking) keyFn) {
  final m = <String, int>{};
  for (final it in items) {
    final k = keyFn(it);
    if (k == null || k.isEmpty) continue;
    m[k] = (m[k] ?? 0) + 1;
  }
  return m.entries.toList();
}

/// "2026-06-25" → "Thu, 25 Jun 2026"
String _formatDay(String d) {
  final p = d.split('-').map(int.tryParse).toList();
  if (p.length < 3 || p.any((x) => x == null || x == 0)) return d;
  return DateFormat('EEE, dd MMM yyyy', 'en_IN').format(DateTime(p[0]!, p[1]!, p[2]!));
}

String _greeting() {
  final h = DateTime.now().hour;
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

LinearGradient _diag(Color from, Color to) =>
    LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [from, to]);

class DoctorDashboardScreen extends ConsumerWidget {
  const DoctorDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final async = ref.watch(doctorBookingsProvider);
    final loading = async.isLoading && !async.hasValue;
    final leads = async.valueOrNull ?? const <Booking>[];

    final now = DateTime.now();
    final todayStr = '${now.year}-${_pad2(now.month)}-${_pad2(now.day)}';

    final total = leads.length;
    final todayCount = leads.where((l) => l.visitDate == todayStr).length;
    final upcoming = leads.where((l) => l.visitDate != null && l.visitDate!.compareTo(todayStr) >= 0).length;
    final chambers = leads.map((l) => l.chamber).whereType<String>().toSet().length;

    // Day-wise — soonest first.
    final byDay = (_tally(leads, (l) => l.visitDate)..sort((a, b) => a.key.compareTo(b.key)))
        .map((e) => (label: _formatDay(e.key), value: e.value))
        .toList();
    // Chamber-wise — busiest first.
    final byChamber = (_tally(leads, (l) => l.chamber)..sort((a, b) => b.value.compareTo(a.value)))
        .map((e) => (label: e.key, value: e.value))
        .toList();

    final stats = [
      (label: 'Total Appointments', value: total, icon: LucideIcons.calendarCheck, from: const Color(0xFF062127), to: const Color(0xFF0D6270), hint: 'All-time bookings'),
      (label: 'Today', value: todayCount, icon: LucideIcons.sun, from: const Color(0xFF10B981), to: const Color(0xFF34D399), hint: 'Scheduled for today'),
      (label: 'Upcoming', value: upcoming, icon: LucideIcons.calendarDays, from: const Color(0xFF3B82F6), to: const Color(0xFF60A5FA), hint: 'Today & beyond'),
      (label: 'Active Chambers', value: chambers, icon: LucideIcons.building2, from: const Color(0xFFF59E0B), to: const Color(0xFFFBBF24), hint: 'With bookings'),
    ];

    return PageBody(
      onRefresh: () async {
        ref.invalidate(doctorBookingsProvider);
        await ref.read(doctorBookingsProvider.future);
      },
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      children: [
        _Hero(now: now),
        const SizedBox(height: 20),
        LayoutBuilder(builder: (context, box) {
          final w = (box.maxWidth - 12) / 2;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final s in stats)
                SizedBox(
                  width: w,
                  child: DashCard(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 44,
                            height: 44,
                            decoration: BoxDecoration(
                              gradient: _diag(s.from, s.to),
                              borderRadius: BorderRadius.circular(Radii.lg),
                              boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))],
                            ),
                            child: Icon(s.icon, size: 20, color: Colors.white),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            loading ? '—' : fmtInt(s.value),
                            style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w700,
                              letterSpacing: -0.6,
                              height: 1.1,
                              fontFeatures: tabular,
                              color: loading ? c.mutedForeground.withValues(alpha: 0.4) : c.foreground,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(s.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
                          const SizedBox(height: 2),
                          Text(s.hint, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          );
        }),
        const SizedBox(height: 20),
        _Breakdown(
          title: 'Appointments by Day',
          icon: LucideIcons.calendarDays,
          from: const Color(0xFF10B981),
          to: const Color(0xFF34D399),
          countIcon: LucideIcons.trendingUp,
          countLabel: '${byDay.length} day${byDay.length != 1 ? 's' : ''}',
          loading: loading,
          rows: byDay,
          emptyIcon: LucideIcons.clock,
          barFrom: const Color(0xFF059669),
          barTo: const Color(0xFF34D399),
          unit: 'days',
        ),
        const SizedBox(height: 20),
        _Breakdown(
          title: 'Appointments by Chamber',
          icon: LucideIcons.building2,
          from: const Color(0xFF3B82F6),
          to: const Color(0xFF60A5FA),
          countIcon: LucideIcons.users,
          countLabel: '${byChamber.length} chamber${byChamber.length != 1 ? 's' : ''}',
          loading: loading,
          rows: byChamber,
          emptyIcon: LucideIcons.activity,
          barFrom: const Color(0xFF2563EB),
          barTo: const Color(0xFF60A5FA),
          unit: 'chambers',
        ),
      ],
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.now});
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    Widget glow(Color color, double size) => Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
          ),
        );

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        gradient: _diag(const Color(0xFF062127), const Color(0xFF0D6270)),
        borderRadius: BorderRadius.circular(Radii.xl),
        boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 15, offset: Offset(0, 8))],
      ),
      child: Stack(
        children: [
          // Decorative glow blobs.
          Positioned(right: -64, top: -64, child: glow(const Color(0x3334D399), 224)),
          Positioned(right: 96, bottom: -80, child: glow(const Color(0x2660A5FA), 176)),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(LucideIcons.sparkles, size: 12, color: Color(0xFFD1FAE5)),
                      const SizedBox(width: 6),
                      Text(
                        DateFormat('EEEE, d MMMM', 'en_IN').format(now),
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: Color(0xFFD1FAE5)),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Text('${_greeting()} 👋',
                    style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: Colors.white)),
                const SizedBox(height: 6),
                Text("Here's an overview of your appointments by day and chamber.",
                    style: TextStyle(fontSize: 14, color: Colors.white.withValues(alpha: 0.7))),
                const SizedBox(height: 20),
                Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(Radii.lg),
                  elevation: 3,
                  shadowColor: Colors.black26,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(Radii.lg),
                    onTap: () => context.go('/schedule-leads'),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text('View bookings',
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Brand.primary)),
                          SizedBox(width: 8),
                          Icon(LucideIcons.arrowRight, size: 16, color: Brand.primary),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

typedef _Row = ({String label, int value});

class _Breakdown extends StatelessWidget {
  const _Breakdown({
    required this.title,
    required this.icon,
    required this.from,
    required this.to,
    required this.countIcon,
    required this.countLabel,
    required this.loading,
    required this.rows,
    required this.emptyIcon,
    required this.barFrom,
    required this.barTo,
    required this.unit,
  });

  final String title, countLabel, unit;
  final IconData icon, countIcon, emptyIcon;
  final Color from, to, barFrom, barTo;
  final bool loading;
  final List<_Row> rows;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return DashCard(
      clip: true,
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
                  decoration: BoxDecoration(gradient: _diag(from, to), borderRadius: BorderRadius.circular(Radii.md)),
                  child: Icon(icon, size: 16, color: Colors.white),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: c.foreground)),
                ),
                if (!loading && rows.isNotEmpty) ...[
                  Icon(countIcon, size: 14, color: c.mutedForeground),
                  const SizedBox(width: 4),
                  Text(countLabel, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.mutedForeground)),
                ],
              ],
            ),
          ),
          if (loading)
            const _SkeletonRows()
          else if (rows.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 48),
              child: Column(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: c.muted, shape: BoxShape.circle),
                    child: Icon(emptyIcon, size: 24, color: c.mutedForeground.withValues(alpha: 0.5)),
                  ),
                  const SizedBox(height: 12),
                  Text('No appointments scheduled yet.', style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                ],
              ),
            )
          else
            _BarList(rows: rows, from: barFrom, to: barTo, unit: unit),
        ],
      ),
    );
  }
}

// Rank · label · gradient bar · count. Collapses to [collapseAt] rows with a
// "View all" toggle when there are more.
class _BarList extends StatefulWidget {
  const _BarList({required this.rows, required this.from, required this.to, required this.unit});
  final List<_Row> rows;
  final Color from, to;
  final String unit;
  static const collapseAt = 5;

  @override
  State<_BarList> createState() => _BarListState();
}

class _BarListState extends State<_BarList> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final rows = widget.rows;
    final max = rows.fold<int>(1, (m, r) => r.value > m ? r.value : m);
    final hasMore = rows.length > _BarList.collapseAt;
    final shown = _expanded || !hasMore ? rows : rows.take(_BarList.collapseAt).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < shown.length; i++) ...[
          if (i > 0) Divider(height: 1, thickness: 1, color: c.border.withValues(alpha: 0.7)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      width: 20,
                      height: 20,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        gradient: _diag(widget.from, widget.to),
                        borderRadius: BorderRadius.circular(Radii.sm),
                      ),
                      child: Text('${i + 1}',
                          style: const TextStyle(
                              fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white, fontFeatures: tabular)),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(shown[i].label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground)),
                    ),
                    const SizedBox(width: 12),
                    Text('${shown[i].value}',
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: c.foreground, fontFeatures: tabular)),
                  ],
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    height: 8,
                    color: c.muted,
                    alignment: Alignment.centerLeft,
                    child: TweenAnimationBuilder<double>(
                      tween: Tween(begin: 0, end: shown[i].value / max),
                      duration: const Duration(milliseconds: 700),
                      curve: Curves.easeOut,
                      builder: (_, f, __) => FractionallySizedBox(
                        widthFactor: f,
                        child: Container(
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(999),
                            gradient: LinearGradient(colors: [widget.from, widget.to]),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
        if (hasMore)
          InkWell(
            onTap: () => setState(() => _expanded = !_expanded),
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 12),
              decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(_expanded ? 'Show less' : 'View all ${rows.length} ${widget.unit}',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.mutedForeground)),
                  const SizedBox(width: 6),
                  AnimatedRotation(
                    turns: _expanded ? 0.5 : 0,
                    duration: const Duration(milliseconds: 150),
                    child: Icon(LucideIcons.chevronDown, size: 14, color: c.mutedForeground),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

// Loading skeleton rows for the breakdown cards.
class _SkeletonRows extends StatefulWidget {
  const _SkeletonRows();

  @override
  State<_SkeletonRows> createState() => _SkeletonRowsState();
}

class _SkeletonRowsState extends State<_SkeletonRows> with SingleTickerProviderStateMixin {
  late final _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000))
    ..repeat(reverse: true);

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    Widget block(double? w, double h, double r) => Container(
          width: w,
          height: h,
          decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(r)),
        );
    return FadeTransition(
      opacity: Tween(begin: 1.0, end: 0.5).animate(_pulse),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            for (var i = 0; i < 4; i++) ...[
              if (i > 0) const SizedBox(height: 16),
              Row(children: [block(128, 14, 4), const Spacer(), block(24, 14, 4)]),
              const SizedBox(height: 8),
              block(double.infinity, 8, 999),
            ],
          ],
        ),
      ),
    );
  }
}
