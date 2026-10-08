import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../features/auth/auth_controller.dart';

// AppLayout.tsx runs refreshTenantSettings() on mount, so settings changed
// since this session signed in — a category moved in the admin panel, a send
// webhook added there or in the server's .env — reach it without a fresh login.
// The signed-in user's own record is re-read at the same time, so the drawer
// shows the photo that is actually stored for them.
//
// A web page load is the phone's app launch, plus every return to the
// foreground: the panel is usually edited while the client's phone is in a
// pocket, and coming back is when they would notice.
class TenantSync {
  TenantSync(this._ref) {
    _refresh();
    _life = AppLifecycleListener(onResume: _refresh);
    _ref.listen<String?>(authProvider.select((a) => a.session?.token), (prev, next) {
      if (next != null && next != prev) _refresh(); // signed in, or restored at startup
    });
  }

  final Ref _ref;
  late final AppLifecycleListener _life;

  void _refresh() {
    if (_ref.read(authProvider).session == null) return;
    final auth = _ref.read(authProvider.notifier);
    auth.refreshTenantSettings();
    auth.refreshProfile();
  }

  void dispose() => _life.dispose();
}

/// Watched by the app shell, so it lives for as long as someone is signed in.
final tenantSyncProvider = Provider<TenantSync>((ref) {
  final sync = TenantSync(ref);
  ref.onDispose(sync.dispose);
  return sync;
});
