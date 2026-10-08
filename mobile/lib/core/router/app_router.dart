import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/auth_controller.dart';
import '../../features/auth/login_role.dart';
import '../../features/auth/screens/login_screen.dart';
import '../../features/auth/screens/sign_in_screen.dart';
import '../../features/dashboard/dashboard_routes.dart';
import '../../features/inbox/inbox_routes.dart';
import '../../features/whatsapp/whatsapp_routes.dart';
import '../../features/leads/leads_routes.dart';
import '../../features/contacts/contacts_routes.dart';
import '../../features/schedule/schedule_routes.dart';
import '../../features/templates/templates_routes.dart';
import '../../features/settings/settings_routes.dart';
import '../../features/platform/platform_routes.dart';
import '../../shared/layout/app_shell.dart';
import '../tenant.dart';

// Route paths match App.tsx so a screen here and a page there share a name.
const _adminOnly = {
  '/dashboard', '/leads', '/leads/whatsapp', '/leads/facebook', '/leads/email', '/leads/instagram',
  '/schedule-leads', '/clients', '/template-requests', '/templates',
};

// The screens pushed over the shell from an admin-only one: the project
// editor, the template builder and broadcast, a client and a template request.
// AdminRoute wraps these on the web too.
const _adminOnlyPrefixes = ['/leads/projects', '/templates/', '/clients/', '/template-requests/'];

// Re-runs the redirect whenever the session changes (login, logout, 401).
class _AuthListenable extends ChangeNotifier {
  _AuthListenable(Ref ref) {
    ref.listen(authProvider, (_, __) => notifyListeners());
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = _AuthListenable(ref);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/signin',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authProvider);
      if (auth.restoring) return null;
      final loc = state.matchedLocation;
      final onAuthPage = loc == '/signin' || loc.startsWith('/login');
      final s = auth.session;

      if (s == null) return onAuthPage ? null : '/signin';

      // Land where the account can actually work, as Login.tsx does.
      final home = homeFor(s);
      if (onAuthPage) return home;
      // AdminRoute: employees are sent to their inbox.
      if (!s.isAdmin && (_adminOnly.contains(loc) || _adminOnlyPrefixes.any(loc.startsWith))) return '/inbox';
      // App.tsx renders AdminClients on /dashboard for the platform tenant.
      if (TenantFlags.of(s).platform && loc == '/dashboard') return '/clients';
      return null;
    },
    routes: [
      GoRoute(path: '/signin', builder: (_, __) => const SignInScreen()),
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(
        path: '/login/:role',
        builder: (_, st) => LoginScreen(role: LoginRole.fromPath(st.pathParameters['role'])),
      ),
      ShellRoute(
        builder: (_, st, child) => AppShell(location: st.matchedLocation, child: child),
        routes: [
          ...dashboardShellRoutes,
          ...inboxShellRoutes,
          ...whatsappShellRoutes,
          ...leadsShellRoutes,
          ...contactsShellRoutes,
          ...scheduleShellRoutes,
          ...templatesShellRoutes,
          ...settingsShellRoutes,
          ...platformShellRoutes,
        ],
      ),
      ...dashboardFullRoutes,
      ...inboxFullRoutes,
      ...whatsappFullRoutes,
      ...leadsFullRoutes,
      ...contactsFullRoutes,
      ...scheduleFullRoutes,
      ...templatesFullRoutes,
      ...settingsFullRoutes,
      ...platformFullRoutes,
    ],
  );
});
