import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/router/drill_down.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/tenant.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../widgets/leads_widgets.dart';
import 'appointment_setting_screen.dart';
import 'listings_screen.dart';

// What /leads shows: AppointmentSetting for medical tenants, the unit
// inventory ("Listings") for property tenants, else the Leads Box cards.
class LeadsHomeScreen extends ConsumerWidget {
  const LeadsHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authProvider).session;
    if (session == null) return const SizedBox.shrink();
    final t = TenantFlags.of(session);
    if (t.medical) return const AppointmentSettingScreen();
    if (t.siteVisit) return const ListingsScreen();
    return const LeadsBoxScreen();
  }
}

class _ChannelCard {
  const _ChannelCard(this.label, this.route, this.apiPath, this.channel);
  final String label, route, apiPath;
  final Channel channel;
}

const _channels = [
  _ChannelCard('Facebook Leads', '/leads/facebook', '/fb/conversations', Channel.facebook),
  _ChannelCard('Instagram Leads', '/leads/instagram', '/insta/conversations', Channel.instagram),
  _ChannelCard('WhatsApp Leads', '/leads/whatsapp', '/wp/conversations', Channel.whatsapp),
  _ChannelCard('Email Leads', '/leads/email', '/conversations', Channel.email),
];

// Conversation count per card; a channel that fails just shows 0.
final _leadCountsProvider = FutureProvider.autoDispose<Map<String, int>>((ref) async {
  final dio = ref.read(apiProvider).dio;
  final counts = <String, int>{};
  await Future.wait(_channels.map((ch) async {
    try {
      final res = await dio.get(ch.apiPath);
      if (res.data is List) counts[ch.label] = (res.data as List).length;
    } catch (_) {}
  }));
  return counts;
});

// pages/LeadsBox.tsx — "All your leads across every channel in one place."
class LeadsBoxScreen extends ConsumerWidget {
  const LeadsBoxScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final counts = ref.watch(_leadCountsProvider).valueOrNull ?? const {};
    return PageBody(
      onRefresh: () => ref.refresh(_leadCountsProvider.future),
      children: [
        Text('All your leads across every channel in one place.',
            style: TextStyle(fontSize: 14, color: c.mutedForeground)),
        const SizedBox(height: 24),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 0.98,
          children: [
            for (final ch in _channels)
              _ChannelTile(card: ch, count: counts[ch.label] ?? 0, onTap: () => context.drillTo(ch.route)),
          ],
        ),
      ],
    );
  }
}

// The web keeps these cards on a fixed slate palette in both themes.
class _ChannelTile extends StatelessWidget {
  const _ChannelTile({required this.card, required this.count, required this.onTap});
  final _ChannelCard card;
  final int count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: Tw.slate200),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Tw.slate50, Tw.slate100],
            ),
            boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Stack(
            children: [
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: Tw.slate200,
                        borderRadius: BorderRadius.circular(Radii.lg),
                        boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                      ),
                      child: Center(child: ChannelIcon(card.channel, size: 24, color: Tw.slate600)),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(card.label,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: Tw.gray600)),
                        const SizedBox(height: 2),
                        Text('$count',
                            style: const TextStyle(
                                fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.5, color: Tw.slate700)),
                        const SizedBox(height: 4),
                        Text(count == 1 ? 'conversation' : 'conversations',
                            style: const TextStyle(fontSize: 11, color: Tw.gray400)),
                      ],
                    ),
                  ],
                ),
              ),
              const Positioned(
                right: 12,
                top: 12,
                child: Icon(LucideIcons.arrowUpRight, size: 16, color: Tw.slate700),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
