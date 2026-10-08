import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../auth/models/session.dart';

// Response shapes and loaders for the dashboard's endpoints:
//   GET /stats/overview          (pages/Dashboard.tsx)
//   GET /stats/leads-timeline    (components/LeadsTimeline.tsx)
//   GET /stats/closed-won        (components/ClosedWonByChannel.tsx)
//   GET /api/schedule            (pages/DoctorDashboard.tsx)

int _i(dynamic v) => v is num ? v.round() : int.tryParse('$v') ?? 0;
num _n(dynamic v) => v is num ? v : num.tryParse('$v') ?? 0;
String _s(dynamic v) => v == null ? '' : '$v';
Map<String, dynamic> _m(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : const {};

// ---- Overview ---------------------------------------------------------------

class RecentLead {
  const RecentLead({required this.contact, required this.name, required this.channel, required this.lastMessage, required this.lastTimestamp});
  final String contact, name, channel, lastMessage, lastTimestamp;

  factory RecentLead.fromJson(Map<String, dynamic> j) => RecentLead(
        contact: _s(j['contact']),
        name: _s(j['name']),
        channel: _s(j['channel']),
        lastMessage: _s(j['lastMessage']),
        lastTimestamp: _s(j['lastTimestamp']),
      );
}

class Overview {
  const Overview({
    this.totalLeads = 0,
    this.totalMessages = 0,
    this.activeThisWeek = 0,
    this.newThisWeek = 0,
    this.perChannel = const {},
    this.recent = const [],
  });
  final int totalLeads, totalMessages, activeThisWeek, newThisWeek;
  final Map<String, int> perChannel;
  final List<RecentLead> recent;

  static const empty = Overview();

  factory Overview.fromJson(Map<String, dynamic> j) => Overview(
        totalLeads: _i(j['totalLeads']),
        totalMessages: _i(j['totalMessages']),
        activeThisWeek: _i(j['activeThisWeek']),
        newThisWeek: _i(j['newThisWeek']),
        perChannel: _m(j['perChannel']).map((k, v) => MapEntry(k, _i(v))),
        recent: [for (final r in (j['recent'] is List ? j['recent'] as List : const [])) RecentLead.fromJson(_m(r))],
      );
}

/// Like the web: a failed or malformed answer leaves the zeros in place.
final overviewProvider = FutureProvider.autoDispose<Overview>((ref) async {
  try {
    final res = await ref.read(apiProvider).dio.get('/stats/overview');
    final d = res.data;
    if (d is Map && d['totalLeads'] is num) return Overview.fromJson(Map<String, dynamic>.from(d));
  } catch (_) {}
  return Overview.empty;
});

// ---- Leads timeline -----------------------------------------------------------

const bandKeys = ['COLD', 'WARM', 'HOT', 'PRIORITY_HOT', 'OTHER'];

class Bucket {
  const Bucket({required this.key, required this.label, required this.total, required this.bands, required this.converted});
  final String key, label;
  final int total, converted;
  final Map<String, int> bands;

  int band(String k) => bands[k] ?? 0;

  factory Bucket.fromJson(Map<String, dynamic> j) => Bucket(
        key: _s(j['key']),
        label: _s(j['label']),
        total: _i(j['total']),
        converted: _i(j['converted']),
        bands: {for (final k in bandKeys) k: _i(j[k])},
      );
}

class ChannelCount {
  const ChannelCount({required this.channel, required this.label, required this.total, required this.bands});
  final String channel, label;
  final int total;
  final Map<String, int> bands;

  int band(String k) => bands[k] ?? 0;

  factory ChannelCount.fromJson(Map<String, dynamic> j) => ChannelCount(
        channel: _s(j['channel']),
        label: _s(j['label']),
        total: _i(j['total']),
        bands: {for (final k in bandKeys) k: _i(j[k])},
      );
}

class Timeline {
  const Timeline({required this.range, required this.groupBy, required this.buckets, required this.channels, required this.totals});
  final String range, groupBy;
  final List<Bucket> buckets;
  final List<ChannelCount> channels;
  final Bucket totals;

  factory Timeline.fromJson(Map<String, dynamic> j) => Timeline(
        range: _s(j['range']),
        groupBy: _s(j['groupBy']),
        buckets: [for (final b in j['buckets'] as List) Bucket.fromJson(_m(b))],
        channels: [for (final c in (j['channels'] is List ? j['channels'] as List : const [])) ChannelCount.fromJson(_m(c))],
        totals: Bucket.fromJson(_m(j['totals'])),
      );
}

typedef TimelineQuery = ({String range, String groupBy});

final leadsTimelineProvider = FutureProvider.autoDispose.family<Timeline, TimelineQuery>((ref, q) async {
  final res = await ref
      .read(apiProvider)
      .dio
      .get('/stats/leads-timeline', queryParameters: {'range': q.range, 'groupBy': q.groupBy});
  final d = res.data;
  if (d is! Map || d['buckets'] is! List) throw const FormatException('Unexpected response');
  return Timeline.fromJson(Map<String, dynamic>.from(d));
});

// ---- Closed won -----------------------------------------------------------------

class ChannelWon {
  const ChannelWon({
    required this.channel,
    required this.label,
    required this.leads,
    required this.won,
    required this.lost,
    required this.open,
    required this.winRate,
    required this.winRateOfDecided,
  });
  final String channel, label;
  final int leads, won, lost, open;
  final num winRate, winRateOfDecided;

  factory ChannelWon.fromJson(Map<String, dynamic> j) => ChannelWon(
        channel: _s(j['channel']),
        label: _s(j['label']),
        leads: _i(j['leads']),
        won: _i(j['won']),
        lost: _i(j['lost']),
        open: _i(j['open']),
        winRate: _n(j['winRate']),
        winRateOfDecided: _n(j['winRateOfDecided']),
      );
}

class ClosedWon {
  const ClosedWon({required this.year, required this.years, required this.channels, required this.totals});
  final int year;
  final List<int> years;
  final List<ChannelWon> channels;
  final ChannelWon totals;

  static ClosedWon empty() {
    final y = DateTime.now().year;
    return ClosedWon(
      year: y,
      years: [y, y - 1, y - 2],
      channels: const [],
      totals: const ChannelWon(channel: '', label: '', leads: 0, won: 0, lost: 0, open: 0, winRate: 0, winRateOfDecided: 0),
    );
  }

  factory ClosedWon.fromJson(Map<String, dynamic> j) => ClosedWon(
        year: _i(j['year']),
        years: [for (final y in (j['years'] is List ? j['years'] as List : const [])) _i(y)],
        channels: [for (final c in j['channels'] as List) ChannelWon.fromJson(_m(c))],
        totals: ChannelWon.fromJson(_m(j['totals'])),
      );
}

final closedWonProvider = FutureProvider.autoDispose.family<ClosedWon, int>((ref, year) async {
  final res = await ref.read(apiProvider).dio.get('/stats/closed-won', queryParameters: {'year': year});
  final d = res.data;
  if (d is! Map || d['channels'] is! List) throw const FormatException('Unexpected response');
  return ClosedWon.fromJson(Map<String, dynamic>.from(d));
});

// ---- Doctor appointments --------------------------------------------------------

class Booking {
  const Booking({required this.id, required this.name, this.chamber, this.visitDate, this.visitTime, required this.createdAt});
  final String id, name, createdAt;
  final String? chamber, visitDate, visitTime;

  static String? _opt(dynamic v) => (v == null || '$v'.isEmpty) ? null : '$v';

  factory Booking.fromJson(Map<String, dynamic> j) => Booking(
        id: _s(j['_id']),
        name: _s(j['name']),
        chamber: _opt(j['chamber']),
        visitDate: _opt(j['visit_date']),
        visitTime: _opt(j['visit_time']),
        createdAt: _s(j['createdAt']),
      );
}

/// A failed request reads as "no bookings", as on the web.
final doctorBookingsProvider = FutureProvider.autoDispose<List<Booking>>((ref) async {
  try {
    final res = await ref.read(apiProvider).dio.get('/api/schedule');
    if (res.data is List) return [for (final b in res.data as List) Booking.fromJson(_m(b))];
  } catch (_) {}
  return const [];
});

// ---- Tenant wording ---------------------------------------------------------------

/// tenantConfig().conversion from lib/tenant.ts: what a converted lead is called.
typedef Conversion = ({String label, String description, String column});

const _register = (label: 'Register Leads', description: 'Admission applications received', column: 'Registered');
const _siteVisits = (label: 'Site visits booked', description: 'Site visit bookings received', column: 'Booked');
const _appointments = (label: 'Appointments booked', description: 'Patient appointments received', column: 'Booked');
const _clients = (label: 'Clients', description: 'Client accounts on FlintBox', column: 'Active');

Conversion conversionFor(Session? s) {
  if (s == null) return _register;
  const known = {'nawjan': _register, 'easymakan': _siteVisits, 'ledgerit': _siteVisits, 'admin': _clients, 'doctor': _appointments};
  const byCategory = {'doctor': _appointments, 'realestate': _siteVisits, 'college': _register, 'platform': _clients};
  return known[s.tenantSlug] ?? byCategory[s.tenantCategory] ?? _register;
}
