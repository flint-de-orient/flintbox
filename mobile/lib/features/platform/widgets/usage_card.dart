import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import 'platform_widgets.dart';

// The "AI usage · lead scoring" section of pages/AdminClientDetail.tsx: what
// this client's chats cost to read, over the window chosen — a month by
// default, which is the one that lines up with a bill.
class UsageCard extends ConsumerStatefulWidget {
  const UsageCard({super.key, required this.client});
  final Client client;

  @override
  ConsumerState<UsageCard> createState() => _UsageCardState();
}

class _UsageCardState extends ConsumerState<UsageCard> {
  UsageRange _range = UsageRange.month;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cl = widget.client;
    final off = !cl.leadScoringEnabled;
    final value = ref.watch(clientUsageProvider((cl.id, _range)));

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(LucideIcons.sparkles, size: 16, color: c.foreground),
                        const SizedBox(width: 6),
                        const Flexible(
                          child: Text('AI usage · lead scoring',
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        ),
                        if (off) ...[
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(
                              color: c.muted,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: c.border),
                            ),
                            child: Text('Switched off',
                                style: TextStyle(
                                    fontSize: 10, fontWeight: FontWeight.w600, color: c.mutedForeground)),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      off
                          ? 'Scoring is off for this client, so nothing is read and nothing is charged.'
                          : "Reading this client's WhatsApp chats to score their leads — the only thing in "
                              'FlintBox that calls a model.',
                      style: TextStyle(fontSize: 12, height: 1.4, color: c.mutedForeground),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                width: 116,
                child: AppSelect<UsageRange>(
                  dense: true,
                  value: _range,
                  items: [for (final r in UsageRange.values) (r, usageRangeLabels[r]!)],
                  onChanged: (r) => setState(() => _range = r ?? _range),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (value.isLoading && !value.hasValue)
            const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: LoadingState())
          else if (value.hasError || value.valueOrNull == null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Text('Usage could not be loaded.',
                  textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            )
          else
            _Usage(usage: value.requireValue),
        ],
      ),
    );
  }
}

class _Usage extends StatelessWidget {
  const _Usage({required this.usage});
  final ClientUsage usage;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final u = usage;
    final t = u.totals;
    // Cost leads when the server knows the rates; output tokens stand in when
    // it does not, so the tile is never blank.
    final tiles = <(String, String)>[
      u.pricingConfigured
          ? ('Cost', (t.costApproximate ? '≈' : '') + money(t.cost, u.currency))
          : ('Output', compactTokens(t.output)),
      ('Tokens', compactTokens(t.tokens)),
      ('Calls', nf(t.calls)),
      ('Input', compactTokens(t.input)),
    ];

    final models = u.models
        .map((m) =>
            '${m.model}: ${nf(m.calls)} calls · ${compactTokens(m.tokens)} tokens'
            '${u.pricingConfigured ? ' · ${money(m.cost, u.currency)}' : ''}')
        .join(' · ');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(builder: (context, box) {
          final w = (box.maxWidth - 12) / 2;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final (label, value) in tiles) SizedBox(width: w, child: _Figure(label: label, value: value)),
            ],
          );
        }),
        const SizedBox(height: 8),
        Text(
          '${models.isEmpty ? 'No calls in this period.' : models}'
          '${t.failures > 0 ? ' · ${t.failures} rejected call${t.failures == 1 ? '' : 's'}' : ''}',
          style: TextStyle(fontSize: 11, height: 1.5, color: c.mutedForeground),
        ),
        if (!u.pricingConfigured && t.tokens > 0) ...[
          const SizedBox(height: 4),
          Text(
            "Add AI_PRICE_<MODEL>_INPUT and _OUTPUT to the server's .env (per 1M tokens) to see this in money.",
            style: TextStyle(fontSize: 11, height: 1.5, color: c.mutedForeground),
          ),
        ],
        // Day by day, newest first, so a spike has a date against it.
        if (u.series.length > 1) ...[
          const SizedBox(height: 14),
          for (final d in u.series.reversed) _DayRow(day: d, usage: u),
        ],
      ],
    );
  }
}

/// One of the four headline figures.
class _Figure extends StatelessWidget {
  const _Figure({required this.label, required this.value});
  final String label, value;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          UpperLabel(label),
          const SizedBox(height: 2),
          Text(value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                  fontSize: 20, fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()])),
        ],
      ),
    );
  }
}

/// A day of the series: date, a bar against the busiest day, tokens, calls
/// and — when rates are set — what it cost.
class _DayRow extends StatelessWidget {
  const _DayRow({required this.day, required this.usage});
  final UsageDay day;
  final ClientUsage usage;

  static final _label = DateFormat('dd MMM', 'en_IN');

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final parsed = DateTime.tryParse(day.day);
    final share = day.tokens / usage.peakTokens;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        children: [
          SizedBox(
            width: 52,
            child: Text(parsed == null ? day.day : _label.format(parsed),
                style: TextStyle(
                    fontSize: 11, color: c.mutedForeground, fontFeatures: const [FontFeature.tabularFigures()])),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: SizedBox(
                height: 8,
                child: Stack(
                  children: [
                    ColoredBox(color: c.muted, child: const SizedBox(width: double.infinity, height: 8)),
                    if (day.tokens > 0)
                      FractionallySizedBox(
                        widthFactor: share.clamp(0.02, 1),
                        child: ColoredBox(color: c.primary, child: const SizedBox(height: 8)),
                      ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 48,
            child: Text(compactTokens(day.tokens),
                textAlign: TextAlign.right,
                style: const TextStyle(fontSize: 11, fontFeatures: [FontFeature.tabularFigures()])),
          ),
          SizedBox(
            width: 56,
            child: Text('${nf(day.calls)} ${day.calls == 1 ? 'call' : 'calls'}',
                textAlign: TextAlign.right,
                style: TextStyle(
                    fontSize: 11, color: c.mutedForeground, fontFeatures: const [FontFeature.tabularFigures()])),
          ),
          if (usage.pricingConfigured)
            SizedBox(
              width: 64,
              child: Text(day.tokens > 0 ? money(day.cost, usage.currency) : '',
                  textAlign: TextAlign.right,
                  style: TextStyle(
                      fontSize: 11, color: c.mutedForeground, fontFeatures: const [FontFeature.tabularFigures()])),
            ),
        ],
      ),
    );
  }
}
