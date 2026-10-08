import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/providers.dart';
import '../../../core/socket/socket_service.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/inbox_models.dart';
import '../data/inbox_providers.dart';
import '../widgets/inbox_widgets.dart';
import '../widgets/lead_details_sheet.dart';

// pages/FacebookInbox.tsx, right column: one Messenger thread. Instagram uses the
// same screen against /insta/* — its backend (instaController) is a copy of
// fbController, with insta_* socket events.
class SocialChatScreen extends ConsumerStatefulWidget {
  const SocialChatScreen({super.key, required this.channel, required this.senderId, this.name});
  final SocialChannel channel;
  final String senderId;

  /// Name from the list that opened the thread; the conversation list wins once loaded.
  final String? name;

  @override
  ConsumerState<SocialChatScreen> createState() => _SocialChatScreenState();
}

// Purple agent bubble (bg-purple-600).
const _agentBubble = Color(0xFF9333EA);

class _SocialChatScreenState extends ConsumerState<SocialChatScreen> {
  final _draft = TextEditingController();
  List<SocialMessage> _messages = [];
  bool _loading = true;
  SocketService? _socket;
  void Function()? _off;

  // The web keeps the "Lead details" panel in component state only (nothing is saved).
  final _details = LeadDetailsData();

  String get _room => _socket!.conversationRoom(widget.senderId);

  @override
  void initState() {
    super.initState();
    _fetchMessages();
    // Join this conversation's room for fb_new_message (insta_new_message).
    _socket = ref.read(socketProvider);
    if (_socket != null) {
      _socket!.join(_room);
      _off = _socket!.on('${widget.channel.eventPrefix}_new_message', _onSocketMessage);
    }
  }

  @override
  void dispose() {
    _off?.call();
    if (_socket != null) _socket!.leave(_room);
    _draft.dispose();
    super.dispose();
  }

  void _onSocketMessage(dynamic data) {
    if (!mounted || data is! Map || '${data['senderId'] ?? ''}' != widget.senderId) return;
    _append(SocialMessage.fromJson(data));
  }

  // Our own reply arrives twice — in the POST response and as the room echo —
  // so a message whose _id is already shown is skipped.
  void _append(SocialMessage m) {
    if (m.id != null && _messages.any((x) => x.id == m.id)) return;
    setState(() => _messages = [..._messages, m]);
  }

  Future<void> _fetchMessages() async {
    setState(() => _loading = true);
    try {
      final data = await fetchSocialMessages(ref.read(apiProvider).dio, widget.channel, widget.senderId);
      if (mounted) setState(() => _messages = data);
    } catch (_) {
      if (mounted) showToast(context, 'Failed to load messages', error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send(String name) async {
    final text = _draft.text.trim();
    if (text.isEmpty) return;
    _draft.clear();
    try {
      final res = await ref.read(apiProvider).dio.post('${widget.channel.base}/messages', data: {
        'senderId': widget.senderId,
        'name': name,
        'message': text,
        'sender': 'ai',
      });
      final data = res.data;
      if (data is Map && data['success'] == true && data['data'] is Map) {
        if (!mounted) return;
        _append(SocialMessage.fromJson(data['data'] as Map));
        ref
            .read(socialConversationsProvider(widget.channel).notifier)
            .touch(widget.senderId, text, DateTime.now().toUtc().toIso8601String());
      }
    } catch (_) {
      if (mounted) showToast(context, 'Failed to send message', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final convs = ref.watch(socialConversationsProvider(widget.channel)).valueOrNull;
    final active = convs?.where((x) => x.senderId == widget.senderId).firstOrNull;
    final name = active?.name ?? widget.name ?? '';
    final display = name.isNotEmpty ? name : widget.senderId;

    return Scaffold(
      backgroundColor: c.card,
      appBar: ChatHeader(
        title: display,
        trailing: Btn.icon(
          icon: LucideIcons.ellipsis,
          tooltip: 'Lead details',
          onPressed: () => showAppSheet(
            context,
            title: 'Lead details',
            builder: (_) => LeadDetailsSheet(data: _details, name: name, senderId: widget.senderId),
          ),
        ),
      ),
      body: Column(
        children: [
          Expanded(child: _messageList(c)),
          _Composer(controller: _draft, onSend: () => _send(name)),
        ],
      ),
    );
  }

  Widget _messageList(AppColors c) {
    if (_loading) return const Align(alignment: Alignment.topCenter, child: MutedNote('Loading messages…'));

    final rows = <Widget>[];
    if (_messages.isEmpty) rows.add(const MutedNote('No messages yet.', padding: EdgeInsets.all(8)));
    final groups = _groupMessages(_messages);
    for (var gi = 0; gi < groups.length; gi++) {
      final g = groups[gi];
      if (gi == 0 || !isSameDay(groups[gi - 1].timestamp, g.timestamp)) {
        rows.add(DateDivider(formatDateDivider(g.timestamp)));
      }
      rows.add(Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Center(
          child: Text(formatTime(g.timestamp),
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: c.mutedForeground)),
        ),
      ));
      for (final m in g.items) {
        rows.add(Padding(padding: const EdgeInsets.only(bottom: 4), child: _Bubble(msg: m)));
      }
    }

    // Reversed so the newest message sits at the bottom and stays there.
    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: _fetchMessages,
      child: ListView.builder(
        reverse: true,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        itemCount: rows.length,
        itemBuilder: (_, i) => rows[rows.length - 1 - i],
      ),
    );
  }
}

class _Group {
  _Group(this.timestamp, this.items);
  final String timestamp;
  final List<SocialMessage> items;
}

// groupMessages: a new group when more than 5 minutes pass between messages.
List<_Group> _groupMessages(List<SocialMessage> msgs) {
  final groups = <_Group>[];
  for (final m in msgs) {
    final last = groups.isEmpty ? null : groups.last;
    final prev = last == null ? null : DateTime.tryParse(last.items.last.timestamp);
    final cur = DateTime.tryParse(m.timestamp);
    final diff = (prev == null || cur == null) ? double.infinity : cur.difference(prev).inMilliseconds / 60000;
    // NaN dates (bad timestamps) stay in the open group, as `NaN > 5` is false on the web.
    final startNew = last == null || (prev != null && cur != null && diff > 5);
    if (startNew) {
      groups.add(_Group(m.timestamp, [m]));
    } else {
      last.items.add(m);
    }
  }
  return groups;
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.msg});
  final SocialMessage msg;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final isUser = msg.isUser;
    final maxW = MediaQuery.of(context).size.width * 0.62;
    const r = Radius.circular(Radii.xl);
    const rSmall = Radius.circular(Radii.md);

