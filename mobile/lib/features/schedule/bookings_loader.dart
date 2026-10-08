import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../../core/socket/socket_service.dart';
import 'data/schedule_api.dart';

/// The list state both pages keep: fetchLeads(silent) on mount, every 15s and
/// on focus (here: app resume), as the web's useEffect does. The rows live in
/// widget state, not a provider, because both pages patch them in place after
/// a save, exactly like the web's setLeads(prev => …).
mixin BookingsLoader<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  List<Booking> leads = const [];
  bool loading = true;
  String error = '';

  /// While true, background refreshes are skipped so a row being edited isn't
  /// overwritten underneath the form (the web's formOpenRef).
  bool pauseSilentRefresh = false;

  Timer? _poll;
  AppLifecycleListener? _life;
  void Function()? _unsubSocket;

  ScheduleApi get scheduleApi => ScheduleApi(ref.read(apiProvider).dio);

  @override
  void initState() {
    super.initState();
    fetchLeads();
    // Auto-refresh so new applications appear without a manual refresh.
    _poll = Timer.periodic(const Duration(seconds: 15), (_) => fetchLeads(silent: true));
    _life = AppLifecycleListener(onResume: () => fetchLeads(silent: true));
    // The server announces new and edited bookings to the tenant room; pick
    // them up straight away instead of waiting for the next poll.
    _unsubSocket = ref.read(socketProvider)?.on('schedule_booked', (_) {
      if (mounted) fetchLeads(silent: true);
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _life?.dispose();
    _unsubSocket?.call();
    super.dispose();
  }

  /// silent = background auto-refresh (no skeleton flash / error message).
  Future<void> fetchLeads({bool silent = false}) async {
    if (silent && pauseSilentRefresh) return;
    // initState calls this with loading already true, before setState is allowed.
    if (!silent && !loading) setState(() => loading = true);
    if (error.isNotEmpty) setState(() => error = '');
    try {
      final rows = await scheduleApi.list();
      if (!mounted) return;
      setState(() => leads = rows);
    } catch (_) {
      if (!silent && mounted) setState(() => error = 'Could not load applications. Make sure the backend is running.');
    } finally {
      if (!silent && mounted) setState(() => loading = false);
    }
  }

  /// Pull-to-refresh: a visible reload that keeps the list on screen.
  Future<void> refresh() async {
    try {
      final rows = await scheduleApi.list();
      if (mounted) {
        setState(() {
          leads = rows;
          error = '';
        });
      }
    } catch (_) {
      if (mounted) setState(() => error = 'Could not load applications. Make sure the backend is running.');
    }
  }
}
