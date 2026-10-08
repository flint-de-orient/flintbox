import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../notifications/notifications_controller.dart';
import 'data/auth_repository.dart';
import 'models/session.dart';

class AuthState {
  const AuthState({this.session, this.restoring = true});
  final Session? session;
  // True until the saved session has been read at startup, so the router
  // doesn't flash the sign-in screen for an already signed-in user.
  final bool restoring;

  bool get signedIn => session != null;
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    _restore();
    return const AuthState();
  }

  Future<void> _restore() async {
    final s = await ref.read(sessionStorageProvider).read();
    state = AuthState(session: s, restoring: false);
  }

  /// Throws the server's error text on failure, for the screen to show.
  Future<Session> login({required String email, required String password, String? role}) async {
    final s = await AuthRepository(ref.read(apiProvider)).login(
      email: email,
      password: password,
      role: role,
    );
    await ref.read(sessionStorageProvider).write(s);
    state = AuthState(session: s, restoring: false);
    return s;
  }

  /// Settings saved a new name/email/photo: show it in the drawer without a
  /// fresh login, as the web does with its profile-updated event.
  Future<void> updateProfile({String? name, String? email, String? avatarUrl}) async {
    final s = state.session;
    if (s == null) return;
    final next = s.copyWith(name: name, email: email, avatarUrl: avatarUrl);
    await ref.read(sessionStorageProvider).write(next);
    state = AuthState(session: next, restoring: false);
  }

  /// lib/tenant.ts refreshTenantSettings(): re-reads this session's tenant
  /// settings from the server and stores them.
  ///
  /// Login is not the only moment these can change. A category moved from the
  /// admin panel, or a send webhook added there or in the server's .env, has to
  /// reach someone who is already signed in — otherwise they keep the old
  /// interface, and sending stays switched off, until they think to log out.
  Future<void> refreshTenantSettings() async {
    final s = state.session;
    if (s == null) return;
    final Map data;
    try {
      final res = await ref.read(apiProvider).dio.get('/profile/tenant');
      if (res.data is! Map) return;
      data = res.data as Map;
    } catch (_) {
      return; // offline or logged out: keep whatever login left behind
    }
    // An answer for a session that has since gone, or signed in again, is stale.
    if (state.session?.token != s.token) return;

    final slug = '${data['tenant_slug'] ?? s.tenantSlug}';
    final storedCategory = '${data['tenant_category'] ?? ''}';
    final category = storedCategory.isEmpty ? 'college' : storedCategory;
    final webhook = '${data['tenant_webhook'] ?? ''}';
    if (slug == s.tenantSlug && category == s.tenantCategory && webhook == s.tenantWebhook) return;

    final next = s.copyWith(tenantSlug: slug, tenantCategory: category, tenantWebhook: webhook);
    await ref.read(sessionStorageProvider).write(next);
    if (state.session?.token != s.token) return;
    state = AuthState(session: next, restoring: false);
  }

  /// Re-reads the signed-in Admin's own record, so a photo, name or email
  /// changed from the web — or from this app's Settings on another device —
  /// shows in the drawer without a fresh login.
  ///
  /// Admins only: GET /profile answers with the tenant's Admin record whoever
  /// asks, so for an employee it would be somebody else's details.
  Future<void> refreshProfile() async {
    final s = state.session;
    if (s == null || !s.isAdmin) return;
    final Map data;
    try {
      final res = await ref.read(apiProvider).dio.get('/profile');
      if (res.data is! Map) return;
      data = res.data as Map;
    } catch (_) {
      return; // offline, or the account is gone: keep what login left behind
    }
    if (state.session?.token != s.token) return; // a different session answered

    // Only what the record actually carries is taken: a body without these
    // keys is not an answer about this user, and must not blank their photo.
    if (!data.containsKey('name') && !data.containsKey('email')) return;
    final name = data.containsKey('name') ? '${data['name'] ?? ''}' : s.name;
    final email = data.containsKey('email') ? '${data['email'] ?? ''}' : s.email;
    final avatarUrl = data.containsKey('avatarUrl') ? '${data['avatarUrl'] ?? ''}' : s.avatarUrl;
    if (name == s.name && email == s.email && avatarUrl == s.avatarUrl) return;

    final next = s.copyWith(name: name, email: email, avatarUrl: avatarUrl);
    await ref.read(sessionStorageProvider).write(next);
    if (state.session?.token != s.token) return;
    state = AuthState(session: next, restoring: false);
  }

  Future<void> logout() async {
    await ref.read(sessionStorageProvider).clear();
    // Dismissed reminders name the customer they were about, so they go too.
    await clearStoredDismissals();
    state = const AuthState(restoring: false);
  }
}

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);
