import 'dart:math';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/config/env.dart';
import '../../core/time.dart';
import '../../shared/widgets/channel_icon.dart';

// Shapes and helpers for the platform panel: pages/AdminClients.tsx,
// pages/AdminTemplates.tsx, and the bits of lib/tenant.ts and lib/templates.ts
// they use. Field names follow the JSON the backend sends
// (controllers/platformController.js, platformTemplateController.js).

Map<String, dynamic> _map(Object? v) => v is Map ? Map<String, dynamic>.from(v) : const {};
int _int(Object? v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}') ?? 0;
String _str(Object? v) => v == null ? '' : '$v';
String? _strOrNull(Object? v) => v == null || '$v'.isEmpty ? null : '$v';
/// Cost fields are null when no rate is configured for the model.
double? _money(Object? v) => v is num ? v.toDouble() : null;
List<String> _strings(Object? v) => v is List ? v.map((e) => '$e').toList() : const [];

// ── Clients ──────────────────────────────────────────────────────────────────

/// The products a client can be sold. `ui` names the existing account whose
/// screens they get, which is how these were specified; `note` is what the
/// edit sheet says about each one.
const clientCategories = <(String value, String label, String ui, String note)>[
  ('doctor', 'Doctor / Clinic', 'same UI as admin@doctor.com', 'appointments, chambers and a patient booking form'),
  ('realestate', 'Real Estate', 'same UI as admin@easymakan.com', 'listings, projects and site-visit booking'),
  ('college', 'College', 'same UI as Nawjan', 'admissions and a student booking form'),
  ('it', 'IT / Software', 'the plain lead interface — no site visits or appointments',
      'the plain lead interface — no visits or appointments'),
];

String categoryLabel(String v) => clientCategories.where((c) => c.$1 == v).map((c) => c.$2).firstOrNull ?? v;

/// CATEGORY_LABEL on the client page, which spells College out in full.
const _fullLabels = {
  'doctor': 'Doctor / Clinic',
  'realestate': 'Real Estate',
  'college': 'College / Institute',
  'it': 'IT / Software',
  'platform': 'Platform',
};

String categoryFullLabel(String v) => _fullLabels[v] ?? v;

/// "City Clinic & Co." → "city-clinic-co"
String slugify(String s) {
  final out = s
      .toLowerCase()
      .trim()
      .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
      .replaceAll(RegExp(r'^-+|-+$'), '');
  return out.length > 40 ? out.substring(0, 40) : out;
}

/// A client-side ObjectId, so the id is visible and editable BEFORE saving.
/// The server re-validates it and rejects a duplicate.
String newObjectId() {
  final ts = (DateTime.now().millisecondsSinceEpoch ~/ 1000).toRadixString(16).padLeft(8, '0');
  final r = Random.secure();
  return ts + List.generate(16, (_) => r.nextInt(16).toRadixString(16)).join();
}

// lib/tenant.ts bookingUrl(): the founding clients each have their own route;
// every client created from the admin panel shares its category's route, so
// its link names the tenant.
const _foundingBookingPaths = {
  'nawjan': '/schedule',
  'easymakan': '/easymakan-schedule',
  'ledgerit': '/ledgerit-schedule',
  'doctor': '/doctor-schedule',
};
const _categoryBookingPaths = {
  'doctor': '/doctor-schedule',
  'realestate': '/easymakan-schedule',
  'college': '/schedule',
  'it': '/schedule',
};

String bookingUrl(String slug, String category) {
  final known = _foundingBookingPaths[slug];
  if (known != null) return known;
  // The admin tenant is "known" on the web too, but has no booking path.
  if (slug == 'admin') return '/schedule';
  final path = _categoryBookingPaths[category] ?? '/schedule';
  return '$path?tenant=${Uri.encodeComponent(slug)}';
}

final _nf = NumberFormat.decimalPattern('en_IN');
String nf(num v) => _nf.format(v);

