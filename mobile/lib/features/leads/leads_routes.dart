import 'package:flutter/foundation.dart';
import 'package:go_router/go_router.dart';

import '../../shared/ui/ui.dart';
import 'screens/channel_leads_screen.dart';
import 'screens/leads_box_screen.dart';
import 'screens/project_editor_screen.dart';

// Routes owned by the leads feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
final leadsShellRoutes = <GoRoute>[
  // AppointmentSetting (medical), Listings (property) or Leads Box — see LeadsHomeScreen.
  GoRoute(path: '/leads', pageBuilder: (_, __) => const NoTransitionPage(child: LeadsHomeScreen())),
  GoRoute(
    path: '/leads/whatsapp',
    pageBuilder: (_, __) => const NoTransitionPage(
        child: ChannelLeadsScreen(key: ValueKey(Channel.whatsapp), channel: Channel.whatsapp),
      ),
  ),
  GoRoute(
    path: '/leads/facebook',
    pageBuilder: (_, __) => const NoTransitionPage(
        child: ChannelLeadsScreen(key: ValueKey(Channel.facebook), channel: Channel.facebook),
      ),
  ),
  GoRoute(
    path: '/leads/instagram',
    pageBuilder: (_, __) => const NoTransitionPage(
        child: ChannelLeadsScreen(key: ValueKey(Channel.instagram), channel: Channel.instagram),
      ),
  ),
  GoRoute(
    path: '/leads/email',
    pageBuilder: (_, __) => const NoTransitionPage(
        child: ChannelLeadsScreen(key: ValueKey(Channel.email), channel: Channel.email),
      ),
  ),
];

// The Listings page's ProjectDialog, as a full screen.
//   /leads/projects/new                        → create
//   /leads/projects/:projectId?tab=units&unit= → edit (optionally straight into a unit)
final leadsFullRoutes = <GoRoute>[
  GoRoute(path: '/leads/projects/new', builder: (_, __) => const ProjectEditorScreen()),
  GoRoute(
    path: '/leads/projects/:projectId',
    builder: (_, st) => ProjectEditorScreen(
      projectId: st.pathParameters['projectId'],
      initialTab: st.uri.queryParameters['tab'] ?? 'details',
      focusUnitId: st.uri.queryParameters['unit'],
    ),
  ),
];
