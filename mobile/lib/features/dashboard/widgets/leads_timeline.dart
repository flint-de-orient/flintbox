import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/dashboard_data.dart';
import 'chart_axis.dart';
import 'viz.dart';

// components/LeadsTimeline.tsx — lead history: arrivals per period by
// temperature, conversions, and where the leads came from. The recharts bars,
// line and ring become fl_chart; hover tooltips become touch tooltips; the
// table view is a horizontally scrolling table.

// Rolling ranges, and the groupings each one may be shown at.
const _ranges = [
  (key: 'month', label: 'This month', groups: ['day']),
  (key: '6m', label: '6 months', groups: ['month']),
  (key: '12m', label: '1 year', groups: ['month', 'quarter']),
];

// Earlier years are picked by name.
const _yearsBack = 3;
List<int> get _pastYears => [for (var i = 0; i < _yearsBack; i++) DateTime.now().year - 1 - i];
bool _isYear(String r) => RegExp(r'^\d{4}$').hasMatch(r);
List<String> _groupsFor(String r) => _isYear(r)
    ? const ['month', 'quarter']
    : _ranges.where((x) => x.key == r).map((x) => x.groups).firstOrNull ?? const ['month'];

const _groupLabel = {'day': 'Daily', 'month': 'Monthly', 'quarter': 'Quarterly', 'year': 'Yearly'};

// Stack order follows the temperature ladder: cold at the baseline, hottest on top.
const _bands = [
  (key: 'COLD', label: 'Cold'),
  (key: 'WARM', label: 'Warm'),
  (key: 'HOT', label: 'Hot'),
  (key: 'PRIORITY_HOT', label: 'Priority hot'),
  (key: 'OTHER', label: 'Other'),
];

const _channelSeries = [
  (key: 'whatsapp', label: 'WhatsApp'),
  (key: 'facebook', label: 'Facebook'),
  (key: 'instagram', label: 'Instagram'),
  (key: 'email', label: 'Email'),
];

class LeadsTimeline extends ConsumerStatefulWidget {
  const LeadsTimeline({super.key});

  @override
  ConsumerState<LeadsTimeline> createState() => _LeadsTimelineState();
}

class _LeadsTimelineState extends ConsumerState<LeadsTimeline> {
  String _range = '12m';
  String _groupBy = 'month';
  bool _asTable = false;
  // While a new slice loads, the previous render is held at reduced opacity.
  Timeline? _last;

