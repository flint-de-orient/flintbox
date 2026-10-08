import 'package:flutter/widgets.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/tenant.dart';
import '../../features/auth/models/session.dart';
import '../widgets/channel_icon.dart';

class NavItem {
  const NavItem(this.path, this.label, this.icon);
  final String path, label;
  final IconData icon;
}

class ChannelNavItem {
  const ChannelNavItem(this.path, this.label, this.channel, this.countPath);
  final String path, label;
  final Channel channel;
  final String countPath; // admin: list whose length is the badge
}

// Same lists and per-tenant renames as components/layout/AppLayout.tsx.
List<NavItem> mainNavFor(Session s) {
  final t = TenantFlags.of(s);
  if (t.platform) {
    return const [
      NavItem('/clients', 'Clients', LucideIcons.building2),
      NavItem('/template-requests', 'Templates', LucideIcons.layoutTemplate),
      NavItem('/settings', 'Settings', LucideIcons.settings),
    ];
  }
  if (!s.isAdmin) {
    return const [
      NavItem('/inbox', 'My Conversations', LucideIcons.inbox),
      NavItem('/contacts', 'My Leads', LucideIcons.users),
    ];
  }
  return [
    const NavItem('/dashboard', 'Dashboard', LucideIcons.layoutDashboard),
    t.medical
        ? const NavItem('/leads', 'Appointment Setting', LucideIcons.stethoscope)
        : NavItem('/leads', t.siteVisit ? 'Listings' : 'Leads Box', LucideIcons.bookOpen),
    const NavItem('/inbox', 'Unified Inbox', LucideIcons.inbox),
    // Every client keeps a customers list, whatever they sell.
    const NavItem('/inbox/customers', 'Customers', LucideIcons.userCheck),
    const NavItem('/contacts', 'Contacts', LucideIcons.users),
    const NavItem('/settings', 'Settings', LucideIcons.settings),
    const NavItem('/templates', 'Template', LucideIcons.layoutTemplate),
    NavItem(
      '/schedule-leads',
      t.medical ? 'Register Appointment' : (t.siteVisit ? 'Schedule Booking' : 'Register Leads'),
      LucideIcons.calendarDays,
    ),
  ];
}

const channelNav = [
  ChannelNavItem('/inbox/whatsapp', 'WhatsApp', Channel.whatsapp, '/wp/conversations'),
  ChannelNavItem('/inbox/facebook', 'Facebook', Channel.facebook, '/fb/conversations'),
  ChannelNavItem('/inbox/instagram', 'Instagram', Channel.instagram, '/insta/conversations'),
  ChannelNavItem('/inbox/email', 'Email', Channel.email, '/conversations'),
];
