import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../../core/socket/socket_service.dart';
import '../../../shared/widgets/channel_icon.dart';
import '../../auth/auth_controller.dart';
import 'inbox_models.dart';

// Data for the inbox screens. Each list is fetched the way its web page does it;
// employees only ever see what GET /assignments/employee/:userId hands them.

/// Assignment rows ({contactId, channel, …}) of the signed-in employee.
/// Null for admins, who see everything. A failed load counts as "nothing assigned",
/// as Inbox.tsx does with `.catch(() => setAssignedIds(new Set()))`.
final myAssignmentsProvider = FutureProvider.autoDispose<List<Map>?>((ref) async {
  final s = ref.watch(authProvider).session;
  if (s == null || s.isAdmin || s.userId.isEmpty) return null;
  try {
    final res = await ref.read(apiProvider).dio.get('/assignments/employee/${s.userId}');
    return res.data is List ? (res.data as List).whereType<Map>().toList() : <Map>[];
  } catch (_) {
    return <Map>[];
  }
});

/// The handles assigned to this employee on one channel, with the
/// `facebook-` / `email-` prefix stripped — FacebookInbox/EmailInbox fetchConversations.
Set<String> assignedHandles(List<Map> rows, Channel ch, {bool lower = false}) {
  final out = <String>{};
  for (final a in rows) {
    if (a['channel'] != ch.name) continue;
    final id = '${a['contactId'] ?? ''}'.replaceFirst(RegExp('^${ch.name}-'), '');
    out.add(lower ? id.toLowerCase() : id);
  }
  return out;
}

List _asList(dynamic d) => d is List ? d : const [];

// ── Unified inbox (Inbox.tsx) ──────────────────────────────────────────────

/// Every channel's conversations in one list. Like Promise.allSettled on the web,
/// a channel whose request fails is simply left out.
final unifiedInboxProvider = FutureProvider.autoDispose<List<UItem>>((ref) async {
  final dio = ref.read(apiProvider).dio;
  Future<List> get(String path) async {
    try {
      return _asList((await dio.get(path)).data);
    } catch (_) {
      return const [];
    }
  }

  final r = await Future.wait([
    get('/wp/conversations'),
    get('/fb/conversations'),
    get('/insta/conversations'),
    get('/conversations'),
  ]);

  final all = <UItem>[];
  void push(List rows, Channel ch, String key) {
    for (final c in rows.whereType<Map>()) {
      final handle = '${c[key] ?? ''}';
      if (handle.isEmpty) continue;
      final name = '${c['name'] ?? ''}';
      all.add(UItem(
        id: '${ch.name}-$handle',
        name: name.isNotEmpty ? name : handle,
        handle: handle,
        channel: ch,
        lastMessage: '${c['lastMessage'] ?? ''}',
        lastMessageAt: '${c['lastTimestamp'] ?? ''}',
      ));
    }
  }

  push(r[0], Channel.whatsapp, 'number');
  push(r[1], Channel.facebook, 'senderId');
  push(r[2], Channel.instagram, 'senderId');
  push(r[3], Channel.email, 'email');
  return all;
});

// ── Facebook / Instagram conversation lists (FacebookInbox.tsx) ────────────

/// Conversation list for one social channel, kept live from the socket:
/// `<prefix>_conversation_updated` (tenant room) upserts a row and
/// `<prefix>_new_message` (conversation room, while a thread is open) bumps it.
class SocialConversationsNotifier extends AutoDisposeFamilyAsyncNotifier<List<SocialConversation>, SocialChannel> {
  /// Null for admins; otherwise the sender ids this employee may see.
  Set<String>? _allowed;