  void _chooseRange(String key) {
    final allowed = _groupsFor(key);
    setState(() {
      _range = key;
      if (!allowed.contains(_groupBy)) _groupBy = allowed.first;
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final session = ref.watch(authProvider).session;
    final conversion = conversionFor(session);
    final async = ref.watch(leadsTimelineProvider((range: _range, groupBy: _groupBy)));
    if (async.hasValue && !async.isLoading) _last = async.value;

    final data = async.valueOrNull ?? _last;
    final loading = async.isLoading;
    final String error = async.hasError && !async.isLoading
        ? 'Could not load lead history.'
        : (data != null && !loading && data.range != _range)
            ? 'This server build does not support the "$_range" range yet — showing its default instead. Restart or redeploy the backend.'
            : '';

    final buckets = data?.buckets ?? const <Bucket>[];
    final totals = data?.totals;
    final hasData = buckets.any((b) => b.total > 0);
    final peak = buckets.fold<int>(0, (m, b) => math.max(m, b.total));
    final channels = data?.channels ?? const <ChannelCount>[];
    final dim = loading && _last != null;
    final groups = _groupsFor(_range);

    Widget dimmed(Widget child) => AnimatedOpacity(
          duration: const Duration(milliseconds: 150),
          opacity: dim ? 0.5 : 1,
          child: child,
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Filters sit above the charts and scope everything below.
        Wrap(
          spacing: 6,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            for (final r in _ranges) Pill(label: r.label, active: _range == r.key, onTap: () => _chooseRange(r.key)),
            PopupMenuButton<String>(
              tooltip: 'Show a past year',
              onSelected: _chooseRange,
              color: c.card,
              itemBuilder: (_) => [
                for (final y in _pastYears) PopupMenuItem(value: '$y', child: Text('$y')),
              ],
              child: Pill(
                label: _isYear(_range) ? _range : 'Past year…',
                active: _isYear(_range),
                onTap: null,
                trailing: Icon(LucideIcons.chevronDown,
                    size: 12, color: _isYear(_range) ? c.background : c.mutedForeground),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            if (groups.length > 1) ...[
              Text('Group by', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
              const SizedBox(width: 6),
              for (final g in groups) ...[
                Pill(label: _groupLabel[g] ?? g, active: _groupBy == g, onTap: () => setState(() => _groupBy = g)),
                const SizedBox(width: 6),
              ],
            ],
            const Spacer(),
            Pill(
              label: _asTable ? 'Chart' : 'Table',
              leading: _asTable ? LucideIcons.chartColumn : LucideIcons.table2,
              active: false,
              onTap: () => setState(() => _asTable = !_asTable),
            ),
          ],
        ),
        if (error.isNotEmpty) ...[const SizedBox(height: 12), AmberNotice(error)],
        const SizedBox(height: 16),
        if (_asTable)
          dimmed(_TableView(buckets: buckets, totals: totals, channels: channels, conversion: conversion))
        else ...[
          // Lead generation, split by temperature
          DashCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                CardHeader(
                  title: 'Lead generation',
                  subtitle: 'New leads per period, by the temperature they carry now',
                  below: const _BandLegend(),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(4, 16, 12, 12),
                  child: dimmed(hasData
                      ? SizedBox(height: 260, child: _StackedBars(buckets: buckets))
                      : ChartPlaceholder(loading ? 'Loading…' : 'No leads in this period yet.')),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          // Conversions — its own chart, never a second axis on the one above.
          DashCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                CardHeader(title: conversion.label, subtitle: conversion.description),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                  child: Wrap(
                    crossAxisAlignment: WrapCrossAlignment.end,
                    spacing: 8,
                    children: [
                      Text(fmtInt(totals?.converted ?? 0),
                          style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w600,
                              letterSpacing: -0.6,
                              height: 1.1,
                              color: c.foreground,
                              fontFeatures: tabular)),
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          'in this period · ${fmtInt(totals?.total ?? 0)} new ${(totals?.total ?? 0) == 1 ? 'lead' : 'leads'}',
                          style: TextStyle(fontSize: 12, color: c.mutedForeground),
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(4, 12, 12, 12),
                  child: dimmed(hasData
                      ? SizedBox(height: 180, child: _ConversionLine(buckets: buckets, label: conversion.label))
                      : ChartPlaceholder(loading ? 'Loading…' : 'Nothing to chart yet.', height: 180)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          // Where the leads came from. No card: the ring and its readout are the section.
          Text('Lead sources', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
          const SizedBox(height: 2),
          Text("Share of this period's leads by the channel they arrived through",
              style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          const SizedBox(height: 8),
          dimmed(hasData
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _SourcesRing(channels: channels, total: totals?.total ?? 0),
                    const SizedBox(height: 24),
                    _ChannelQuality(channels: channels),
                  ],
                )
              : ChartPlaceholder(loading ? 'Loading…' : 'No leads in this period yet.', height: 300)),
        ],
        if (hasData && !_asTable) ...[
          const SizedBox(height: 16),
          Row(
            children: [
              Icon(LucideIcons.trendingUp, size: 12, color: c.mutedForeground),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Busiest period: ${buckets.firstWhere((b) => b.total == peak).label} · $peak leads',
                  style: TextStyle(fontSize: 11, color: c.mutedForeground),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }
}

// Identity is never carried by colour alone, so the legend is always present.
class _BandLegend extends StatelessWidget {
  const _BandLegend();

  @override
  Widget build(BuildContext context) {
    final viz = Viz.of(context);
    return Wrap(
      spacing: 14,
      runSpacing: 6,
      children: [for (final b in _bands) LegendDot(color: viz.band(b.key), label: b.label)],
    );
  }
}

class _StackedBars extends StatelessWidget {
  const _StackedBars({required this.buckets});
  final List<Bucket> buckets;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = Viz.of(context);
    final peak = buckets.fold<int>(0, (m, b) => math.max(m, b.total));
    final step = niceStep(peak);

    return LayoutBuilder(builder: (context, box) {
      // maxBarSize 24 with a 22% category gap.
      final slot = (box.maxWidth - 34) / math.max(1, buckets.length);
      final barW = math.min(24.0, slot * 0.78);
      return BarChart(
        BarChartData(
          alignment: BarChartAlignment.spaceAround,
          minY: 0,
          maxY: niceMax(peak, step),
          gridData: horizontalGrid(viz, step),
          borderData: baseline(viz),
          titlesData: categoryTitles(context,
              labels: [for (final b in buckets) b.label], step: step, width: box.maxWidth),
          barTouchData: BarTouchData(
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => c.card,
              tooltipBorder: BorderSide(color: c.border),
              tooltipRoundedRadius: Radii.md,
              tooltipPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              fitInsideHorizontally: true,
              fitInsideVertically: true,
              maxContentWidth: 180,
              getTooltipItem: (group, gi, rod, ri) {
                final b = buckets[group.x];
                final rows = [for (final band in _bands) (band, b.band(band.key))].where((r) => r.$2 > 0).toList();
                final total = rows.fold<int>(0, (s, r) => s + r.$2);
                return BarTooltipItem(
                  b.label,
                  TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground),
                  textAlign: TextAlign.left,
                  children: [
                    if (rows.isEmpty)
                      TextSpan(text: '\nNo leads', style: TextStyle(fontSize: 13, color: c.mutedForeground))
                    else
                      for (final r in rows) ...tooltipRow(context, viz.band(r.$1.key), '${r.$2}', r.$1.label),
                    if (rows.length > 1) ...[
                      TextSpan(
                          text: '\n$total',
                          style: TextStyle(
                              fontSize: 11, fontWeight: FontWeight.w600, color: c.foreground, fontFeatures: tabular)),
                      TextSpan(text: ' total', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                    ],
                  ],
                );
              },
            ),
          ),
          barGroups: [
            for (var i = 0; i < buckets.length; i++) _group(i, buckets[i], barW, viz, c.card),
          ],
        ),
        duration: Duration.zero, // the filters refetch on every tap; no entry animation
      );
    });
  }

  BarChartGroupData _group(int x, Bucket b, double width, Viz viz, Color card) {
    var from = 0.0;
    final items = <BarChartRodStackItem>[];
    for (final band in _bands) {
      final v = b.band(band.key).toDouble();
      if (v <= 0) continue;
      // A stroke in the card colour is the surface gap between touching segments.
      items.add(BarChartRodStackItem(from, from + v, viz.band(band.key), BorderSide(color: card, width: 1)));
      from += v;
    }
    return BarChartGroupData(x: x, barRods: [
      BarChartRodData(
        toY: from,
        width: width,
        color: Colors.transparent,
        rodStackItems: items,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
      ),
    ]);
  }
}

class _ConversionLine extends StatelessWidget {
  const _ConversionLine({required this.buckets, required this.label});
  final List<Bucket> buckets;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = Viz.of(context);
    final peak = buckets.fold<int>(0, (m, b) => math.max(m, b.converted));
    final step = niceStep(peak);
    return LayoutBuilder(builder: (context, box) {
      return LineChart(
        LineChartData(
          minY: 0,
          maxY: niceMax(peak, step),
          minX: 0,
          maxX: math.max(0, buckets.length - 1).toDouble(),
          gridData: horizontalGrid(viz, step),
          borderData: baseline(viz),
          titlesData: categoryTitles(context,
              labels: [for (final b in buckets) b.label], step: step, width: box.maxWidth, leftReserved: 28),
          lineTouchData: LineTouchData(
            getTouchedSpotIndicator: (bar, idx) => [
              for (final _ in idx)
                TouchedSpotIndicatorData(
                  FlLine(color: viz.grid, strokeWidth: 1),
                  FlDotData(
                    getDotPainter: (s, p, b, i) =>
                        FlDotCirclePainter(radius: 5, color: viz.hot, strokeColor: c.card, strokeWidth: 2),
                  ),
                ),
            ],
            touchTooltipData: LineTouchTooltipData(
              getTooltipColor: (_) => c.card,
              tooltipBorder: BorderSide(color: c.border),
              tooltipRoundedRadius: Radii.md,
              tooltipPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              fitInsideHorizontally: true,
              fitInsideVertically: true,
              maxContentWidth: 180,
              getTooltipItems: (spots) => [
                for (final s in spots)
                  LineTooltipItem(
                    buckets[s.x.toInt()].label,
                    TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground),
                    textAlign: TextAlign.left,
                    children: tooltipRow(context, viz.hot, '${s.y.toInt()}', label),
                  ),
              ],
            ),
          ),
          lineBarsData: [
            LineChartBarData(
              spots: [for (var i = 0; i < buckets.length; i++) FlSpot(i.toDouble(), buckets[i].converted.toDouble())],
              isCurved: true,
              preventCurveOverShooting: true, // recharts type="monotone"
              color: viz.hot,
              barWidth: 2,
              isStrokeCapRound: true,
              isStrokeJoinRound: true,
              dotData: FlDotData(
                getDotPainter: (s, p, b, i) =>
                    FlDotCirclePainter(radius: 4, color: viz.hot, strokeColor: c.card, strokeWidth: 2),
              ),
            ),
          ],
        ),
        duration: Duration.zero,
      );
    });
  }
}

// The ring: only channels that produced leads become slices; the total sits in
// the hole. Tapping a slice shows that channel's count there instead (the web's
// hover tooltip).
class _SourcesRing extends StatefulWidget {
  const _SourcesRing({required this.channels, required this.total});
  final List<ChannelCount> channels;
  final int total;

  @override
  State<_SourcesRing> createState() => _SourcesRingState();
}

class _SourcesRingState extends State<_SourcesRing> {
  int _touched = -1;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = Viz.of(context);
    final slices = [
      for (final s in _channelSeries)
        (key: s.key, label: s.label, total: widget.channels.where((x) => x.channel == s.key).firstOrNull?.total ?? 0),
    ].where((s) => s.total > 0).toList();
    final sel = _touched >= 0 && _touched < slices.length ? slices[_touched] : null;
    final shown = sel?.total ?? widget.total;

    return SizedBox(
      height: 270,
      child: Stack(
        alignment: Alignment.center,
        children: [
          PieChart(
            PieChartData(
              startDegreeOffset: -90,
              centerSpaceRadius: 72,
              // The gap between segments is the separator; a single 100% slice has none.
              sectionsSpace: slices.length > 1 ? 2 : 0,
              pieTouchData: PieTouchData(
                touchCallback: (event, resp) {
                  final i = resp?.touchedSection?.touchedSectionIndex ?? -1;
                  if (!event.isInterestedForInteractions) {
                    if (_touched != -1) setState(() => _touched = -1);
                    return;
                  }
                  if (i != _touched) setState(() => _touched = i);
                },
              ),
              sections: [
                for (var i = 0; i < slices.length; i++)
                  PieChartSectionData(
                    value: slices[i].total.toDouble(),
                    color: viz.channel(slices[i].key),
                    radius: i == _touched ? 52 : 48,
                    showTitle: false,
                  ),
              ],
            ),
            duration: Duration.zero,
          ),
          IgnorePointer(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(fmtInt(shown),
                    style: TextStyle(
                        fontSize: 30, fontWeight: FontWeight.w600, color: c.foreground, fontFeatures: tabular, height: 1.1)),
                const SizedBox(height: 2),
                Text(
                  sel != null ? sel.label : (shown == 1 ? 'lead' : 'leads'),
                  style: TextStyle(fontSize: 12, color: c.mutedForeground),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// What each channel's leads were worth: share, count, and the temperature mix.
class _ChannelQuality extends StatelessWidget {
  const _ChannelQuality({required this.channels});
  final List<ChannelCount> channels;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = Viz.of(context);
    final grand = channels.fold<int>(0, (s, x) => s + x.total);

    Widget tile(({String key, String label}) ch) {
      final row = channels.where((x) => x.channel == ch.key).firstOrNull;
      final n = row?.total ?? 0;
      final share = grand > 0 ? (n / grand * 100).round() : 0;
      final worth = (row?.band('HOT') ?? 0) + (row?.band('PRIORITY_HOT') ?? 0);
      return Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: n > 0 ? c.card.withValues(alpha: 0.6) : null,
          borderRadius: BorderRadius.circular(Radii.xl),
          border: Border.all(color: n > 0 ? c.border : c.border.withValues(alpha: 0.7)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(color: viz.channel(ch.key), borderRadius: BorderRadius.circular(3)),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(ch.label,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.foreground)),
                ),
                Text('$share%', style: TextStyle(fontSize: 11, color: c.mutedForeground, fontFeatures: tabular)),
              ],
            ),
            const SizedBox(height: 6),
            Text.rich(TextSpan(children: [
              TextSpan(
                text: fmtInt(n),
                style: TextStyle(
                    fontSize: 20, fontWeight: FontWeight.w600, letterSpacing: -0.4, color: c.foreground, fontFeatures: tabular),
              ),
              TextSpan(
                text: '  ${n == 1 ? 'lead' : 'leads'}',
                style: TextStyle(fontSize: 11, color: c.mutedForeground),
              ),
            ])),
            const SizedBox(height: 8),
            if (n == 0)
              Text('Not connected yet', style: TextStyle(fontSize: 11, color: c.mutedForeground))
            else ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: SizedBox(
                  height: 8,
                  child: Row(
                    children: [
                      for (final b in _bands)
                        if ((row?.band(b.key) ?? 0) > 0)
                          Expanded(
                            flex: row!.band(b.key),
                            child: Container(
                              margin: const EdgeInsets.only(right: 1),
                              color: viz.band(b.key),
                            ),
                          ),
                    ],
                  ),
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
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Lead quality by source', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.foreground)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 12,
          runSpacing: 4,
          children: [for (final b in _bands) LegendDot(color: viz.band(b.key), label: b.label, size: 8, fontSize: 10)],
        ),
        const SizedBox(height: 12),
        LayoutBuilder(builder: (context, box) {
          // Two tiles per row once there is room (the web's sm:grid-cols-2).
          final cols = box.maxWidth >= 340 ? 2 : 1;
          final w = (box.maxWidth - 12 * (cols - 1)) / cols;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [for (final ch in _channelSeries) SizedBox(width: w, child: tile(ch))],
          );
        }),
      ],
    );
  }
}

// The table view: every figure the charts show, reachable without touching them.
class _TableView extends StatelessWidget {
  const _TableView({required this.buckets, required this.totals, required this.channels, required this.conversion});
  final List<Bucket> buckets;
  final Bucket? totals;
  final List<ChannelCount> channels;
  final Conversion conversion;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final head = TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: c.mutedForeground);
    const cellPad = EdgeInsets.symmetric(horizontal: 12, vertical: 8);

    Widget cell(String t, {bool right = true, TextStyle? style, EdgeInsets pad = cellPad}) => Padding(
          padding: pad,
          child: Text(t,
              textAlign: right ? TextAlign.right : TextAlign.left,
              softWrap: false,
              style: style ?? TextStyle(fontSize: 14, color: c.mutedForeground, fontFeatures: tabular)),
        );

    final strong = TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground, fontFeatures: tabular);
    final rowLabel = TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground);
    const headPad = EdgeInsets.symmetric(horizontal: 12, vertical: 10);
    final divider = BorderSide(color: c.border.withValues(alpha: 0.5));

    return DashCard(
      clip: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Table(
              defaultColumnWidth: const IntrinsicColumnWidth(),
              children: [
                TableRow(
                  decoration: BoxDecoration(color: c.muted.withValues(alpha: 0.4), border: Border(bottom: BorderSide(color: c.border))),
                  children: [
                    cell('PERIOD', right: false, style: head, pad: headPad),
                    for (final b in _bands) cell(b.label.toUpperCase(), style: head, pad: headPad),
                    cell('TOTAL', style: head, pad: headPad),
                    cell(conversion.column.toUpperCase(), style: head, pad: headPad),
                  ],
                ),
                for (final b in buckets)
                  TableRow(
                    decoration: BoxDecoration(border: Border(bottom: divider)),
                    children: [
                      cell(b.label, right: false, style: rowLabel),
                      for (final band in _bands) cell('${b.band(band.key)}'),
                      cell('${b.total}', style: strong),
                      cell('${b.converted}'),
                    ],
                  ),
                TableRow(
                  decoration: BoxDecoration(color: c.muted.withValues(alpha: 0.3), border: Border(top: BorderSide(color: c.border))),
                  children: [
                    cell('Total', right: false, style: strong, pad: headPad),
                    for (final band in _bands) cell('${totals?.band(band.key) ?? 0}', style: strong, pad: headPad),
                    cell('${totals?.total ?? 0}', style: strong, pad: headPad),
                    cell('${totals?.converted ?? 0}', style: strong, pad: headPad),
                  ],
                ),
              ],
            ),
          ),
          // The source breakdown belongs in the table view too.
          Container(
            decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
            child: Table(
              columnWidths: const {0: FlexColumnWidth(), 1: IntrinsicColumnWidth()},
              children: [
                TableRow(
                  decoration: BoxDecoration(color: c.muted.withValues(alpha: 0.4), border: Border(bottom: BorderSide(color: c.border))),
                  children: [cell('SOURCE', right: false, style: head, pad: headPad), cell('LEADS', style: head, pad: headPad)],
                ),
                for (final ch in channels)
                  TableRow(
                    decoration: BoxDecoration(border: Border(bottom: divider)),
                    children: [cell(ch.label, right: false, style: rowLabel), cell('${ch.total}')],
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
