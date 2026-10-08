import 'package:go_router/go_router.dart';

import 'settings_screen.dart';

// Routes owned by the settings feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
final settingsShellRoutes = <GoRoute>[
  GoRoute(path: '/settings', pageBuilder: (_, __) => const NoTransitionPage(child: SettingsScreen())),
];

final settingsFullRoutes = <GoRoute>[];
