import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../data/dashboard_data.dart';
import 'chart_axis.dart';
import 'viz.dart';

// components/ClosedWonByChannel.tsx — which channels actually close, one year
// at a time. Won and lost bars side by side per channel with the count on top;
// the hover tooltip ("N closed won of M leads · lost · open") shows on tap.
class ClosedWonByChannel extends ConsumerStatefulWidget {
  const ClosedWonByChannel({super.key});

  @override
  ConsumerState<ClosedWonByChannel> createState() => _ClosedWonByChannelState();
}

class _ClosedWonByChannelState extends ConsumerState<ClosedWonByChannel> {
  int _year = DateTime.now().year;
  ClosedWon? _last;
  int _touched = -1;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final async = ref.watch(closedWonProvider(_year));
    if (async.hasValue && !async.isLoading) _last = async.value;

    final data = async.valueOrNull ?? _last ?? ClosedWon.empty();
    final loading = async.isLoading;
    final String error = async.hasError && !loading
        ? 'Could not load closed-won figures.'
        : (async.hasValue && !loading && data.year != _year)
            ? 'This server build does not know the year $_year yet — showing ${data.year}. Restart or redeploy the backend.'
            : '';

    final t = data.totals;
    final anyLeads = t.leads > 0;
    final anyWon = t.won > 0;
    final dim = loading && _last != null;
    final years = data.years.isEmpty ? ClosedWon.empty().years : data.years;

