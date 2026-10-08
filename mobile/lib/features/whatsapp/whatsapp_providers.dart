import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/lead_score.dart';
import '../../core/providers.dart';
import '../../core/socket/socket_service.dart';
import '../auth/auth_controller.dart';
import 'data/wp_models.dart';

// State behind pages/WhatsAppInbox.tsx: the conversation list (fetchConversations
// + the conversation_updated handler) and the per-chat AI switches (fetchToggled
// + setToggle).

class WpConversationsNotifier extends AutoDisposeAsyncNotifier<List<WpConversation>> {
  /// Numbers assigned to this employee; null for an Admin (sees everything).
  Set<String>? _assigned;

  @override
  Future<List<WpConversation>> build() async {
    final session = ref.watch(authProvider.select((a) => a.session));
    final socket = ref.watch(socketProvider);
    if (socket != null) {
      ref.onDispose(socket.on('conversation_updated', _onUpdated));
    }
    if (session == null) return const [];

    final dio = ref.read(apiProvider).dio;
    final res = await dio.get('/wp/conversations');
    var data = [
      if (res.data is List)
        for (final row in res.data as List)
          if (row is Map) WpConversation.fromJson(row),
    ];

    // Employee: filter to only assigned leads.
    if (!session.isAdmin && session.userId.isNotEmpty) {
      final a = await dio.get('/assignments/employee/${session.userId}');
      _assigned = {
        if (a.data is List)
          for (final row in a.data as List)
            if (row is Map && row['channel'] == 'whatsapp')
              '${row['contactId'] ?? ''}'.replaceFirst(RegExp('^whatsapp-'), ''),
      };
      data = data.where((c) => _assigned!.contains(c.number)).toList();
    } else {
      _assigned = null;
    }
    return data;
  }

  void _onUpdated(dynamic raw) {
    if (raw is! Map) return;
    final updated = WpConversation.fromJson(raw);
    final prev = state.valueOrNull;
    if (prev == null || updated.number.isEmpty) return;
    final exists = prev.any((c) => c.number == updated.number);
    // An employee's list holds only their assigned chats; a brand-new number
    // pushed for the tenant is not theirs until an Admin assigns it.
    if (!exists && _assigned != null && !_assigned!.contains(updated.number)) return;
    final next = exists
        ? [for (final c in prev) c.number == updated.number ? c.merge(updated) : c]
        : [updated, ...prev];
    next.sort(WpConversation.newestFirst);
    state = AsyncData(next);
  }

  Future<void> refresh() async {
    ref.invalidateSelf();
    await future;
  }
}

final wpConversationsProvider =
    AsyncNotifierProvider.autoDispose<WpConversationsNotifier, List<WpConversation>>(WpConversationsNotifier.new);

/// Header-switch state for numbers that have been flipped at least once, keyed by
/// digits so formatting differences between the conversation list and the stored
/// value can't cause a mismatch. Anything absent is ON — the default.
class WpTogglesNotifier extends AutoDisposeNotifier<Map<String, bool>> {
  bool _alive = true;

  @override
  Map<String, bool> build() {
    ref.onDispose(() => _alive = false);
    _fetch();
    return const {};
  }

  // Only numbers that have been flipped at least once come back.
  Future<void> _fetch() async {
    try {
      final res = await ref.read(apiProvider).dio.get('/toggled-numbers');
      if (_alive && res.data is List) {
        state = {
          for (final r in res.data as List)
            if (r is Map) digitsOf('${r['number'] ?? ''}'): r['enabled'] != false,
        };
      }
    } catch (_) {
      // Every switch shows its ON default; flipping one still works.
    }
  }

  bool isOn(String? number) => state[digitsOf(number)] ?? true;

  /// Optimistic — the switch should feel instant; rolled back if the call fails.
  /// Returns false when the server refused it.
  Future<bool> set(String number, bool on) async {
    final key = digitsOf(number);
    final had = state.containsKey(key);
    final previous = state[key];
    state = {...state, key: on};
    try {
      await ref.read(apiProvider).dio.put('/toggled-numbers', data: {'number': number, 'enabled': on});
      return true;
    } catch (_) {
      if (!_alive) return false;
      // Restore exactly what was there — including "no entry at all".
      final next = {...state};
      if (had) {
        next[key] = previous!;
      } else {
        next.remove(key);
      }
      state = next;
      return false;
    }
  }
}

final wpTogglesProvider = NotifierProvider.autoDispose<WpTogglesNotifier, Map<String, bool>>(WpTogglesNotifier.new);
