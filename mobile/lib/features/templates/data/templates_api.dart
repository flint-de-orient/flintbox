import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../auth/auth_controller.dart';
import '../../auth/models/session.dart';
import 'template_models.dart';

// The API half of lib/templates.ts (backend: routes/templates.js), plus the
// recipient and webhook lookups TemplateBroadcast.tsx does on mount.

class TemplatesApi {
  TemplatesApi(this._dio);
  final Dio _dio;

  Future<List<MessageTemplate>> list() async {
    final res = await _dio.get('/templates');
    final rows = res.data is Map ? res.data['templates'] : null;
    return rows is List
        ? rows.whereType<Map>().map((t) => MessageTemplate.fromJson(t.cast<String, dynamic>())).toList()
        : [];
  }

  Future<MessageTemplate> create(FormData form) async =>
      _one((await _dio.post('/templates', data: form)).data);

  Future<MessageTemplate> update(String id, FormData form) async =>
      _one((await _dio.patch('/templates/$id', data: form)).data);

  /// Asks the FlintBox team to take a template down. It is not deleted here: an
  /// approved template also lives on Meta, so the team removes it there first.
  Future<MessageTemplate> requestDeletion(String id) async => _one((await _dio.delete('/templates/$id')).data);

  MessageTemplate _one(dynamic body) =>
      MessageTemplate.fromJson((body['template'] as Map).cast<String, dynamic>());
}

final templatesApiProvider = Provider((ref) => TemplatesApi(ref.read(apiProvider).dio));

/// The client's templates. Screens upsert saved rows so the list updates without a refetch.
class TemplatesController extends AutoDisposeAsyncNotifier<List<MessageTemplate>> {
  @override
  Future<List<MessageTemplate>> build() {
    ref.watch(authProvider.select((a) => a.session?.tenantId));
    return ref.read(templatesApiProvider).list();
  }

  Future<void> reload() async {
    final next = await AsyncValue.guard(() => ref.read(templatesApiProvider).list());
    // A failed background refresh keeps the rows already on screen, as the web does.
    if (next.hasError && state.hasValue) return;
    state = next;
  }

  void upsert(MessageTemplate t) {
    final prev = state.valueOrNull ?? const <MessageTemplate>[];
    final exists = prev.any((x) => x.id == t.id);
    state = AsyncData(exists ? [for (final x in prev) x.id == t.id ? t : x] : [t, ...prev]);
  }
}

final templatesProvider =
    AsyncNotifierProvider.autoDispose<TemplatesController, List<MessageTemplate>>(TemplatesController.new);

// ── Broadcast ────────────────────────────────────────────────────────────────

/// Digits only, so the same person from Customers and from a chat is one row.
String digitsOnly(String v) => v.replaceAll(RegExp(r'\D'), '');

class Recipient {
  const Recipient({required this.number, required this.name, required this.source});
  /// The stored WhatsApp number, 919876543210 style.
  final String number;
  final String name;
  final String source; // customer | contact
}

/// This client's WhatsApp customers and everyone they have a WhatsApp thread
/// with, merged on the number. Either source failing just leaves it out
/// (Promise.allSettled on the web).
final recipientsProvider = FutureProvider.autoDispose<List<Recipient>>((ref) async {
  final dio = ref.read(apiProvider).dio;
  Future<dynamic> get(String path) async {
    try {
      return (await dio.get(path)).data;
    } catch (_) {
      return null;
    }
  }

  final results = await Future.wait([get('/customers'), get('/wp/conversations')]);
  final byNumber = <String, Recipient>{};

  final customers = results[0] is Map ? results[0]['customers'] : null;
  if (customers is List) {
    for (final c in customers.whereType<Map>()) {
      if (c['channel'] != 'whatsapp') continue;
      final number = digitsOnly('${c['customer_id'] ?? ''}');
      if (number.length < 10) continue;
      byNumber[number] = Recipient(number: number, name: '${c['customer_name'] ?? ''}', source: 'customer');
    }
  }
  if (results[1] is List) {
    for (final c in (results[1] as List).whereType<Map>()) {
      final number = digitsOnly('${c['number'] ?? ''}');
      if (number.length < 10) continue;
      final name = '${c['name'] ?? ''}';
      final existing = byNumber[number];
      // A customer row wins on label; a chat can still fill in a missing name.
      if (existing != null) {
        if (existing.name.isEmpty && name.isNotEmpty) {
          byNumber[number] = Recipient(number: number, name: name, source: existing.source);
        }
      } else {
        byNumber[number] = Recipient(number: number, name: name, source: 'contact');
      }
    }
  }

  String key(Recipient r) => (r.name.isNotEmpty ? r.name : r.number).toLowerCase();
  return byNumber.values.toList()..sort((a, b) => key(a).compareTo(key(b)));
});

// The founding clients' built-in webhooks (TENANTS[slug].whatsappWebhook in
// lib/tenant.ts), used when the client record carries none.
const _builtInWebhooks = {
  'nawjan': 'https://nawjan.flintdeorient.in/webhook/wp',
  'easymakan': 'https://n8n.flintdeorient.in/webhook/whatsapp',
  'ledgerit': 'https://ledgeritn8n.flintdeorient.in/webhook/ledgerit',
};

/// tenantConfig().whatsappWebhook. Re-read from GET /profile/tenant (the web's
/// refreshTenantSettings), so a webhook set after login enables sending; until
/// that answers, the one handed over at login is used. Empty means sending is
/// not set up — never another tenant's number.
final whatsappWebhookProvider = FutureProvider.autoDispose<String>((ref) async {
  final s = ref.watch(authProvider).session;
  if (s == null) return '';
  var slug = s.tenantSlug;
  var stored = s.tenantWebhook;
  try {
    final res = await ref.read(apiProvider).dio.get('/profile/tenant');
    if (res.data is Map) {
      slug = '${res.data['tenant_slug'] ?? slug}';
      stored = '${res.data['tenant_webhook'] ?? ''}';
    }
  } catch (_) {
    // Offline: keep whatever login left behind.
  }
  return stored.isNotEmpty ? stored : (_builtInWebhooks[slug] ?? '');
});

/// What the session alone says, for the first paint before the refresh lands.
String sessionWebhook(Session? s) {
  if (s == null) return '';
  return s.tenantWebhook.isNotEmpty ? s.tenantWebhook : (_builtInWebhooks[s.tenantSlug] ?? '');
}

/// One call per person through the tenant's own outbound webhook. A bare Dio:
/// this is the n8n flow, not our backend, so no base URL or bearer token.
Future<void> sendTemplateTo(Dio plain, String webhook, MessageTemplate t, Recipient r) =>
    plain.post(
      webhook,
      data: jsonEncode({'template': t.name, 'template_id': t.id, 'number': r.number, 'name': r.name}),
      options: Options(contentType: Headers.jsonContentType),
    );
