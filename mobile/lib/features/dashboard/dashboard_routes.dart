import 'package:go_router/go_router.dart';

import 'screens/dashboard_screen.dart';

// Routes owned by the dashboard feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
final dashboardShellRoutes = <GoRoute>[
  // Dashboard.tsx, or DoctorDashboard.tsx for the clinic tenant.
  GoRoute(path: '/dashboard', pageBuilder: (_, __) => const NoTransitionPage(child: DashboardRoute())),
];

final dashboardFullRoutes = <GoRoute>[];
