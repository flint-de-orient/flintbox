import 'package:go_router/go_router.dart';

import 'screens/admin_clients_screen.dart';
import 'screens/admin_templates_screen.dart';
import 'screens/client_detail_screen.dart';
import 'screens/template_request_screen.dart';

// Routes owned by the platform feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail screens — the web
// opens these rows out in place, a phone gives them the whole screen).
final platformShellRoutes = <GoRoute>[
  GoRoute(path: '/clients', pageBuilder: (_, __) => const NoTransitionPage(child: AdminClientsScreen())),
  GoRoute(path: '/template-requests', pageBuilder: (_, __) => const NoTransitionPage(child: AdminTemplatesScreen())),
];

final platformFullRoutes = <GoRoute>[
  GoRoute(
    path: '/clients/:id',
    builder: (_, st) => ClientDetailScreen(clientId: st.pathParameters['id']!),
  ),
  GoRoute(
    path: '/template-requests/:id',
    builder: (_, st) => TemplateRequestScreen(templateId: st.pathParameters['id']!),
  ),
];
