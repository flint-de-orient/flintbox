import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import 'platform_models.dart';

// Data for the platform panel. Every endpoint is /admin/* (routes/admin.js),
// which the server allows only for the FlintBox admin account.

/// The server's `{error}` text, else the given fallback — as the web's
/// `d.error || "Failed to …"`.
String platformError(Object e, String fallback) => ApiClient.messageOf(e, failed: fallback);

/// lib/templates.ts call(): `{error}` text, else "Request failed (status)".
String templateError(Object e) {
  if (e is DioException && e.response != null) {
    final data = e.response!.data;
    if (data is Map && data['error'] is String) return data['error'] as String;
    return 'Request failed (${e.response!.statusCode})';
  }
  return ApiClient.messageOf(e);
}

// ── Clients (pages/AdminClients.tsx) ─────────────────────────────────────────

class ClientsController extends AutoDisposeAsyncNotifier<ClientsData> {
  Dio get _dio => ref.read(apiProvider).dio;

  @override
  Future<ClientsData> build() => _fetch();

  Future<ClientsData> _fetch() async {
    try {
      final res = await _dio.get('/admin/clients');
      final d = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : <String, dynamic>{};
      final list = d['clients'] is List ? d['clients'] as List : const [];
      return ClientsData(
        list.map((c) => Client.fromJson(Map<String, dynamic>.from(c as Map))).toList(),
        d['totals'] is Map ? ClientTotals.fromJson(Map<String, dynamic>.from(d['totals'] as Map)) : null,
      );
    } catch (e) {
      throw platformError(e, 'Failed to load clients');
    }
  }

  /// Re-reads the list; [showLoading] mirrors the web's setLoading(true) after a create.
  Future<void> reload({bool showLoading = false}) async {
    if (showLoading) state = const AsyncLoading();
    state = await AsyncValue.guard(_fetch);
  }

  /// POST /admin/clients — the tenant and its Admin login in one step.
  /// Throws the message to show under the form.
  Future<void> create(Map<String, dynamic> body) async {
    try {
      await _dio.post('/admin/clients', data: body);
    } catch (e) {
      throw platformError(e, 'Failed to create client');
    }
    reload(showLoading: true);
  }

  /// PATCH /admin/clients/:id — rename, category, webhook, lead scoring,
  /// and/or reset the admin password.
  Future<void> updateClient(String id, Map<String, dynamic> body) async {
    try {
      await _dio.patch('/admin/clients/$id', data: body);
    } catch (e) {
      throw platformError(e, 'Failed to update client');
    }
    reload();
  }
}

final clientsProvider = AsyncNotifierProvider.autoDispose<ClientsController, ClientsData>(ClientsController.new);

/// GET /admin/clients/:id/usage?range= — one client's AI usage over the window
/// chosen. A month by default, which is the one that lines up with a bill.
final clientUsageProvider =
    FutureProvider.autoDispose.family<ClientUsage, (String id, UsageRange range)>((ref, key) async {
  final res = await ref.read(apiProvider).dio.get(
    '/admin/clients/${key.$1}/usage',
    queryParameters: {'range': key.$2.name},
  );
  final d = res.data;
  // The web shows "Usage could not be loaded." for every failure here.
  if (d is! Map || d['error'] != null) throw 'Usage could not be loaded.';
  return ClientUsage.fromJson(Map<String, dynamic>.from(d));
});

// ── Template verification (pages/AdminTemplates.tsx) ─────────────────────────

class TemplateQueueController extends AutoDisposeAsyncNotifier<TemplateQueue> {
  Dio get _dio => ref.read(apiProvider).dio;

  @override
  Future<TemplateQueue> build() => _fetch();

  Future<TemplateQueue> _fetch() async {
    try {
      final res = await _dio.get('/admin/templates');
      final d = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : <String, dynamic>{};
      final rows = d['templates'] is List ? d['templates'] as List : const [];
      final c = d['counts'] is Map ? Map<String, dynamic>.from(d['counts'] as Map) : const <String, dynamic>{};
      return TemplateQueue(
        rows.map((t) => AdminTemplate.fromJson(Map<String, dynamic>.from(t as Map))).toList(),
        {for (final k in countKeys) k: c[k] is num ? (c[k] as num).toInt() : 0},
      );
    } catch (e) {
      throw templateError(e);
    }
  }

  Future<void> reload() async => state = await AsyncValue.guard(_fetch);

  TemplateQueue? get _queue => state.valueOrNull;

  // Swap in the server's copy and move the counts with it, as the web's apply().
  void _apply(AdminTemplate updated) {
    final q = _queue;
    if (q == null) return;
    final counts = {...q.counts};
    final old = q.templates.where((t) => t.id == updated.id).firstOrNull;
    if (old != null && counts.containsKey(old.status)) counts[old.status] = counts[old.status]! - 1;
    if (counts.containsKey(updated.status)) counts[updated.status] = counts[updated.status]! + 1;
    if (old != null && old.deleteRequested && !updated.deleteRequested) {
      counts['DELETE_REQUESTED'] = counts['DELETE_REQUESTED']! - 1;
    }
    if (old != null && !old.deleteRequested && updated.deleteRequested) {
      counts['DELETE_REQUESTED'] = counts['DELETE_REQUESTED']! + 1;
    }
    state = AsyncData(TemplateQueue([for (final t in q.templates) t.id == updated.id ? updated : t], counts));
  }

  /// PATCH /admin/templates/:id { status, review_note }. Throws the message to toast.
  Future<void> review(AdminTemplate t, String status, [String reviewNote = '']) async {
    try {
      final res = await _dio.patch('/admin/templates/${t.id}', data: {'status': status, 'review_note': reviewNote});
      _apply(AdminTemplate.fromJson(Map<String, dynamic>.from((res.data as Map)['template'] as Map)));
    } catch (e) {
      throw templateError(e);
    }
  }

  /// PATCH /admin/templates/:id/deletion { approve } — settles a removal request.
  /// Returns true when the template is gone for good, false when it was kept.
  Future<bool> settleDeletion(AdminTemplate t, bool approve) async {
    final Map<String, dynamic> d;
    try {
      final res = await _dio.patch('/admin/templates/${t.id}/deletion', data: {'approve': approve});
      d = res.data is Map ? Map<String, dynamic>.from(res.data as Map) : <String, dynamic>{};
    } catch (e) {
      throw templateError(e);
    }
    if (d['deleted'] == true) {
      final q = _queue;
      if (q != null) {
        final counts = {...q.counts};
        counts['DELETE_REQUESTED'] = (counts['DELETE_REQUESTED']! - 1).clamp(0, 1 << 30);
        if (counts.containsKey(t.status)) counts[t.status] = (counts[t.status]! - 1).clamp(0, 1 << 30);
        state = AsyncData(TemplateQueue(q.templates.where((x) => x.id != t.id).toList(), counts));
      }
      return true;
    }
    if (d['template'] is Map) _apply(AdminTemplate.fromJson(Map<String, dynamic>.from(d['template'] as Map)));
    return false;
  }
}

final templateQueueProvider =
    AsyncNotifierProvider.autoDispose<TemplateQueueController, TemplateQueue>(TemplateQueueController.new);
