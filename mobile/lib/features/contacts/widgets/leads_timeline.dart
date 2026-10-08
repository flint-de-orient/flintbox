import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/tenant_conversion.dart';

/// components/LeadsTimeline.tsx (the Dashboard's lead history), with fl_chart
/// in place of recharts: leads per period stacked by temperature, conversions
/// on their own line chart, and the share of leads by source as a ring.
///
/// Usage: `const LeadsTimeline()` anywhere in a scrolling page.

// Rolling ranges, and the groupings each may be shown at.
const _ranges = [
  ('month', 'This month', ['day']),
  ('6m', '6 months', ['month']),
  ('12m', '1 year', ['month', 'quarter']),
];

// Earlier years are picked by name, so a whole year reads Jan–Dec on its own.
const _yearsBack = 3;
final _pastYears = [for (var i = 0; i < _yearsBack; i++) DateTime.now().year - 1 - i];
bool _isYear(String r) => RegExp(r'^\d{4}$').hasMatch(r);
List<String> _groupsFor(String r) =>
    _isYear(r) ? const ['month', 'quarter'] : (_ranges.where((x) => x.$1 == r).firstOrNull?.$3 ?? const ['month']);

const _groupLabel = {'day': 'Daily', 'month': 'Monthly', 'quarter': 'Quarterly', 'year': 'Yearly'};

// --viz-* tokens from index.css (.viz-root and .dark .viz-root).
class _Viz {
  _Viz(bool dark)
      : bands = [
          ('COLD', 'Cold', dark ? const Color(0xFF3987E5) : const Color(0xFF2A78D6)),
          ('WARM', 'Warm', dark ? const Color(0xFFC98500) : const Color(0xFFEDA100)),
          ('HOT', 'Hot', dark ? const Color(0xFFCF4444) : const Color(0xFFE34948)),
          ('PRIORITY_HOT', 'Priority hot', dark ? const Color(0xFF9085E9) : const Color(0xFF4A3AA7)),
          ('OTHER', 'Other', dark ? const Color(0xFF6B7280) : const Color(0xFF9CA3AF)),
        ],
        channels = [
          ('whatsapp', 'WhatsApp', dark ? const Color(0xFF17A05A) : const Color(0xFF0E7C42)),
          ('facebook', 'Facebook', dark ? const Color(0xFF3E92F5) : const Color(0xFF1877F2)),
          ('instagram', 'Instagram', dark ? const Color(0xFFCE5C9C) : const Color(0xFFC13584)),
          ('email', 'Email', dark ? const Color(0xFFE96652) : const Color(0xFFF26D5B)),
        ],
        grid = dark ? const Color(0xFF2C2C2A) : const Color(0xFFE6E6E3);

  // Stack order follows the temperature ladder: cold at the baseline up to
  // hottest on top. "Other" holds closed and unscored leads, so a stack always
  // sums to the real lead count.
  final List<(String, String, Color)> bands;
  final List<(String, String, Color)> channels;
  final Color grid;
  Color get hot => bands[2].$3;
}

class _Bucket {
  _Bucket.fromJson(Map<String, dynamic> j)
      : key = '${j['key'] ?? ''}',
        label = '${j['label'] ?? ''}',
        total = _n(j['total']),
        converted = _n(j['converted']),
        counts = {for (final k in _bandKeys) k: _n(j[k])};
  final String key, label;
  final int total, converted;
  final Map<String, int> counts;
}

class _ChannelCount {
  _ChannelCount.fromJson(Map<String, dynamic> j)
      : channel = '${j['channel'] ?? ''}',
        label = '${j['label'] ?? ''}',
        total = _n(j['total']),
        counts = {for (final k in _bandKeys) k: _n(j[k])};
  final String channel, label;
  final int total;
  final Map<String, int> counts;
}

const _bandKeys = ['COLD', 'WARM', 'HOT', 'PRIORITY_HOT', 'OTHER'];
int _n(dynamic v) => (v as num?)?.toInt() ?? 0;
final _fmt = NumberFormat.decimalPattern('en_IN');

class LeadsTimeline extends ConsumerStatefulWidget {
  const LeadsTimeline({super.key});

  @override
  ConsumerState<LeadsTimeline> createState() => _LeadsTimelineState();
}

class _LeadsTimelineState extends ConsumerState<LeadsTimeline> {
  String _range = '12m';
  String _groupBy = 'month';
  bool _loading = true;
  String _error = '';
  bool _asTable = false;
  int _req = 0;

