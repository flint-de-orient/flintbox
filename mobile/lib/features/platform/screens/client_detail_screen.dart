import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import '../widgets/client_sheets.dart';
import '../widgets/platform_widgets.dart';
import '../widgets/usage_card.dart';
import 'admin_clients_screen.dart';

// The expanded client panel of pages/AdminClients.tsx, as its own screen:
// description, figures, messages by channel, identity + booking link, and
// "Edit client". Reads the same list the Clients screen loaded.
class ClientDetailScreen extends ConsumerWidget {
  const ClientDetailScreen({super.key, required this.clientId});
  final String clientId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(clientsProvider);
    final client = value.valueOrNull?.clients.where((c) => c.id == clientId).firstOrNull;

    if (client == null) {
      return DetailScaffold(
        title: 'Client',
        body: value.isLoading
            ? const LoadingState()
            : value.hasError
                ? ErrorState(error: '${value.error}', onRetry: () => ref.read(clientsProvider.notifier).reload())
                : const EmptyState(icon: LucideIcons.building2, title: 'Client not found'),
      );
    }

    return DetailScaffold(
      title: client.name,
      body: PageBody(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        onRefresh: () => ref.read(clientsProvider.notifier).reload(),
        children: [
          ClientCard(client: client),
          const SizedBox(height: 16),
          UsageCard(client: client),
          const SizedBox(height: 16),
          _ClientDetails(client: client),
        ],
      ),
    );
  }
}

class _ClientDetails extends StatelessWidget {
  const _ClientDetails({required this.client});
  final Client client;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cl = client;
    final metrics = [
      ('Admin email', cl.adminEmail.isEmpty ? '—' : cl.adminEmail, LucideIcons.users),
      if (cl.category == 'realestate')
        ('Projects', '${nf(cl.projects)} · ${nf(cl.units)} ${cl.units == 1 ? 'unit' : 'units'}', LucideIcons.house),
      ('Contacts', nf(cl.contacts), LucideIcons.contact),
      ('Bookings', nf(cl.bookings), LucideIcons.calendarCheck),
      ('Last activity', relativeDay(cl.lastActivity), LucideIcons.clock),
    ];
    final identity = [
      ('Tenant id', cl.id),
      ('Tenant slug', cl.slug),
      ('Booking link', bookingUrl(cl.slug, cl.category)),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (cl.description.isNotEmpty) ...[
          _Tile(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const UpperLabel('Business description'),
                const SizedBox(height: 4),
                Text(cl.description, style: const TextStyle(fontSize: 14)),
              ],
            ),
          ),
          const SizedBox(height: 16),
        ],
        _Grid(children: [
          for (final (label, value, icon) in metrics) _Metric(label: label, value: value, icon: icon),
        ]),
        const SizedBox(height: 16),
        const UpperLabel('Messages by channel'),
        const SizedBox(height: 8),
        _Grid(children: [
          for (final ch in Channel.values) _ChannelTile(client: cl, channel: ch),
        ]),
        const SizedBox(height: 16),
        for (final (label, value) in identity) ...[
          _Tile(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                UpperLabel(label),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Expanded(
                      child: Text(value,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12, fontFamily: 'monospace')),
                    ),
                    const SizedBox(width: 8),
                    InkResponse(
                      radius: 18,
                      onTap: () => copyText(context, value, label),
                      child: Tooltip(
                        message: 'Copy $label',
                        child: Icon(LucideIcons.copy, size: 14, color: c.mutedForeground),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        const SizedBox(height: 4),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            label: 'Edit client',
            icon: LucideIcons.squarePen,
            variant: BtnVariant.outline,
            size: BtnSize.sm,
            onPressed: () => showEditClientSheet(context, cl),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          '${cl.createdAt != null ? 'Onboarded ${formatDate(cl.createdAt)} · ' : ''}'
          'The slug is fixed after creation — it is baked into booking links and inbound webhook routing. '
          'The category can be moved from Edit client.',
          style: TextStyle(fontSize: 11, color: c.mutedForeground),
        ),
      ],
    );
  }
}

// grid-cols-2 gap-3
class _Grid extends StatelessWidget {
  const _Grid({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final w = (box.maxWidth - 12) / 2;
        return Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [for (final child in children) SizedBox(width: w, child: child)],
        );
      });
}

// rounded-xl border border-border bg-background px-3.5 py-3
class _Tile extends StatelessWidget {
  const _Tile({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: child,
    );
  }
}

/// One figure in the client's detail grid.
class _Metric extends StatelessWidget {
  const _Metric({required this.label, required this.value, required this.icon});
  final String label, value;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return _Tile(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 14, color: c.mutedForeground),
              const SizedBox(width: 6),
              Flexible(child: UpperLabel(label)),
            ],
          ),
          const SizedBox(height: 4),
          Text(value, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

class _ChannelTile extends StatelessWidget {
  const _ChannelTile({required this.client, required this.channel});
  final Client client;
  final Channel channel;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final s = client.perChannel[channel] ?? const ChannelStat(0, 0);
    // Email has no inbound wiring to check; the others say when nothing is connected.
    final notWired = channel != Channel.email && client.channelsConfigured[channel] != true;
    final name = channel.name[0].toUpperCase() + channel.name.substring(1);
    return _Tile(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ChannelIcon(channel, size: 16, color: c.foreground),
              const SizedBox(width: 8),
              Text(name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
            ],
          ),
          const SizedBox(height: 6),
          Text(nf(s.messages),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()])),
          Text.rich(
            TextSpan(
              text: '${nf(s.contacts)} contact${s.contacts == 1 ? '' : 's'}',
              children: [
                if (notWired)
                  TextSpan(
                    text: ' · not wired',
                    style: TextStyle(color: isDark(context) ? Tw.amber400 : Tw.amber600),
                  ),
              ],
            ),
            style: TextStyle(fontSize: 11, color: c.mutedForeground),
          ),
        ],
      ),
    );
  }
}