    return Row(
      mainAxisAlignment: isUser ? MainAxisAlignment.start : MainAxisAlignment.end,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        if (isUser) ...[
          const Padding(padding: EdgeInsets.only(bottom: 2), child: UserAvatar(size: 28)),
          const SizedBox(width: 8),
        ],
        ConstrainedBox(
          constraints: BoxConstraints(maxWidth: maxW),
          child: Column(
            crossAxisAlignment: isUser ? CrossAxisAlignment.start : CrossAxisAlignment.end,
            children: [
              if (msg.image != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: GestureDetector(
                    onTap: () => launchUrl(Uri.parse(msg.image!), mode: LaunchMode.externalApplication),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(Radii.xl),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxHeight: 224),
                        child: Image.network(
                          msg.image!,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                        ),
                      ),
                    ),
                  ),
                ),
              if (msg.message.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: isUser ? c.muted : _agentBubble,
                    borderRadius: BorderRadius.only(
                      topLeft: r,
                      topRight: r,
                      bottomLeft: isUser ? rSmall : r,
                      bottomRight: isUser ? r : rSmall,
                    ),
                  ),
                  child: Text(
                    msg.message,
                    style: TextStyle(fontSize: 14, height: 1.375, color: isUser ? c.foreground : Colors.white),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(formatTime(msg.timestamp), style: TextStyle(fontSize: 10, color: c.mutedForeground)),
              ),
            ],
          ),
        ),
        if (!isUser) const SizedBox(width: 8 + 28),
      ],
    );
  }
}

/// Messenger composer: rounded "Aa" field with a smile glyph, emerald send icon.
class _Composer extends StatelessWidget {
  const _Composer({required this.controller, required this.onSend});
  final TextEditingController controller;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      decoration: BoxDecoration(color: c.card, border: Border(top: BorderSide(color: c.border))),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            Expanded(
              child: Container(
                constraints: const BoxConstraints(minHeight: 40),
                decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(20)),
                padding: const EdgeInsets.only(left: 16, right: 8),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: controller,
                        minLines: 1,
                        maxLines: 5,
                        textInputAction: TextInputAction.send,
                        onSubmitted: (_) => onSend(),
                        style: TextStyle(fontSize: 14, height: 1.5, color: c.foreground),
                        decoration: InputDecoration(
                          isDense: true,
                          filled: false,
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          contentPadding: const EdgeInsets.symmetric(vertical: 8),
                          hintText: 'Aa',
                          hintStyle: TextStyle(fontSize: 14, color: c.mutedForeground),
                        ),
                      ),
                    ),
                    Icon(LucideIcons.smile, size: 20, color: c.mutedForeground),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 4),
            ValueListenableBuilder(
              valueListenable: controller,
              builder: (_, v, __) {
                final enabled = v.text.trim().isNotEmpty;
                return Opacity(
                  opacity: enabled ? 1 : 0.3,
                  child: IconButton(
                    tooltip: 'Send',
                    onPressed: enabled ? onSend : null,
                    icon: const Icon(LucideIcons.send, size: 20, color: Brand.secondary),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
