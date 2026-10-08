import 'package:go_router/go_router.dart';

import 'data/template_models.dart';
import 'screens/template_broadcast_screen.dart';
import 'screens/template_builder_screen.dart';
import 'screens/templates_screen.dart';

// Routes owned by the templates feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
final templatesShellRoutes = <GoRoute>[
  GoRoute(path: '/templates', pageBuilder: (_, __) => const NoTransitionPage(child: TemplatesScreen())),
];

final templatesFullRoutes = <GoRoute>[
  // TemplateBuilder.tsx — `extra` is the template to edit; none creates a new one.
  // Pops with the saved MessageTemplate.
  GoRoute(
    path: '/templates/builder',
    builder: (_, st) => TemplateBuilderScreen(template: st.extra is MessageTemplate ? st.extra as MessageTemplate : null),
  ),
  // TemplateBroadcast.tsx
  GoRoute(path: '/templates/broadcast', builder: (_, __) => const TemplateBroadcastScreen()),
];
