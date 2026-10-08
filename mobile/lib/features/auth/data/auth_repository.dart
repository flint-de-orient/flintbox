import '../../../core/api/api_client.dart';
import '../models/session.dart';

class AuthRepository {
  AuthRepository(this._api);
  final ApiClient _api;

  // Same request as Login.tsx: role is sent only from the per-role screens,
  // and the server rejects an account that came through the wrong door.
  Future<Session> login({required String email, required String password, String? role}) async {
    try {
      final res = await _api.dio.post('/profile/login', data: {
        'email': email,
        'password': password,
        if (role != null) 'role': role,
      });
      return Session.fromLogin(res.data as Map<String, dynamic>);
    } catch (e) {
      throw ApiClient.messageOf(e, failed: 'Invalid credentials');
    }
  }
}
