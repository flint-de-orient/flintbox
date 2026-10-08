import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../features/auth/models/session.dart';

// The app's counterpart of the web's localStorage keys (token, userId, …).
// Kept in the platform keychain/keystore rather than plain preferences, since
// the token grants access to the tenant's data for 30 days.
class SessionStorage {
  static const _key = 'session';
  // EncryptedSharedPreferences (Android keystore-backed). The v10 plugin's
  // cipher fallback lost the saved session on a cold start on Realme UI.
  final _store = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  Future<Session?> read() async {
    final String? raw;
    try {
      raw = await _store.read(key: _key);
    } catch (_) {
      // Keystore unreadable (e.g. after a backup restore): treat as signed out.
      return null;
    }
    if (raw == null) return null;
    try {
      return Session.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      await clear();
      return null;
    }
  }

  Future<void> write(Session s) => _store.write(key: _key, value: jsonEncode(s.toJson()));

  Future<void> clear() => _store.delete(key: _key);
}
