import 'package:dio/dio.dart';

import '../config/env.dart';

// Counterpart of message-unity/src/lib/apiClient.ts: every backend request
// carries the bearer token and tenant id. A 401 means the token expired or was
// revoked, so the session is dropped and the router sends the user to sign in.
class ApiClient {
  ApiClient({
    required String? Function() token,
    required String? Function() tenantId,
    required void Function() onUnauthorized,
  }) : dio = Dio(BaseOptions(
          baseUrl: Env.apiBaseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 30),
          headers: {'Content-Type': 'application/json'},
        )) {
    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        final t = token();
        final tid = tenantId();
        if (t != null) options.headers['Authorization'] = 'Bearer $t';
        if (tid != null) options.headers['x-tenant-id'] = tid;
        handler.next(options);
      },
      onError: (e, handler) {
        // Login itself answers 401 for a wrong password — that is not an expiry.
        final isLogin = e.requestOptions.path.endsWith('/profile/login');
        if (e.response?.statusCode == 401 && !isLogin) onUnauthorized();
        handler.next(e);
      },
    ));
  }

  final Dio dio;

  // The backend answers errors as { error: "…" }; surface that text like the web toast does.
  static String messageOf(
    Object e, {
    String offline = 'Could not reach server',
    String failed = 'Something went wrong',
  }) {
    if (e is DioException) {
      if (e.response == null) return offline;
      final data = e.response!.data;
      if (data is Map && data['error'] is String) return data['error'] as String;
    }
    return failed;
  }
}