/// "3 days ago" style, falling back to a date once it stops being useful.
String relativeDay(String? iso) {
  if (iso == null || iso.isEmpty) return 'No activity yet';
  final then = DateTime.tryParse(iso);
  if (then == null) return '—';
  final days = DateTime.now().difference(then).inMilliseconds ~/ 86400000;
  if (days <= 0) return 'Today';
  if (days == 1) return 'Yesterday';
  if (days < 30) return '$days days ago';
  return formatDate(iso);
}

class ChannelStat {
  const ChannelStat(this.messages, this.contacts);
  final int messages, contacts;
}

class Client {
  const Client({
    required this.id,
    required this.name,
    required this.slug,
    required this.createdAt,
    required this.category,
    required this.description,
    required this.waWebhookUrl,
    required this.waWebhookFromEnv,
    required this.leadScoringEnabled,
    required this.ai,
    required this.adminEmail,
    required this.users,
    required this.messages,
    required this.contacts,
    required this.bookings,
    required this.projects,
    required this.units,
    required this.lastActivity,
    required this.perChannel,
    required this.channelsConfigured,
  });

  final String id, name, slug, category, description;
  final String? createdAt, lastActivity;

  /// This client's own outbound WhatsApp webhook; "" means sending is off.
  final String waWebhookUrl;

  /// The server's .env supplies this one, and that wins over the record.
  final bool waWebhookFromEnv;

  /// Whether this client's chats are read and scored at all.
  final bool leadScoringEnabled;

  /// What this client's AI work has cost — lead scoring today.
  final AiSummary ai;
  final String adminEmail;
  final int users, messages, contacts, bookings;
  final int projects, units; // real-estate clients: rows in `projects`, units across them
  final Map<Channel, ChannelStat> perChannel;
  final Map<Channel, bool> channelsConfigured; // whatsapp / facebook / instagram

  factory Client.fromJson(Map<String, dynamic> j) {
    final pc = _map(j['perChannel']);
    final cc = _map(j['channelsConfigured']);
    return Client(
      id: _str(j['_id']),
      name: _str(j['name']),
      slug: _str(j['slug']),
      createdAt: _strOrNull(j['createdAt']),
      category: _str(j['category']).isEmpty ? 'college' : _str(j['category']),
      description: _str(j['description']),
      waWebhookUrl: _str(j['waWebhookUrl']),
      waWebhookFromEnv: j['waWebhookFromEnv'] == true,
      leadScoringEnabled: j['leadScoringEnabled'] != false,
      ai: j['ai'] is Map ? AiSummary.fromJson(_map(j['ai'])) : AiSummary.empty,
      adminEmail: _str(j['adminEmail']),
      users: _int(j['users']),
      messages: _int(j['messages']),
      contacts: _int(j['contacts']),
      bookings: _int(j['bookings']),
      projects: _int(j['projects']),
      units: _int(j['units']),
      lastActivity: _strOrNull(j['lastActivity']),
      perChannel: {
        for (final ch in Channel.values)
          ch: ChannelStat(_int(_map(pc[ch.name])['messages']), _int(_map(pc[ch.name])['contacts'])),
      },
      channelsConfigured: {
        for (final ch in [Channel.whatsapp, Channel.facebook, Channel.instagram]) ch: cc[ch.name] == true,
      },
    );
  }
}

class ClientTotals {
  const ClientTotals({
    required this.clients,
    required this.users,
    required this.messages,
    required this.contacts,
    required this.bookings,
    required this.aiCalls30d,
    required this.aiTokens30d,
    required this.aiCost30d,
    required this.currency,
    required this.pricingConfigured,
  });
  final int clients, users, messages, contacts, bookings;
  final int aiCalls30d, aiTokens30d;

  /// null until `AI_PRICE_<MODEL>_*` is set on the server.
  final double? aiCost30d;
  final String currency;
  final bool pricingConfigured;

  factory ClientTotals.fromJson(Map<String, dynamic> j) => ClientTotals(
        clients: _int(j['clients']),
        users: _int(j['users']),
        messages: _int(j['messages']),
        contacts: _int(j['contacts']),
        bookings: _int(j['bookings']),
        aiCalls30d: _int(j['ai_calls_30d']),
        aiTokens30d: _int(j['ai_tokens_30d']),
        aiCost30d: _money(j['ai_cost_30d']),
        currency: _str(j['currency']).isEmpty ? 'INR' : _str(j['currency']),
        pricingConfigured: j['pricing_configured'] == true,
      );
}

