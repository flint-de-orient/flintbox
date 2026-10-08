import 'package:intl/intl.dart';

// lib/time.ts — same rules, same output format (en-IN).

DateTime? _parse(String? iso) => (iso == null || iso.isEmpty) ? null : DateTime.tryParse(iso)?.toLocal();

/// Combine a picked day and time into an ISO instant. Missing time defaults to 9am.
String? toFollowUpISO(DateTime? date, {int hour = 9, int minute = 0}) {
  if (date == null) return null;
  return DateTime(date.year, date.month, date.day, hour, minute).toUtc().toIso8601String();
}

/// "05 Oct 2026, 09:30 am"
String formatFollowUp(String? iso) {
  final d = _parse(iso);
  return d == null ? '' : DateFormat('dd MMM yyyy, hh:mm a', 'en_IN').format(d);
}

/// A call-back reminder is live from 2 hours before the call until end of that day.
const reminderLead = Duration(hours: 2);

bool isReminderDue(String followUpAt, [DateTime? now]) {
  final at = _parse(followUpAt);
  if (at == null) return false;
  final n = now ?? DateTime.now();
  final endOfDay = DateTime(at.year, at.month, at.day, 23, 59, 59, 999);
  return !n.isBefore(at.subtract(reminderLead)) && !n.isAfter(endOfDay);
}

/// A booked site visit is announced at 9am on the day and clears at midnight.
/// visit_date is a plain "YYYY-MM-DD", read as that local day.
const visitReminderHour = 9;

bool isVisitDue(String visitDate, [DateTime? now]) {
  final p = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(visitDate);
  if (p == null) return false;
  final start = DateTime(int.parse(p[1]!), int.parse(p[2]!), int.parse(p[3]!), visitReminderHour);
  final endOfDay = DateTime(start.year, start.month, start.day, 23, 59, 59, 999);
  final n = now ?? DateTime.now();
  return !n.isBefore(start) && !n.isAfter(endOfDay);
}

/// "09:30 am"
String formatClock(String? iso) {
  final d = _parse(iso);
  return d == null ? '' : DateFormat('hh:mm a', 'en_IN').format(d);
}

String formatTime(String? iso) => formatClock(iso);

String formatRelative(String? iso) {
  final d = _parse(iso);
  if (d == null) return '';
  final diff = DateTime.now().difference(d).inSeconds;
  if (diff < 60) return 'just now';
  if (diff < 3600) return '${diff ~/ 60}m ago';
  if (diff < 86400) return '${diff ~/ 3600}h ago';
  return '${diff ~/ 86400}d ago';
}

bool isSameDay(String a, String b) {
  final x = _parse(a), y = _parse(b);
  if (x == null || y == null) return false;
  return x.year == y.year && x.month == y.month && x.day == y.day;
}

/// WhatsApp-style chat divider: "Today", "Yesterday", "5 Oct", "5 Oct 2025".
String formatDateDivider(String iso) {
  final d = _parse(iso);
  if (d == null) return '';
  final now = DateTime.now();
  final dayDiff = DateTime(now.year, now.month, now.day).difference(DateTime(d.year, d.month, d.day)).inDays;
  if (dayDiff == 0) return 'Today';
  if (dayDiff == 1) return 'Yesterday';
  return DateFormat(d.year == now.year ? 'd MMM' : 'd MMM yyyy', 'en_IN').format(d);
}

/// "05 Oct 2026" — for plain dates in tables.
String formatDate(String? iso) {
  final d = _parse(iso);
  return d == null ? '' : DateFormat('dd MMM yyyy', 'en_IN').format(d);
}
