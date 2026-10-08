import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../../../shared/ui/ui.dart';
import 'viz.dart';

// Shared axis helpers so every fl_chart on the dashboard reads like the web's
// recharts setup: integer y ticks (allowDecimals={false}), 11px muted tick text,
// a horizontal-only grid and a baseline in --viz-grid.

/// A "nice" integer tick step for roughly four gridlines up to [max].
int niceStep(num max) {
  if (max <= 4) return 1;
  final raw = max / 4;
  final mag = math.pow(10, (math.log(raw) / math.ln10).floor()).toDouble();
  final norm = raw / mag;
  final nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return math.max(1, (nice * mag).round());
}

/// Top of the y axis: the next step above [max], never zero.
double niceMax(num max, int step) => math.max(step, (max / step).ceil() * step).toDouble();

TextStyle axisStyle(BuildContext context) =>
    TextStyle(fontSize: 11, color: context.colors.mutedForeground, fontFeatures: tabular);

FlGridData horizontalGrid(Viz viz, int step) => FlGridData(
      show: true,
      drawVerticalLine: false,
      horizontalInterval: step.toDouble(),
      getDrawingHorizontalLine: (_) => FlLine(color: viz.grid, strokeWidth: 1),
    );

FlBorderData baseline(Viz viz) =>
    FlBorderData(show: true, border: Border(bottom: BorderSide(color: viz.grid)));

/// Left integer axis + bottom category labels, thinned so they never collide
/// (recharts' interval="preserveStartEnd" + minTickGap).
FlTitlesData categoryTitles(
  BuildContext context, {
  required List<String> labels,
  required int step,
  required double width,
  double leftReserved = 34,
}) {
  final style = axisStyle(context);
  final maxLabels = math.max(2, ((width - leftReserved) / 52).floor());
  final every = math.max(1, (labels.length / maxLabels).ceil());
  const off = AxisTitles(sideTitles: SideTitles(showTitles: false));
  return FlTitlesData(
    topTitles: off,
    rightTitles: off,
    leftTitles: AxisTitles(
      sideTitles: SideTitles(
        showTitles: true,
        reservedSize: leftReserved,
        interval: step.toDouble(),
        getTitlesWidget: (v, meta) {
          if (v % 1 != 0) return const SizedBox.shrink();
          return SideTitleWidget(meta: meta, space: 6, child: Text('${v.toInt()}', style: style));
        },
      ),
    ),
    bottomTitles: AxisTitles(
      sideTitles: SideTitles(
        showTitles: true,
        reservedSize: 24,
        interval: 1,
        getTitlesWidget: (v, meta) {
          final i = v.toInt();
          if (v % 1 != 0 || i < 0 || i >= labels.length) return const SizedBox.shrink();
          // Keep the first label and every Nth; the last only when it has room.
          final last = i == labels.length - 1;
          final show = i % every == 0 || (last && (i % every) >= (every / 2));
          if (!show) return const SizedBox.shrink();
          return SideTitleWidget(meta: meta, space: 6, child: Text(labels[i], style: style, maxLines: 1));
        },
      ),
    ),
  );
}

/// One tooltip line: a coloured mark, the bold value, the series name.
List<TextSpan> tooltipRow(BuildContext context, Color color, String value, String label, {bool first = false}) {
  final c = context.colors;
  return [
    TextSpan(text: '${first ? '' : '\n'}■ ', style: TextStyle(color: color, fontSize: 10)),
    TextSpan(
      text: value,
      style: TextStyle(color: c.foreground, fontWeight: FontWeight.w600, fontSize: 12, fontFeatures: tabular),
    ),
    TextSpan(text: ' $label', style: TextStyle(color: c.mutedForeground, fontSize: 12, fontWeight: FontWeight.w400)),
  ];
}