class ClientsData {
  const ClientsData(this.clients, this.totals);
  final List<Client> clients;
  final ClientTotals? totals;
}

// ── AI spend ─────────────────────────────────────────────────────────────────

/// One model's share of a client's AI work.
class AiModel {
  const AiModel(this.model, this.calls, this.tokens, this.cost);
  final String model;
  final int calls, tokens;

  /// null when the server has no rate configured for this model.
  final double? cost;

  factory AiModel.fromJson(Map<String, dynamic> j) =>
      AiModel(_str(j['model']), _int(j['calls']), _int(j['tokens']), _money(j['cost']));
}

/// `ai` on a client row: what their AI work has cost, today and over 30 days.
class AiSummary {
  const AiSummary({
    required this.callsToday,
    required this.tokensToday,
    required this.calls30d,
    required this.tokens30d,
    required this.input30d,
    required this.output30d,
    required this.failures30d,
    required this.cost30d,
    required this.costToday,
    required this.costApproximate,
    required this.models,
  });

  final int callsToday, tokensToday, calls30d, tokens30d, input30d, output30d, failures30d;

  /// null when no rate is configured for the model used — better than a
  /// confident zero.
  final double? cost30d, costToday;

  /// The provider returned only a total, so input and output are priced alike.
  final bool costApproximate;
  final List<AiModel> models;

  static const empty = AiSummary(
    callsToday: 0,
    tokensToday: 0,
    calls30d: 0,
    tokens30d: 0,
    input30d: 0,
    output30d: 0,
    failures30d: 0,
    cost30d: null,
    costToday: null,
    costApproximate: false,
    models: [],
  );

  factory AiSummary.fromJson(Map<String, dynamic> j) => AiSummary(
        callsToday: _int(j['calls_today']),
        tokensToday: _int(j['tokens_today']),
        calls30d: _int(j['calls_30d']),
        tokens30d: _int(j['tokens_30d']),
        input30d: _int(j['input_30d']),
        output30d: _int(j['output_30d']),
        failures30d: _int(j['failures_30d']),
        cost30d: _money(j['cost_30d']),
        costToday: _money(j['cost_today']),
        costApproximate: j['cost_approximate'] == true,
        models: j['models'] is List
            ? (j['models'] as List).map((m) => AiModel.fromJson(_map(m))).toList()
            : const [],
      );
}

/// Which window GET /admin/clients/:id/usage was asked for.
enum UsageRange { day, week, month }

const usageRangeLabels = {
  UsageRange.day: 'Today',
  UsageRange.week: 'This week',
  UsageRange.month: 'This month',
};

class UsageTotals {
  const UsageTotals({
    required this.calls,
    required this.tokens,
    required this.input,
    required this.output,
    required this.failures,
    required this.cost,
    required this.costApproximate,
  });
  final int calls, tokens, input, output, failures;
  final double? cost;
  final bool costApproximate;

  factory UsageTotals.fromJson(Map<String, dynamic> j) => UsageTotals(
        calls: _int(j['calls']),
        tokens: _int(j['tokens']),
        input: _int(j['input']),
        output: _int(j['output']),
        failures: _int(j['failures']),
        cost: _money(j['cost']),
        costApproximate: j['cost_approximate'] == true,
      );
}

/// One day of the series, zeros included so a quiet day still has a bar.
class UsageDay {
  const UsageDay(this.day, this.calls, this.tokens, this.cost);
  final String day; // YYYY-MM-DD
  final int calls, tokens;
  final double? cost;

  factory UsageDay.fromJson(Map<String, dynamic> j) =>
      UsageDay(_str(j['day']), _int(j['calls']), _int(j['tokens']), _money(j['cost']));
}

