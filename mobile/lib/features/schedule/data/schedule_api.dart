import 'package:dio/dio.dart';

// One row of /api/schedule (backend models/Schedule). Kept as the raw map so an
// edit can be merged in place the way the web does `{ ...l, ...body }`.
class Booking {
  const Booking(this.raw);
  final Map<String, dynamic> raw;

  String _s(String k) => raw[k] == null ? '' : '${raw[k]}';

  String get id => _s('_id');
  String get name => _s('name');
  String get phone => _s('phone');
  String get dob => _s('dob');
  String get gender => _s('gender');
  String get email => _s('email');
  String get address => _s('address');
  String get pincode => _s('pincode');
  String get course => _s('course');
  String get qualification => _s('qualification');
  String get project => _s('project'); // property project, or the doctor
  String get chamber => _s('chamber'); // clinic / chamber (doctor tenant)
  String get visitDate => _s('visit_date'); // "YYYY-MM-DD"
  String get visitTime => _s('visit_time'); // "2:30 PM"
  String get status => _s('status'); // "Pending" | "Completed"
  String get createdAt => _s('createdAt');

  bool get completed => status == 'Completed';

  Booking merge(Map<String, dynamic> m) => Booking({...raw, ...m});
}

class Slot {
  const Slot(this.time, this.booked);
  final String time;
  final bool booked;
}

// The /api/schedule endpoints the Register Leads / Schedule Booking /
// Register Appointment pages call (backend routes/schedule.js).
class ScheduleApi {
  ScheduleApi(this.dio);
  final Dio dio;

  /// Newest first (the server sorts by createdAt desc).
  Future<List<Booking>> list() async {
    final res = await dio.get('/api/schedule');
    final data = res.data;
    if (data is! List) return [];
    return [for (final e in data) if (e is Map) Booking(Map<String, dynamic>.from(e))];
  }

  /// POST answers `{ message, data: entry }`. The tenant comes from tenant_slug
  /// in the body, else the x-tenant-id header the client attaches.
  Future<Booking?> create(Map<String, dynamic> body) async {
    final res = await dio.post('/api/schedule', data: body);
    final d = res.data;
    if (d is Map && d['data'] is Map && (d['data'] as Map)['_id'] != null) {
      return Booking(Map<String, dynamic>.from(d['data'] as Map));
    }
    return null;
  }

  /// PATCH answers the updated document itself.
  Future<Map<String, dynamic>> update(String id, Map<String, dynamic> body) async {
    final res = await dio.patch('/api/schedule/$id', data: body);
    return res.data is Map ? Map<String, dynamic>.from(res.data as Map) : <String, dynamic>{};
  }

  Future<void> delete(String id) => dio.delete('/api/schedule/$id');

  /// Configured slots for a chamber + date, each flagged if already booked.
  Future<List<Slot>> availability({required String tenantSlug, required String chamber, required String date}) async {
    try {
      final res = await dio.get('/api/schedule/availability', queryParameters: {
        'tenant_slug': tenantSlug,
        'chamber': chamber,
        'date': date,
      });
      final slots = res.data is Map ? (res.data as Map)['slots'] : null;
      if (slots is! List) return [];
      return [
        for (final s in slots)
          if (s is Map) Slot('${s['time']}', s['booked'] == true),
      ];
    } catch (_) {
      return []; // the web shows the "no slots" state on any failure
    }
  }
}
