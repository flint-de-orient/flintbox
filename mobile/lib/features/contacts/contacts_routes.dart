import 'package:go_router/go_router.dart';

import 'screens/contacts_screen.dart';
import 'screens/customers_screen.dart';

// Routes owned by the contacts feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
//
// Reusable pieces other features can import:
//   widgets/contact_follow_up.dart — ContactFollowUp (chat header notes + status)
//   widgets/leads_timeline.dart    — LeadsTimeline (Dashboard lead history)
final contactsShellRoutes = <GoRoute>[
  GoRoute(path: '/contacts', pageBuilder: (_, __) => const NoTransitionPage(child: ContactsScreen())),
  GoRoute(path: '/inbox/customers', pageBuilder: (_, __) => const NoTransitionPage(child: CustomersScreen())),
];

// Add / edit / import are bottom sheets over the list, as dialogs on the web,
// so the feature needs no full-screen routes of its own.
final contactsFullRoutes = <GoRoute>[];
