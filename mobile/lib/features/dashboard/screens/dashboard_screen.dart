import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/router/drill_down.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/tenant.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/dashboard_data.dart';
import '../widgets/closed_won_by_channel.dart';
import '../widgets/leads_timeline.dart';
import '../widgets/viz.dart';
import 'doctor_dashboard_screen.dart';

/// `/dashboard`: the clinic gets its appointments dashboard, everyone else the
/// lead overview (App.tsx picks between the two the same way).
class DashboardRoute extends ConsumerWidget {
  const DashboardRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authProvider).session;
    if (session != null && TenantFlags.of(session).medical) return const DoctorDashboardScreen();
    return const DashboardScreen();
  }
}

const _channels = [Channel.whatsapp, Channel.facebook, Channel.instagram, Channel.email];

// data/mockLeads.ts channelMeta labels.
const _channelLabel = {
  Channel.whatsapp: 'WhatsApp',
  Channel.facebook: 'Facebook',
  Channel.instagram: 'Instagram',
  Channel.email: 'Email',
};

Channel? _channelOf(String s) => Channel.values.where((c) => c.name == s).firstOrNull;

// pages/Dashboard.tsx — stat cards, lead history, closed-won, channels and recent leads.
class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final async = ref.watch(overviewProvider);
    final loading = async.isLoading && !async.hasValue;
    final data = async.valueOrNull ?? Overview.empty;

    Future<void> refresh() async {
      ref.invalidate(leadsTimelineProvider);
      ref.invalidate(closedWonProvider);
      ref.invalidate(overviewProvider);
      await ref.read(overviewProvider.future);
    }

    final stats = [
      ('Total Leads', data.totalLeads, LucideIcons.users),
      ('Active This Week', data.activeThisWeek, LucideIcons.messagesSquare),
      ('New This Week', data.newThisWeek, LucideIcons.tagPlus),
      ('Total Messages', data.totalMessages, LucideIcons.messagesSquare),
    ];

    return PageBody(
      onRefresh: refresh,
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
      children: [
        // The title sits in the top bar; the subtitle opens the page.
        Text('Overview of your leads and conversations across all channels.',
            style: TextStyle(fontSize: 14, color: c.mutedForeground)),
        const SizedBox(height: 16),

        // Stat cards, two per row.
        LayoutBuilder(builder: (context, box) {
          final w = (box.maxWidth - 12) / 2;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final (label, value, icon) in stats)
                SizedBox(width: w, child: _StatCard(label: label, value: loading ? '—' : fmtInt(value), icon: icon)),
            ],
          );
        }),
        const SizedBox(height: 24),

        // Lead history — how leads arrived over time and how many converted.
        const LeadsTimeline(),
        const SizedBox(height: 24),

        // Which channels actually close, one year at a time.
        const ClosedWonByChannel(),
        const SizedBox(height: 24),

        // Channel breakdown
        DashCard(
          clip: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              CardHeader(
                  title: 'Channels', trailing: _HeaderLink(label: 'View all', onTap: () => context.drillTo('/inbox'))),
              for (var i = 0; i < _channels.length; i++) ...[
                if (i > 0) Divider(height: 1, thickness: 1, color: c.border),
                _ChannelRow(channel: _channels[i], count: data.perChannel[_channels[i].name] ?? 0),
              ],
            ],
          ),
        ),
        const SizedBox(height: 24),

        // Recent leads
        DashCard(
          clip: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              CardHeader(
                  title: 'Recent Leads',
                  trailing: _HeaderLink(label: 'Open inbox', onTap: () => context.drillTo('/inbox'))),
              if (data.recent.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 40),
                  child: Text(loading ? 'Loading…' : 'No recent leads yet.',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                )
              else
                for (var i = 0; i < data.recent.length; i++) ...[
                  if (i > 0) Divider(height: 1, thickness: 1, color: c.border),
                  _RecentRow(lead: data.recent[i]),
                ],
            ],
          ),
        ),
      ],
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value, required this.icon});
  final String label, value;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return DashCard(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        child: Row(
          children: [
            Icon(icon, size: 20, color: c.mutedForeground),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(value,
                      style: TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w600,
                          height: 1.25,
                          letterSpacing: -0.4,
                          color: c.foreground,
                          fontFeatures: tabular)),
                  Text(label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HeaderLink extends StatelessWidget {
  const _HeaderLink({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(Radii.sm),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(label, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            const SizedBox(width: 4),
            Icon(LucideIcons.arrowRight, size: 12, color: c.mutedForeground),
          ],
        ),
      ),
    );
  }
}

class _ChannelRow extends StatelessWidget {
  const _ChannelRow({required this.channel, required this.count});
  final Channel channel;
  final int count;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: () => context.drillTo('/inbox/${channel.name}'),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(Radii.md)),
              child: Center(child: ChannelIcon(channel, size: 16, color: c.mutedForeground)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(_channelLabel[channel]!,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground)),
            ),
            Text('$count',
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground, fontFeatures: tabular)),
            const SizedBox(width: 8),
            Text('leads', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          ],
        ),
      ),
    );
  }
}

class _RecentRow extends StatelessWidget {
  const _RecentRow({required this.lead});
  final RecentLead lead;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final ch = _channelOf(lead.channel);
    return InkWell(
      onTap: () => context.drillTo('/inbox/${lead.channel}'),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          children: [
            UserAvatar(name: lead.name, size: 34),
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
                            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground)),
                      ),
                      if (ch != null) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(4)),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              ChannelIcon(ch, size: 10, color: c.mutedForeground),
                              const SizedBox(width: 4),
                              Text(_channelLabel[ch]!,
                                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w500, color: c.mutedForeground)),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(lead.lastMessage,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                ],
              ),
            ),
            if (lead.lastTimestamp.isNotEmpty) ...[
              const SizedBox(width: 8),
              Text(formatRelative(lead.lastTimestamp), style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            ],
          ],
        ),
      ),
    );
  }
}