    TextStyle big() => TextStyle(
        fontSize: 24, fontWeight: FontWeight.w600, letterSpacing: -0.5, color: c.foreground, fontFeatures: tabular, height: 1.15);
    TextStyle small() => TextStyle(fontSize: 12, color: c.mutedForeground);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Closed won by channel', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
        const SizedBox(height: 2),
        Text('Leads that first arrived in ${data.year}, and how they were decided', style: small()),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          children: [
            for (final y in years)
              Pill(
                label: '$y',
                active: _year == y,
                onTap: () => setState(() {
                  _year = y;
                  _touched = -1;
                }),
              ),
          ],
        ),
        if (error.isNotEmpty) ...[const SizedBox(height: 12), AmberNotice(error)],
        const SizedBox(height: 16),
        DashCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
                child: Wrap(
                  spacing: 32,
                  runSpacing: 12,
                  children: [
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(fmtInt(t.won), style: big()),
                      const SizedBox(height: 2),
                      Text('closed won in ${data.year}', style: small()),
                    ]),
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${fmtNum(t.winRate)}%', style: big()),
                      const SizedBox(height: 2),
                      Text('of ${fmtInt(t.leads)} leads that year', style: small()),
                    ]),
                    if (t.won + t.lost > 0)
                      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${fmtNum(t.winRateOfDecided)}%', style: big()),
                        const SizedBox(height: 2),
                        Text('of the ${t.won + t.lost} already decided', style: small()),
                      ]),
                  ],
                ),
              ),
              AnimatedOpacity(
                duration: const Duration(milliseconds: 150),
                opacity: dim ? 0.5 : 1,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 16, 12, 16),
                  child: !anyLeads
                      ? ChartPlaceholder(loading ? 'Loading…' : 'No leads arrived in ${data.year}.', height: 240)
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: Wrap(spacing: 16, runSpacing: 6, children: [
                                LegendDot(color: Viz.of(context).won, label: 'Closed won'),
                                LegendDot(color: Viz.of(context).lost, label: 'Closed lost'),
                              ]),
                            ),
                            const SizedBox(height: 8),
                            SizedBox(
                              height: 240,
                              child: _WonLostBars(
                                channels: data.channels,
                                touched: _touched,
                                onTouch: (i) => setState(() => _touched = i == _touched ? -1 : i),
                              ),
                            ),
                            if (_touched >= 0 && _touched < data.channels.length)
                              _TouchedDetail(row: data.channels[_touched]),
                            const SizedBox(height: 8),
                            // 5 wins from 10 leads beats 5 from 500; the axis alone cannot say which.
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              child: LayoutBuilder(builder: (context, box) {
                                final w = (box.maxWidth - 24) / 2;
                                return Wrap(
                                  spacing: 24,
                                  runSpacing: 6,
                                  children: [
                                    for (final ch in data.channels)
                                      SizedBox(
                                        width: w,
                                        child: Row(
                                          children: [
                                            Expanded(
                                              child: Text(ch.label,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                                            ),
                                            Text(
                                              ch.leads > 0 ? '${ch.won} of ${ch.leads} · ${fmtNum(ch.winRate)}%' : 'no leads',
                                              style: TextStyle(fontSize: 11, color: c.mutedForeground, fontFeatures: tabular),
                                            ),
                                          ],
                                        ),
                                      ),
                                  ],
                                );
                              }),
                            ),
                          ],
                        ),
                ),
              ),
            ],
          ),
        ),
        if (anyLeads && !anyWon && !loading) ...[
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(LucideIcons.trophy, size: 12, color: c.mutedForeground),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Nothing is marked Closed Won yet. Set a lead\'s follow-up to “Closed Won” on the '
                  'Contacts page and it will appear here.',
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

class _WonLostBars extends StatelessWidget {
  const _WonLostBars({required this.channels, required this.touched, required this.onTouch});
  final List<ChannelWon> channels;
  final int touched;
  final ValueChanged<int> onTouch;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final viz = Viz.of(context);
    final peak = channels.fold<int>(0, (m, ch) => math.max(m, math.max(ch.won, ch.lost)));
    final step = niceStep(peak);
    // Head-room for the count written above the tallest bar.
    final top = niceMax(peak * 1.15, step);

    return LayoutBuilder(builder: (context, box) {
      final slot = (box.maxWidth - 34) / math.max(1, channels.length);
      // maxBarSize 34, barCategoryGap 34%, barGap 4.
      final barW = math.min(34.0, (slot * 0.66 - 4) / 2);
      return BarChart(
        BarChartData(
          alignment: BarChartAlignment.spaceAround,
          minY: 0,
          maxY: top,
          gridData: horizontalGrid(viz, step),
          borderData: baseline(viz),
          titlesData: categoryTitles(context, labels: [for (final ch in channels) ch.label], step: step, width: box.maxWidth),
          // Counts are written on every bar, so the "tooltips" are always on and
          // transparent; a tap selects the channel for the detail line below.
          barTouchData: BarTouchData(
            handleBuiltInTouches: false,
            touchCallback: (event, resp) {
              if (event is FlTapUpEvent) {
                final i = resp?.spot?.touchedBarGroupIndex;
                if (i != null) onTouch(i);
              }
            },
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => Colors.transparent,
              tooltipPadding: EdgeInsets.zero,
              tooltipMargin: 4,
              getTooltipItem: (group, gi, rod, ri) => BarTooltipItem(
                rod.toY.toInt().toString(),
                TextStyle(fontSize: 11, color: c.mutedForeground, fontFeatures: tabular),
              ),
            ),
          ),
          barGroups: [
            for (var i = 0; i < channels.length; i++)
              BarChartGroupData(
                x: i,
                barsSpace: 4,
                showingTooltipIndicators: const [0, 1],
                barRods: [
                  BarChartRodData(
                    toY: channels[i].won.toDouble(),
                    width: barW,
                    color: viz.won,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                    backDrawRodData: _cursor(i, top, viz),
                  ),
                  BarChartRodData(
                    toY: channels[i].lost.toDouble(),
                    width: barW,
                    color: viz.lost,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                    backDrawRodData: _cursor(i, top, viz),
                  ),
                ],
              ),
          ],
        ),
        duration: Duration.zero,
      );
    });
  }

  // The selected channel gets the web's hover cursor band behind its bars.
  BackgroundBarChartRodData _cursor(int i, double top, Viz viz) => BackgroundBarChartRodData(
        show: i == touched,
        toY: top,
        color: viz.grid.withValues(alpha: 0.45),
      );
}

// The tooltip's content, shown under the chart for the tapped channel.
class _TouchedDetail extends StatelessWidget {
  const _TouchedDetail({required this.row});
  final ChannelWon row;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      margin: const EdgeInsets.fromLTRB(12, 8, 0, 0),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 6, offset: Offset(0, 2))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(row.label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground)),
          const SizedBox(height: 4),
          Text.rich(TextSpan(children: [
            TextSpan(
                text: '${row.won}',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.foreground, fontFeatures: tabular)),
            TextSpan(text: ' closed won of ${row.leads} leads', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          ])),
          const SizedBox(height: 2),
          Text('${row.lost} lost · ${row.open} still open', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
        ],
      ),
    );
  }
}