class ClientUsage {
  const ClientUsage({
    required this.range,
    required this.days,
    required this.currency,
    required this.pricingConfigured,
    required this.totals,
    required this.series,
    required this.models,
  });
  final UsageRange range;
  final int days;
  final String currency;
  final bool pricingConfigured;
  final UsageTotals totals;
  final List<UsageDay> series;
  final List<AiModel> models;

  /// The busiest day sets the bar width, so a quiet month still reads clearly.
  int get peakTokens => series.fold(1, (m, d) => d.tokens > m ? d.tokens : m);

  factory ClientUsage.fromJson(Map<String, dynamic> j) => ClientUsage(
        range: UsageRange.values.where((r) => r.name == _str(j['range'])).firstOrNull ?? UsageRange.month,
        days: _int(j['days']),
        currency: _str(j['currency']).isEmpty ? 'INR' : _str(j['currency']),
        pricingConfigured: j['pricing_configured'] == true,
        totals: UsageTotals.fromJson(_map(j['totals'])),
        series: j['series'] is List
            ? (j['series'] as List).map((d) => UsageDay.fromJson(_map(d))).toList()
            : const [],
        models: j['models'] is List
            ? (j['models'] as List).map((m) => AiModel.fromJson(_map(m))).toList()
            : const [],
      );
}

/// Money, in the currency the server bills in. null means no rate is
/// configured for that model — saying so beats printing a confident zero.
String money(double? amount, String currency) {
  if (amount == null) return '—';
  try {
    return NumberFormat.currency(
      locale: 'en_IN',
      symbol: NumberFormat.simpleCurrency(locale: 'en_IN', name: currency).currencySymbol,
      decimalDigits: amount < 1 ? 4 : 2,
    ).format(amount);
  } catch (_) {
    return '$currency ${amount.toStringAsFixed(2)}';
  }
}

/// 1.4M rather than 1,412,338 — the magnitude is what anyone reads here.
String compactTokens(int n) {
  if (n == 0) return '0';
  if (n >= 1000000000) return '${(n / 1000000000).toStringAsFixed(1)}B';
  if (n >= 1000000) return '${(n / 1000000).toStringAsFixed(1)}M';
  if (n >= 1000) return '${(n / 1000).toStringAsFixed(1)}K';
  return '$n';
}

// ── Templates ────────────────────────────────────────────────────────────────

/// lib/templates.ts CATEGORIES (template categories, not client ones).
const templateCategoryLabels = {
  'MARKETING': 'Marketing',
  'UTILITY': 'Utility',
  'AUTHENTICATION': 'Authentication',
};

const statusLabel = {
  'SUBMITTED': 'Waiting for review',
  'IN_PROGRESS': 'In progress',
  'APPROVED': 'Approved',
  'REJECTED': 'Needs changes',
};

/// STATUS_STYLE from lib/templates.ts as (bg, fg, border), light and dark.
(Color, Color, Color) statusStyle(String status, bool dark, {required Color muted, required Color mutedFg, required Color border}) =>
    switch (status) {
      'IN_PROGRESS' => dark
          ? (const Color(0x66082F49), const Color(0xFF7DD3FC), const Color(0xFF0C4A6E))
          : (const Color(0xFFF0F9FF), const Color(0xFF0369A1), const Color(0xFFBAE6FD)),
      'APPROVED' => dark
          ? (const Color(0x66022C22), const Color(0xFF6EE7B7), const Color(0xFF064E3B))
          : (const Color(0xFFECFDF5), const Color(0xFF047857), const Color(0xFFA7F3D0)),
      'REJECTED' => dark
          ? (const Color(0x66450A0A), const Color(0xFFFCA5A5), const Color(0xFF7F1D1D))
          : (const Color(0xFFFEF2F2), const Color(0xFFB91C1C), const Color(0xFFFECACA)),
      _ => (muted.withValues(alpha: 0.4), mutedFg, border),
    };

class TemplateFile {
  const TemplateFile(this.url, this.name, this.mime, this.size);
  final String url, name, mime;
  final int size;

