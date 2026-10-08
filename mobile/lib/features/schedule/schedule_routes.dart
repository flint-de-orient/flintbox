import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/tenant.dart';
import '../auth/auth_controller.dart';
import 'screens/doctor_appointments_screen.dart';
import 'screens/schedule_leads_screen.dart';

// Routes owned by the schedule feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
final scheduleShellRoutes = <GoRoute>[
  GoRoute(path: '/schedule-leads', pageBuilder: (_, __) => const NoTransitionPage(child: SchedulePage())),
];

// Details, add/edit and reschedule are sheets over the list (the web's dialogs),
// so nothing is pushed as a full route.
final scheduleFullRoutes = <GoRoute>[];

/// App.tsx: /schedule-leads renders DoctorAppointments for medical tenants
/// ("Register Appointment"), otherwise ScheduleLeads ("Register Leads" /
/// "Schedule Booking").
class SchedulePage extends ConsumerWidget {
  const SchedulePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(authProvider).session;
    if (session == null) return const SizedBox.shrink();
    return TenantFlags.of(session).medical ? const DoctorAppointmentsScreen() : const ScheduleLeadsScreen();
  }
}