  @override
  Future<List<SocialConversation>> build(SocialChannel arg) async {
    final socket = ref.watch(socketProvider);
    if (socket != null) {
      final offUpdated = socket.on('${arg.eventPrefix}_conversation_updated', _onUpdated);
      final offNew = socket.on('${arg.eventPrefix}_new_message', _onNewMessage);
      ref.onDispose(() {
        offUpdated();
        offNew();
      });
    }

    final dio = ref.read(apiProvider).dio;
    final List data;
    try {
      data = _asList((await dio.get('${arg.base}/conversations')).data);
    } catch (_) {
      throw 'Failed to load conversations';
    }
    var list = data.whereType<Map>().map(SocialConversation.fromJson).toList();

    final assignments = await ref.watch(myAssignmentsProvider.future);
    if (assignments != null) {
      _allowed = assignedHandles(assignments, arg.channel);
      list = list.where((c) => _allowed!.contains(c.senderId)).toList();
    } else {
      _allowed = null;
    }
    return list;
  }

  void _onUpdated(dynamic u) {
    final cur = state.valueOrNull;
    if (u is! Map || cur == null) return;
    final id = '${u['senderId'] ?? ''}';
    if (id.isEmpty) return;
    final i = cur.indexWhere((c) => c.senderId == id);
    if (i >= 0) {
      state = AsyncData([...cur]..[i] = cur[i].merge(u));
    } else if (_allowed == null || _allowed!.contains(id)) {
      // New conversation: prepend, as the web does (employees only for their own leads).
      state = AsyncData([SocialConversation.fromJson(u), ...cur]);
    }
  }

  void _onNewMessage(dynamic m) {
    if (m is! Map) return;
    touch('${m['senderId'] ?? ''}', '${m['message'] ?? ''}', '${m['timestamp'] ?? ''}');
  }

  /// Update a row's preview after a message in that conversation.
  void touch(String senderId, String lastMessage, String lastTimestamp) {
    final cur = state.valueOrNull;
    if (cur == null) return;
    state = AsyncData([
      for (final c in cur)
        c.senderId == senderId ? c.copyWith(lastMessage: lastMessage, lastTimestamp: lastTimestamp) : c,
    ]);
  }
}

final socialConversationsProvider = AsyncNotifierProvider.autoDispose
    .family<SocialConversationsNotifier, List<SocialConversation>, SocialChannel>(SocialConversationsNotifier.new);

/// GET /fb/messages?senderId= (or /insta/messages).
Future<List<SocialMessage>> fetchSocialMessages(Dio dio, SocialChannel ch, String senderId) async {
  final res = await dio.get('${ch.base}/messages', queryParameters: {'senderId': senderId});
  return _asList(res.data).whereType<Map>().map(SocialMessage.fromJson).toList();
}

// ── Email conversation list (EmailInbox.tsx) ───────────────────────────────

class EmailConversationsNotifier extends AutoDisposeAsyncNotifier<List<EmailConversation>> {
  @override
  Future<List<EmailConversation>> build() async {
    final dio = ref.read(apiProvider).dio;
    final List data;
    try {
      data = _asList((await dio.get('/conversations')).data);
    } catch (_) {
      throw 'Failed to load conversations';
    }
    var list = data.whereType<Map>().map(EmailConversation.fromJson).toList();

    final assignments = await ref.watch(myAssignmentsProvider.future);
    if (assignments != null) {
      final allowed = assignedHandles(assignments, Channel.email, lower: true);
      list = list.where((c) => allowed.contains(c.email.toLowerCase())).toList();
    }
    return list;
  }

  void touch(String email, String lastMessage, String lastTimestamp) {
    final cur = state.valueOrNull;
    if (cur == null) return;
    state = AsyncData([
      for (final c in cur) c.email == email ? c.copyWith(lastMessage: lastMessage, lastTimestamp: lastTimestamp) : c,
    ]);
  }
}

final emailConversationsProvider =
    AsyncNotifierProvider.autoDispose<EmailConversationsNotifier, List<EmailConversation>>(EmailConversationsNotifier.new);

/// GET /api/chat/:email — agent replies already rendered into the email template.
Future<List<EmailChatMessage>> fetchEmailChat(Dio dio, String email) async {
  final res = await dio.get('/api/chat/${Uri.encodeComponent(email)}');
  return _asList(res.data).whereType<Map>().map(EmailChatMessage.fromJson).toList();
}
