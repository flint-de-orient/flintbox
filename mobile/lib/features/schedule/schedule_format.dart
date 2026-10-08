import 'package:flutter/painting.dart';
import 'package:intl/intl.dart';

// The small formatters at the top of ScheduleLeads.tsx / DoctorAppointments.tsx.
// They differ from core/time.dart on purpose: a missing value reads "—" and an
// unparseable one is shown as stored, exactly as the web cells do.

String _fmt(String? s, String pattern) {
  if (s == null || s.isEmpty) return '—';
  final d = DateTime.tryParse(s);
  if (d == null) return s;
  return DateFormat(pattern, 'en_IN').format(d.toLocal());
}

/// "05 Oct 2026"
String bookingDate(String? s) => _fmt(s, 'dd MMM yyyy');

/// "05 Oct 2026, 02:34 pm" — the "Booked On" / "Applied On" value.
String bookingDateTime(String? s) => _fmt(s, 'dd MMM yyyy, hh:mm a');

/// "05 Oct 26, 02:34 pm" — the compact table cell.
String bookingDateTimeShort(String? s) => _fmt(s, 'dd MMM yy, hh:mm a');

/// Today as "YYYY-MM-DD", the format visit_date is stored in.
String todayIso([DateTime? now]) => isoDay(now ?? DateTime.now());

String isoDay(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime? parseIsoDay(String s) {
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(s);
  return m == null ? null : DateTime(int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!));
}

/// Bookings store display strings ("2:34 PM"); the time picker needs 24h
/// "HH:mm" — convert both ways so an edit round-trips cleanly.
String toTimeInput(String? value) {
  if (value == null || value.isEmpty) return '';
  final m = RegExp(r'^(\d{1,2}):(\d{2})\s*(AM|PM)?$', caseSensitive: false).firstMatch(value.trim());
  if (m == null) return '';
  var h = int.parse(m[1]!);
  final period = m[3]?.toUpperCase();
  if (period == 'PM' && h < 12) h += 12;
  if (period == 'AM' && h == 12) h = 0;
  if (h > 23) return '';
  return '${h.toString().padLeft(2, '0')}:${m[2]}';
}

String fromTimeInput(String value) {
  if (value.isEmpty) return '';
  final parts = value.split(':');
  final h = parts.isNotEmpty ? int.tryParse(parts[0]) : null;
  final m = parts.length > 1 ? int.tryParse(parts[1]) : null;
  if (h == null || m == null) return value;
  final ampm = h >= 12 ? 'PM' : 'AM';
  return '${h % 12 == 0 ? 12 : h % 12}:${m.toString().padLeft(2, '0')} $ampm';
}

/// First letters of a name → avatar initials (max 2).
String initials(String? name) {
  if (name == null || name.trim().isEmpty) return '?';
  return name.trim().split(RegExp(r'\s+')).take(2).map((p) => p.isEmpty ? '' : p[0].toUpperCase()).join();
}

// A deterministic gradient per name so each avatar feels distinct but stable.
const _avatars = [
  [Color(0xFF10B981), Color(0xFF34D399)],
  [Color(0xFF3B82F6), Color(0xFF60A5FA)],
  [Color(0xFFF59E0B), Color(0xFFFBBF24)],
  [Color(0xFF8B5CF6), Color(0xFFA78BFA)],
  [Color(0xFFEC4899), Color(0xFFF472B6)],
  [Color(0xFF0D6270), Color(0xFF3D8A93)],
];

LinearGradient avatarGradient(String? name) {
  final s = (name == null || name.isEmpty) ? '?' : name;
  var h = 0;
  for (final unit in s.codeUnits) {
    h = (h * 31 + unit) & 0xFFFFFFFF; // the web's `>>> 0` keeps it an unsigned 32-bit int
  }
  final pair = _avatars[h % _avatars.length];
  return LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: pair);
}
