import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/providers.dart';
import '../auth/auth_controller.dart';

// The requests pages/Settings.tsx makes (backend: routes/profile.js).

class Profile {
  const Profile({required this.name, required this.email, required this.role, required this.avatarUrl});
  final String name, email, role, avatarUrl;

  factory Profile.fromJson(Map j) => Profile(
        name: '${j['name'] ?? ''}',
        email: '${j['email'] ?? ''}',
        role: '${j['role'] ?? 'Admin'}',
        avatarUrl: '${j['avatarUrl'] ?? ''}',
      );
}

class Employee {
  const Employee({required this.id, required this.name, required this.email});
  final String id, name, email;

  factory Employee.fromJson(Map j) => Employee(id: '${j['_id']}', name: '${j['name'] ?? ''}', email: '${j['email'] ?? ''}');
}

class SettingsApi {
  SettingsApi(this._dio);
  final Dio _dio;

  /// GET /profile — the tenant's Admin record (the server reads the Admin, whoever asks).
  Future<Profile> profile() async => Profile.fromJson((await _dio.get('/profile')).data as Map);

  /// PUT /profile. Answers { success, data } or { error }.
  Future<void> saveProfile({required String name, required String email, required String avatarUrl}) async {
    final res = await _dio.put('/profile', data: {'name': name, 'email': email, 'avatarUrl': avatarUrl});
    final body = res.data;
    if (body is! Map || body['success'] != true) {
      throw StateError(body is Map && body['error'] is String ? body['error'] as String : 'Failed to update profile');
    }
  }

  Future<List<Employee>> employees() async {
    final data = (await _dio.get('/profile/employees')).data;
    return data is List ? data.whereType<Map>().map(Employee.fromJson).toList() : [];
  }

  Future<Employee> createEmployee({required String name, required String email, required String password}) async {
    final res = await _dio.post('/profile/employees', data: {'name': name, 'email': email, 'password': password});
    return Employee.fromJson(res.data['data'] as Map);
  }

  Future<void> deleteEmployee(String id) => _dio.delete('/profile/employees/$id');
}

final settingsApiProvider = Provider((ref) => SettingsApi(ref.read(apiProvider).dio));

final profileProvider = FutureProvider.autoDispose<Profile>((ref) {
  ref.watch(authProvider.select((a) => a.session?.tenantId));
  return ref.read(settingsApiProvider).profile();
});

/// Admin only; the web skips the request for employees and so does the screen.
class EmployeesController extends AutoDisposeAsyncNotifier<List<Employee>> {
  @override
  Future<List<Employee>> build() async {
    final s = ref.watch(authProvider).session;
    if (s == null || !s.isAdmin) return [];
    try {
      return await ref.read(settingsApiProvider).employees();
    } catch (_) {
      return []; // the web swallows this error too
    }
  }

  void add(Employee e) => state = AsyncData([...?state.valueOrNull, e]);
  void remove(String id) => state = AsyncData([...?state.valueOrNull?.where((e) => e.id != id)]);
}

final employeesProvider =
    AsyncNotifierProvider.autoDispose<EmployeesController, List<Employee>>(EmployeesController.new);

/// resizeImage(file, 256): downscale a chosen photo so it stays tiny in the DB.
/// The web encodes a JPEG; dart:ui can only write PNG, so the size steps down
/// until the data URL fits well inside express.json()'s 100 kB body limit.
Future<String> avatarDataUrl(Uint8List bytes) async {
  for (final max in const [256, 192, 128, 96]) {
    final codec = await ui.instantiateImageCodec(bytes);
    final frame = await codec.getNextFrame();
    final src = frame.image;
    final scale = (max / (src.width > src.height ? src.width : src.height)).clamp(0.0, 1.0);
    final w = (src.width * scale).round().clamp(1, 1 << 14);
    final h = (src.height * scale).round().clamp(1, 1 << 14);

    final recorder = ui.PictureRecorder();
    final canvas = ui.Canvas(recorder);
    canvas.drawImageRect(
      src,
      ui.Rect.fromLTWH(0, 0, src.width.toDouble(), src.height.toDouble()),
      ui.Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()),
      ui.Paint()..filterQuality = ui.FilterQuality.high,
    );
    final out = await recorder.endRecording().toImage(w, h);
    final png = await out.toByteData(format: ui.ImageByteFormat.png);
    src.dispose();
    out.dispose();
    if (png == null) throw StateError('encode failed');
    final url = 'data:image/png;base64,${base64Encode(png.buffer.asUint8List())}';
    if (url.length < 90 * 1024 || max == 96) return url;
  }
  throw StateError('unreachable');
}