  /// fileUrl(): a stored path is served from the backend.
  String get fullUrl => url.startsWith('http') ? url : '${Env.apiBaseUrl}$url';

  static TemplateFile? fromJson(Object? v) {
    if (v is! Map) return null;
    final j = _map(v);
    return TemplateFile(_str(j['url']), _str(j['name']), _str(j['mime']), _int(j['size']));
  }
}

class TemplateButton {
  const TemplateButton(this.type, this.text, this.url, this.phoneNumber);
  final String type, text, url, phoneNumber; // type: QUICK_REPLY | URL | PHONE_NUMBER

  factory TemplateButton.fromJson(Map<String, dynamic> j) =>
      TemplateButton(_str(j['type']), _str(j['text']), _str(j['url']), _str(j['phone_number']));
}

/// A template as the platform panel sees it: the client's template plus its client.
class AdminTemplate {
  const AdminTemplate({
    required this.id,
    required this.clientName,
    required this.clientSlug,
    required this.name,
    required this.category,
    required this.language,
    required this.headerFormat,
    required this.headerText,
    required this.headerImage,
    required this.body,
    required this.footer,
    required this.buttons,
    required this.headerSamples,
    required this.bodySamples,
    required this.status,
    required this.reviewNote,
    required this.deleteRequested,
    required this.deleteRequestedAt,
    required this.updatedAt,
  });

  final String id, clientName, clientSlug;
  final String name, category, language;
  final String headerFormat, headerText; // NONE | TEXT | IMAGE
  final TemplateFile? headerImage;
  final String body, footer;
  final List<TemplateButton> buttons;
  final List<String> headerSamples, bodySamples;
  final String status;

  /// What the FlintBox team said when they reviewed it.
  final String reviewNote;

  /// The client has asked us to take this template down (also on Meta).
  final bool deleteRequested;
  final String? deleteRequestedAt;
  final String? updatedAt;

  factory AdminTemplate.fromJson(Map<String, dynamic> j) {
    final client = _map(j['client']);
    final header = _map(j['header']);
    final samples = _map(j['samples']);
    return AdminTemplate(
      id: _str(j['_id']),
      clientName: _str(client['name']),
      clientSlug: _str(client['slug']),
      name: _str(j['name']),
      category: _str(j['category']),
      language: _str(j['language']),
      headerFormat: _str(header['format']).isEmpty ? 'NONE' : _str(header['format']),
      headerText: _str(header['text']),
      headerImage: TemplateFile.fromJson(header['image']),
      body: _str(j['body']),
      footer: _str(j['footer']),
      buttons: j['buttons'] is List
          ? (j['buttons'] as List).map((b) => TemplateButton.fromJson(_map(b))).toList()
          : const [],
      headerSamples: _strings(samples['header']),
      bodySamples: _strings(samples['body']),
      status: _str(j['status']),
      reviewNote: _str(j['review_note']),
      deleteRequested: j['delete_requested'] == true,
      deleteRequestedAt: _strOrNull(j['delete_requested_at']),
      updatedAt: _strOrNull(j['updatedAt']),
    );
  }
}

/// Per-status counts the server sends with the queue (plus removal requests).
typedef TemplateCounts = Map<String, int>;

const countKeys = ['SUBMITTED', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'DELETE_REQUESTED'];

class TemplateQueue {
  const TemplateQueue(this.templates, this.counts);
  final List<AdminTemplate> templates;
  final TemplateCounts counts;
}

final _varRe = RegExp(r'\{\{\s*(\d+)\s*\}\}');

/// Swap {{1}}, {{2}} … for their sample values, for the preview.
String renderWithSamples(String value, List<String> samples) => value.replaceAllMapped(_varRe, (m) {
      final i = int.parse(m[1]!) - 1;
      final sample = i >= 0 && i < samples.length ? samples[i] : '';
      return sample.trim().isNotEmpty ? sample : m[0]!;
    });

String fileSize(int bytes) => bytes >= 1024 * 1024
    ? '${(bytes / 1024 / 1024).toStringAsFixed(1)} MB'
    : '${max(1, (bytes / 1024).round())} KB';
