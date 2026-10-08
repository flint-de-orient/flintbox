import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/providers.dart';
import '../../core/tenant.dart';
import '../../core/tenant_sync.dart';
import '../../core/theme/app_colors.dart';
import '../../features/auth/auth_controller.dart';
import '../../features/auth/models/session.dart';
import '../../features/notifications/notification_bell.dart';
import '../../features/notifications/reminder_alarms.dart';
import '../widgets/app_logo.dart';
import '../widgets/profile_avatar.dart';
import '../widgets/aurora_background.dart';
import '../widgets/channel_icon.dart';
import 'nav_items.dart';

// Badge counts per channel, as AppLayout.fetchChannelCounts computes them.
final channelCountsProvider = FutureProvider.autoDispose<Map<Channel, int>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || TenantFlags.of(session).platform) return {};
  final dio = ref.read(apiProvider).dio;
  final counts = <Channel, int>{};

  if (session.isAdmin) {
    // Admin: total deduped conversations per channel.
    await Future.wait(
      channelNav.map((ch) async {
        try {
          final res = await dio.get(ch.countPath);
          if (res.data is List) counts[ch.channel] = (res.data as List).length;
        } catch (_) {}
      }),
    );
  } else {
    // Employee: leads the admin assigned to them, grouped by channel.
    try {
      final res = await dio.get('/assignments/employee/${session.userId}');
      if (res.data is List) {
        for (final a in res.data as List) {
          final ch = Channel.values.where((c) => c.name == a['channel']).firstOrNull;
          if (ch != null) counts[ch] = (counts[ch] ?? 0) + 1;
        }
      }
    } catch (_) {}
  }
  return counts;
});

// Titles for routes that are not in the drawer.
const _subTitles = {
  '/leads/whatsapp': 'WhatsApp Leads',
  '/leads/facebook': 'Facebook Leads',
  '/leads/instagram': 'Instagram Leads',
  '/leads/email': 'Email Leads',
  '/inbox': 'Inbox',
};

// components/layout/AppLayout.tsx at phone width: the sidebar becomes a
// drawer behind a hamburger, and the page sits on the aurora background.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.location, required this.child});
  final String location;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final session = ref.watch(authProvider).session;
    if (session == null) return const SizedBox.shrink();
    // Keeps this session's tenant settings in step with the admin panel.
    ref.watch(tenantSyncProvider);
    // Hands due reminders to Android, so they arrive with the app closed.
    ref.watch(reminderAlarmsProvider);

    final nav = mainNavFor(session);
    final title =
        [
          ...nav.map((n) => (n.path, n.label)),
          ...channelNav.map((n) => (n.path, n.label)),
        ].where((e) => e.$1 == location).map((e) => e.$2).firstOrNull ??
        _subTitles[location] ??
        '';

    // Android's rule for a drawer app: back from a drawer screen returns to the
    // home one, and only there does it leave the app. Without this, opening
    // Settings from the drawer and pressing back closed FlintBox outright.
    final home = homeFor(session);
    final router = GoRouter.of(context);
    return PopScope(
      canPop: location == home && !router.canPop(),
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (router.canPop()) {
          router.pop(); // a screen opened on top of this one
        } else if (location != home) {
          context.go(home);
        }
      },
      child: Scaffold(
        backgroundColor: c.background,
        drawerScrimColor: c.foreground.withValues(alpha: 0.3), // bg-foreground/30
        drawer: _Sidebar(session: session, nav: nav, location: location),
        body: AuroraBackground(
          child: SafeArea(
            bottom: false,
            child: Column(
              children: [
                // header: min-h-14 py-2. The web's px-4 (32px on its scale) is 20 here
                // plus the IconButton's own 12px, so the icons line up the same.
                ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 56),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                    child: Row(
                      children: [
                        Builder(
                          builder:
                              (ctx) => IconButton(
                                tooltip: 'Open menu',
                                icon: Icon(LucideIcons.menu, size: 20, color: c.foreground),
                                onPressed: () => Scaffold.of(ctx).openDrawer(),
                              ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            title,
                            style: Theme.of(context).textTheme.titleLarge,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const NotificationBell(),
                      ],
                    ),
                  ),
                ),
                Expanded(child: child),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Sidebar extends ConsumerWidget {
  const _Sidebar({required this.session, required this.nav, required this.location});
  final Session session;
  final List<NavItem> nav;
  final String location;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final platform = TenantFlags.of(session).platform;
    final counts = ref.watch(channelCountsProvider).valueOrNull ?? const {};

    void go(String path) {
      Navigator.of(context).pop();
      if (path != location) context.go(path);
    }

    return Drawer(
      width: 288, // w-72
      backgroundColor: c.sidebar,
      shape: Border(right: BorderSide(color: c.sidebarBorder)),
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(padding: EdgeInsets.symmetric(horizontal: 20, vertical: 24), child: AppLogo()),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 16),
                children: [
                  for (final item in nav) ...[
                    _NavTile(
                      label: item.label,
                      leading: Icon(item.icon, size: 16),
                      active: item.path == location,
                      onTap: () => go(item.path),
                    ),
                    const SizedBox(height: 9),
                  ],
                  if (!platform) ...[
                    const SizedBox(height: 7),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(24, 0, 24, 6),
                      child: Text(
                        'CHANNELS',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          letterSpacing: 0.55,
                          color: c.mutedForeground,
                        ),
                      ),
                    ),
                    for (final ch in channelNav) ...[
                      _NavTile(
                        label: ch.label,
                        leading: ChannelIcon(ch.channel, color: c.sidebarForeground.withValues(alpha: 0.6)),
                        active: ch.path == location,
                        count: counts[ch.channel] ?? 0,
                        onTap: () => go(ch.path),
                      ),
                      const SizedBox(height: 8),
                    ],
                  ],
                ],
              ),
            ),
            _UserStrip(session: session, onOpenSettings: () => go('/settings')),
          ],
        ),
      ),
    );
  }
}