  String? _gotRange;
  List<_Bucket> _buckets = [];
  List<_ChannelCount> _channels = [];
  _Bucket? _totals;

  @override
  void initState() {
    super.initState();
    _fetch();
  }

  void _chooseRange(String key) {
    final allowed = _groupsFor(key);
    setState(() {
      _range = key;
      if (!allowed.contains(_groupBy)) _groupBy = allowed.first;
    });
    _fetch();
  }

  Future<void> _fetch() async {
    final req = ++_req; // a newer request supersedes this one (the web's `cancelled`)
    final range = _range;
    setState(() => _loading = true);
    try {
      final res = await ref
          .read(apiProvider)
          .dio
          .get('/stats/leads-timeline', queryParameters: {'range': range, 'groupBy': _groupBy});
      final d = res.data;
      if (d is! Map || d['buckets'] is! List) throw StateError('Unexpected response');
      if (req != _req || !mounted) return;
      setState(() {
        _gotRange = '${d['range']}';
        _buckets = [for (final b in d['buckets'] as List) _Bucket.fromJson(Map<String, dynamic>.from(b as Map))];
        _channels = d['channels'] is List
            ? [for (final c in d['channels'] as List) _ChannelCount.fromJson(Map<String, dynamic>.from(c as Map))]
            : [];
        _totals = d['totals'] is Map ? _Bucket.fromJson(Map<String, dynamic>.from(d['totals'] as Map)) : null;
        // A server that does not know the range answers with its default. Say
        // so, rather than labelling another period's numbers as the one asked for.
        _error = _gotRange != range
            ? 'This server build does not support the "$range" range yet — showing its default instead. Restart or redeploy the backend.'
            : '';
      });
    } catch (_) {
      if (req == _req && mounted) setState(() => _error = 'Could not load lead history.');
    } finally {
      if (req == _req && mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = _Viz(Theme.of(context).brightness == Brightness.dark);
    final conversion = Conversion.of(ref.watch(authProvider).session);
    final hasData = _buckets.any((b) => b.total > 0);
    final peak = _buckets.fold<int>(0, (m, b) => math.max(m, b.total));
    // While a new slice loads the previous render is held at reduced opacity.
    final dim = _loading && _gotRange != null ? 0.5 : 1.0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _filters(c),
        if (_error.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: const Color(0x1AF59E0B),
              borderRadius: BorderRadius.circular(Radii.lg),
              border: Border.all(color: const Color(0x4DF59E0B)),
            ),
            child: Text(_error,
                style: TextStyle(
                    fontSize: 12,
                    color: Theme.of(context).brightness == Brightness.dark
                        ? const Color(0xFFFBBF24)
                        : const Color(0xFFB45309))),
          ),
        ],
        const SizedBox(height: 16),
        AnimatedOpacity(
          opacity: dim,
          duration: const Duration(milliseconds: 150),
          child: _asTable ? _table(c, viz, conversion) : _charts(c, viz, conversion, hasData),
        ),
        if (hasData && !_asTable) ...[
          const SizedBox(height: 12),
          Row(children: [
            Icon(LucideIcons.trendingUp, size: 12, color: c.mutedForeground),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                'Busiest period: ${_buckets.firstWhere((b) => b.total == peak).label} · $peak leads',
                style: TextStyle(fontSize: 11, color: c.mutedForeground),
              ),
            ),
          ]),
        ],
      ],
    );
  }

  // ── Filters ──

  Widget _pill(AppColors c, String label, bool active, VoidCallback onTap) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(
            color: active ? c.foreground : null,
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: active ? c.foreground : c.border),
          ),
          child: Text(label,
              style: TextStyle(
                  fontSize: 12, fontWeight: FontWeight.w500, color: active ? c.background : c.mutedForeground)),
        ),
      );

  Widget _filters(AppColors c) {
    final groups = _groupsFor(_range);
    final yearOn = _isYear(_range);
    return Wrap(
      spacing: 6,
      runSpacing: 8,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        for (final r in _ranges) _pill(c, r.$2, _range == r.$1, () => _chooseRange(r.$1)),
        // Earlier years, picked by name. Selecting one clears the rolling presets.
        PopupMenuButton<String>(
          tooltip: 'Show a past year',
          color: c.card,
          onSelected: _chooseRange,
          itemBuilder: (_) => [
            for (final y in _pastYears) PopupMenuItem(value: '$y', child: Text('$y')),
          ],
          child: IgnorePointer(child: _pill(c, yearOn ? _range : 'Past year…', yearOn, () {})),
        ),
        if (groups.length > 1) ...[
          const SizedBox(width: 6),
          Text('Group by', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
          for (final g in groups)
            _pill(c, _groupLabel[g] ?? g, _groupBy == g, () {
              setState(() => _groupBy = g);
              _fetch();
            }),
        ],
        InkWell(
          onTap: () => setState(() => _asTable = !_asTable),
          borderRadius: BorderRadius.circular(Radii.lg),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.lg),
              border: Border.all(color: c.border),
            ),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(_asTable ? LucideIcons.chartColumn : LucideIcons.table2, size: 14, color: c.mutedForeground),
              const SizedBox(width: 6),
              Text(_asTable ? 'Chart' : 'Table',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.mutedForeground)),
            ]),
          ),
        ),
      ],
    );
  }

  // ── Cards ──

  BoxDecoration _cardDeco(AppColors c) => BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color(0x0D062127), blurRadius: 4, offset: Offset(0, 1))],
      );

  Widget _cardHeader(AppColors c, String title, String subtitle, {Widget? trailing}) => Container(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
            const SizedBox(height: 2),
            Text(subtitle, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            if (trailing != null) ...[const SizedBox(height: 10), trailing],
          ],
        ),
      );

  Widget _placeholder(AppColors c, String empty, double h) => SizedBox(
        height: h,
        child: Center(
          child: Text(_loading ? 'Loading…' : empty,
              textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
        ),
      );

  // Identity is never carried by colour alone, so the legend is always present.
  Widget _legend(AppColors c, _Viz viz, {double size = 10, double font = 11}) => Wrap(
        spacing: 14,
        runSpacing: 6,
        children: [
          for (final (_, l, col) in viz.bands)
            Row(mainAxisSize: MainAxisSize.min, children: [
              Container(
                  width: size,
                  height: size,
                  decoration: BoxDecoration(color: col, borderRadius: BorderRadius.circular(size * 0.3))),
              const SizedBox(width: 5),
              Text(l, style: TextStyle(fontSize: font, color: c.mutedForeground)),
            ]),
        ],
      );

  Widget _charts(AppColors c, _Viz viz, Conversion conversion, bool hasData) {
    final totals = _totals;
    final total = totals?.total ?? 0;
    final converted = totals?.converted ?? 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Lead generation, split by temperature.
        Container(
          decoration: _cardDeco(c),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            _cardHeader(c, 'Lead generation', 'New leads per period, by the temperature they carry now',
                trailing: _legend(c, viz)),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 16, 12, 12),
              child: hasData ? SizedBox(height: 260, child: _barChart(c, viz)) : _placeholder(c, 'No leads in this period yet.', 220),
            ),
          ]),
        ),
        const SizedBox(height: 16),
        // Conversions — its own chart, never a second axis on the one above.
        Container(
          decoration: _cardDeco(c),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            _cardHeader(c, conversion.label, conversion.description),
            // The count leads: people register or book without ever messaging,
            // so a percentage of leads would mislead.
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
              child: Wrap(
                crossAxisAlignment: WrapCrossAlignment.end,
                spacing: 8,
                children: [
                  Text(_fmt.format(converted),
                      style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w600, letterSpacing: -0.6, height: 1.1)),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text('in this period · ${_fmt.format(total)} new ${total == 1 ? 'lead' : 'leads'}',
                        style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 8, 12, 16),
              child: hasData
                  ? SizedBox(height: 180, child: _lineChart(c, viz, conversion))
                  : _placeholder(c, 'Nothing to chart yet.', 180),
            ),
          ]),
        ),
        const SizedBox(height: 20),
        // Where the leads came from. No card: the ring and its readout are the section.
        const Text('Lead sources', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
        const SizedBox(height: 2),
        Text("Share of this period's leads by the channel they arrived through",
            style: TextStyle(fontSize: 12, color: c.mutedForeground)),
        const SizedBox(height: 8),
        if (!hasData)
          _placeholder(c, 'No leads in this period yet.', 300)
        else ...[
          SizedBox(height: 300, child: _ring(c, viz, total)),
          const SizedBox(height: 24),
          _channelQuality(c, viz),
        ],
      ],
    );
  }

  // X labels thinned to what fits, keeping the first and last (preserveStartEnd).
  bool _showX(int i, int n, double width) {
    final fit = math.max(2, (width / 52).floor());
    if (n <= fit) return true;
    final step = (n / fit).ceil();
    return i == 0 || i == n - 1 || (i % step == 0 && n - 1 - i >= step ~/ 2);
  }

  FlTitlesData _titles(AppColors c, double width, double reserved) => FlTitlesData(
        topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
        rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
        leftTitles: AxisTitles(
          sideTitles: SideTitles(
            showTitles: true,
            reservedSize: reserved,
            getTitlesWidget: (v, meta) => v != v.roundToDouble()
                ? const SizedBox.shrink()
                : SideTitleWidget(
                    meta: meta,
                    child: Text(v.toInt().toString(), style: TextStyle(fontSize: 11, color: c.mutedForeground))),
          ),
        ),
        bottomTitles: AxisTitles(
          sideTitles: SideTitles(
            showTitles: true,
            reservedSize: 24,
            interval: 1,
            getTitlesWidget: (v, meta) {
              final i = v.toInt();
              if (v != i.toDouble() || i < 0 || i >= _buckets.length || !_showX(i, _buckets.length, width)) {
                return const SizedBox.shrink();
              }
              return SideTitleWidget(
                meta: meta,
                child: Text(_buckets[i].label, style: TextStyle(fontSize: 11, color: c.mutedForeground)),
              );
            },
          ),
        ),
      );

  // allowDecimals={false}: whole-number gridlines.
  double _yInterval(int max) => math.max(1, (max / 4).ceilToDouble());

  Widget _barChart(AppColors c, _Viz viz) => LayoutBuilder(builder: (context, box) {
        final n = math.max(1, _buckets.length);
        final barW = math.min(24.0, (box.maxWidth - 40) / n * 0.78);
        final peak = _buckets.fold<int>(0, (m, b) => math.max(m, b.total));
        return BarChart(
          BarChartData(
            maxY: peak.toDouble() * 1.05,
            alignment: BarChartAlignment.spaceAround,
            gridData: FlGridData(
              drawVerticalLine: false,
              horizontalInterval: _yInterval(peak),
              getDrawingHorizontalLine: (_) => FlLine(color: viz.grid, strokeWidth: 1),
            ),
            borderData: FlBorderData(show: true, border: Border(bottom: BorderSide(color: viz.grid))),
            titlesData: _titles(c, box.maxWidth, 34),
            barTouchData: BarTouchData(
              touchTooltipData: BarTouchTooltipData(
                getTooltipColor: (_) => c.card,
                tooltipBorder: BorderSide(color: c.border),
                tooltipRoundedRadius: Radii.lg,
                fitInsideHorizontally: true,
                fitInsideVertically: true,
                getTooltipItem: (group, gi, rod, ri) {
                  final b = _buckets[group.x];
                  final rows = [for (final (k, l, col) in viz.bands) if ((b.counts[k] ?? 0) > 0) (l, col, b.counts[k]!)];
                  return BarTooltipItem(
                    b.label,
                    TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground),
                    textAlign: TextAlign.left,
                    children: [
                      if (rows.isEmpty)
                        TextSpan(text: '\nNo leads', style: TextStyle(fontSize: 13, color: c.mutedForeground)),
                      for (final (l, col, v) in rows) ...[
                        TextSpan(text: '\n▬ ', style: TextStyle(fontSize: 10, color: col)),
                        TextSpan(
                            text: '$v ',
                            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.foreground)),
                        TextSpan(text: l, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                      ],
                      if (rows.length > 1)
                        TextSpan(
                          text: '\n${b.total} total',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: c.foreground),
                        ),
                    ],
                  );
                },
              ),
            ),
            barGroups: [
              for (var i = 0; i < _buckets.length; i++)
                () {
                  final b = _buckets[i];
                  var from = 0.0;
                  final items = <BarChartRodStackItem>[];
                  for (final (k, _, col) in viz.bands) {
                    final v = (b.counts[k] ?? 0).toDouble();
                    if (v <= 0) continue;
                    // A 2px stroke in the card colour separates touching segments.
                    items.add(BarChartRodStackItem(from, from + v, col, BorderSide(color: c.card, width: 1)));
                    from += v;
                  }
                  return BarChartGroupData(x: i, barRods: [
                    BarChartRodData(
                      toY: from,
                      width: barW,
                      color: Colors.transparent,
                      rodStackItems: items,
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                    ),
                  ]);
                }(),
            ],
          ),
          duration: Duration.zero, // the filters refetch on every tap; an entry animation is a flash
        );
      });

  Widget _lineChart(AppColors c, _Viz viz, Conversion conversion) => LayoutBuilder(builder: (context, box) {
        final peak = _buckets.fold<int>(0, (m, b) => math.max(m, b.converted));
        return LineChart(
          LineChartData(
            minY: 0,
            maxY: math.max(1, peak).toDouble() * 1.1,
            minX: 0,
            maxX: math.max(0, _buckets.length - 1).toDouble(),
            gridData: FlGridData(
              drawVerticalLine: false,
              horizontalInterval: _yInterval(math.max(1, peak)),
              getDrawingHorizontalLine: (_) => FlLine(color: viz.grid, strokeWidth: 1),
            ),
            borderData: FlBorderData(show: true, border: Border(bottom: BorderSide(color: viz.grid))),
            titlesData: _titles(c, box.maxWidth, 28),
            lineTouchData: LineTouchData(
              getTouchedSpotIndicator: (_, idx) => [
                for (final _ in idx)
                  TouchedSpotIndicatorData(FlLine(color: viz.grid, strokeWidth: 1), const FlDotData(show: true)),
              ],
              touchTooltipData: LineTouchTooltipData(
                getTooltipColor: (_) => c.card,
                tooltipBorder: BorderSide(color: c.border),
                tooltipRoundedRadius: Radii.lg,
                fitInsideHorizontally: true,
                fitInsideVertically: true,
                getTooltipItems: (spots) => [
                  for (final s in spots)
                    LineTooltipItem(
                      _buckets[s.x.toInt()].label,
                      TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground),
                      textAlign: TextAlign.left,
                      children: [
                        TextSpan(text: '\n▬ ', style: TextStyle(fontSize: 10, color: viz.hot)),
                        TextSpan(
                            text: '${s.y.toInt()} ',
                            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.foreground)),
                        TextSpan(text: conversion.label, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                      ],
                    ),
                ],
              ),
            ),
            lineBarsData: [
              LineChartBarData(
                spots: [for (var i = 0; i < _buckets.length; i++) FlSpot(i.toDouble(), _buckets[i].converted.toDouble())],
                isCurved: true,
                preventCurveOverShooting: true,
                color: viz.hot,
                barWidth: 2,
                isStrokeCapRound: true,
                dotData: FlDotData(
                  getDotPainter: (_, __, ___, ____) =>
                      FlDotCirclePainter(radius: 4, color: viz.hot, strokeColor: c.card, strokeWidth: 2),
                ),
              ),
            ],
          ),
          duration: Duration.zero,
        );
      });

  // The ring: only channels that produced leads become slices; the zeros stay
  // visible in the tiles below and the table, so nothing is hidden.
  Widget _ring(AppColors c, _Viz viz, int total) {
    final slices = [
      for (final (k, _, col) in viz.channels)
        if ((_channels.where((x) => x.channel == k).firstOrNull?.total ?? 0) > 0)
          (col, _channels.firstWhere((x) => x.channel == k).total),
    ];
    return Stack(
      alignment: Alignment.center,
      children: [
        PieChart(
          PieChartData(
            centerSpaceRadius: 78,
            // With a single 100% segment a gap would only notch the ring.
            sectionsSpace: slices.length > 1 ? 2 : 0,
            startDegreeOffset: -90,
            pieTouchData: PieTouchData(enabled: false),
            sections: [
              for (final (col, v) in slices)
                PieChartSectionData(value: v.toDouble(), color: col, radius: 50, showTitle: false),
            ],
          ),
          duration: Duration.zero,
        ),
        // The total sits in the hole rather than floating as another label.
        Column(mainAxisSize: MainAxisSize.min, children: [
          Text(_fmt.format(total),
              style: const TextStyle(
                  fontSize: 30, fontWeight: FontWeight.w600, fontFeatures: [FontFeature.tabularFigures()], height: 1.1)),
          const SizedBox(height: 4),
          Text(total == 1 ? 'lead' : 'leads', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
        ]),
      ],
    );
  }

  // Beside the ring on the web: what each channel's leads were actually worth.
  // The dot is the channel (keyed by the ring), the bar is temperature.
  Widget _channelQuality(AppColors c, _Viz viz) {
    final grand = _channels.fold<int>(0, (s, x) => s + x.total);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('Lead quality by source', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        _legend(c, viz, size: 8, font: 10),
        const SizedBox(height: 12),
        for (final (k, label, col) in viz.channels) ...[
          () {
            final row = _channels.where((x) => x.channel == k).firstOrNull;
            final n = row?.total ?? 0;
            final share = grand > 0 ? (n / grand * 100).round() : 0;
            final worth = (row?.counts['HOT'] ?? 0) + (row?.counts['PRIORITY_HOT'] ?? 0);
            return Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: n > 0 ? c.card.withValues(alpha: 0.6) : null,
                borderRadius: BorderRadius.circular(Radii.xl),
                border: Border.all(color: n > 0 ? c.border : c.border.withValues(alpha: 0.7)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(color: col, borderRadius: BorderRadius.circular(3))),
                    const SizedBox(width: 8),
                    Expanded(child: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500))),
                    Text('$share%', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                  ]),
                  const SizedBox(height: 6),
                  Text.rich(TextSpan(children: [
                    TextSpan(
                        text: _fmt.format(n),
                        style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600, letterSpacing: -0.4)),
                    TextSpan(
                        text: '  ${n == 1 ? 'lead' : 'leads'}',
                        style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                  ])),
                  const SizedBox(height: 8),
                  if (n == 0)
                    Text('Not connected yet', style: TextStyle(fontSize: 11, color: c.mutedForeground))
                  else ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(999),
                      child: SizedBox(
                        height: 8,
                        child: Row(children: [
                          for (final (bk, _, bcol) in viz.bands)
                            if ((row!.counts[bk] ?? 0) > 0)
                              Expanded(
                                flex: row.counts[bk]!,
                                child: Container(margin: const EdgeInsets.only(right: 1), color: bcol),
                              ),
                        ]),
                      ),
                    ),
                    const SizedBox(height: 6),
                    // The headline of the mix in words, so the bar is never the only way to read it.
                    Text(
                      worth > 0 ? '$worth hot or better · ${(worth / n * 100).round()}%' : 'No hot leads yet',
                      style: TextStyle(fontSize: 11, color: c.mutedForeground),
                    ),
                  ],
                ],
              ),
            );
          }(),
        ],
      ],
    );
  }

  // ── Table view: every figure in the charts, reachable without touching ──

  Widget _table(AppColors c, _Viz viz, Conversion conversion) {
    final totals = _totals;
    final heads = ['Period', for (final b in viz.bands) b.$2, 'Total', conversion.column];
    TextStyle head = TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: c.mutedForeground);

    Widget cell(String t, {bool left = false, TextStyle? style, double w = 72}) => SizedBox(
          width: w,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Text(t,
                textAlign: left ? TextAlign.left : TextAlign.right,
                style: (style ?? TextStyle(fontSize: 14, color: c.mutedForeground))
                    .copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
          ),
        );

    List<Widget> rowCells(String label, _Bucket? b, {bool bold = false}) => [
          cell(label, left: true, w: 96, style: TextStyle(fontSize: 14, fontWeight: bold ? FontWeight.w600 : FontWeight.w500, color: c.foreground)),
          for (final k in _bandKeys)
            cell('${b?.counts[k] ?? 0}', style: bold ? TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground) : null),
          cell('${b?.total ?? 0}', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
          cell('${b?.converted ?? 0}', w: 96, style: bold ? TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground) : null),
        ];

    return Container(
      decoration: _cardDeco(c),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  color: c.muted.withValues(alpha: 0.4),
                  child: Row(children: [
                    for (var i = 0; i < heads.length; i++)
                      cell(heads[i].toUpperCase(),
                          left: i == 0, w: (i == 0 || i == heads.length - 1) ? 96 : 72, style: head),
                  ]),
                ),
                for (final b in _buckets)
                  Container(
                    decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border.withValues(alpha: 0.5)))),
                    child: Row(children: rowCells(b.label, b)),
                  ),
                Container(
                  decoration: BoxDecoration(
                    color: c.muted.withValues(alpha: 0.3),
                    border: Border(top: BorderSide(color: c.border)),
                  ),
                  child: Row(children: rowCells('Total', totals, bold: true)),
                ),
              ],
            ),
          ),
          // The source breakdown belongs in the table view too.
          Container(
            decoration: BoxDecoration(
              color: c.muted.withValues(alpha: 0.4),
              border: Border(top: BorderSide(color: c.border)),
            ),
            child: Row(children: [
              Expanded(child: cell('SOURCE', left: true, style: head)),
              cell('LEADS', style: head, w: 96),
            ]),
          ),
          for (final ch in _channels)
            Container(
              decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border.withValues(alpha: 0.5)))),
              child: Row(children: [
                Expanded(
                    child: cell(ch.label,
                        left: true, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground))),
                cell('${ch.total}', w: 96),
              ]),
            ),
        ],
      ),
    );
  }
}