class _NavTile extends StatelessWidget {
  const _NavTile({
    required this.label,
    required this.leading,
    required this.active,
    required this.onTap,
    this.count = 0,
  });

  final String label;
  final Widget leading;
  final bool active;
  final int count;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fg = active ? Colors.white : c.sidebarForeground;
    return Material(
      color: active ? Brand.secondary : Colors.transparent,
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        hoverColor: c.sidebarAccent,
        highlightColor: c.sidebarAccent,
        splashColor: c.sidebarAccent,
        onTap: onTap,
        child: Padding(
          // px-3 py-[8px]; gap-3
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 8),
          child: IconTheme.merge(
            data: IconThemeData(color: fg),
            child: Row(
              children: [
                leading,
                const SizedBox(width: 24),
                Expanded(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: fg),
                  ),
                ),
                if (count > 0)
                  Container(
                    constraints: const BoxConstraints(minWidth: 20),
                    height: 20,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: Brand.secondary, borderRadius: BorderRadius.circular(999)),
                    child: Text(
                      '$count',
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// Bottom profile strip from the design brief, with sign-out. The phone has no
// other way out until Settings is built.
/// Who is signed in, their photo from their user record, and the way out.
/// Tapping the name opens Settings, which is where that photo is changed.
class _UserStrip extends ConsumerWidget {
  const _UserStrip({required this.session, required this.onOpenSettings});
  final Session session;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    return Container(
      decoration: BoxDecoration(border: Border(top: BorderSide(color: c.sidebarBorder))),
      child: Row(
        children: [
          Expanded(
            child: Semantics(
              button: true,
              label: 'Open settings for ${session.name}',
              child: InkWell(
                onTap: onOpenSettings,
                hoverColor: c.sidebarAccent,
                highlightColor: c.sidebarAccent,
                splashColor: c.sidebarAccent,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 8, 12),
                  child: Row(
                    children: [
                      // The photo saved on this user's record, as Settings shows it.
                      ProfileAvatar(src: session.avatarUrl, size: 36),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              session.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: c.sidebarAccentForeground,
                              ),
                            ),
                            Text(
                              session.email,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 12, color: c.sidebarForeground.withValues(alpha: 0.6)),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: IconButton(
              tooltip: 'Sign out',
              icon: Icon(LucideIcons.logOut, size: 18, color: c.sidebarForeground),
              onPressed: () => ref.read(authProvider.notifier).logout(),
            ),
          ),
        ],
      ),
    );
  }
}
