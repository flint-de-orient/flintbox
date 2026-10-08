import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../../shared/widgets/aurora_background.dart';
import '../data/inbox_models.dart';
import '../data/inbox_providers.dart';
import '../widgets/email_html.dart';
import '../widgets/inbox_widgets.dart';

// pages/EmailInbox.tsx, chat panel: one email conversation. Agent replies show
// as the rendered email (right), the lead's mails as bubbles (left).
class EmailChatScreen extends ConsumerStatefulWidget {
  const EmailChatScreen({super.key, required this.email, this.name});
  final String email;

  /// Name from the list that opened the thread; the conversation list wins once loaded.
  final String? name;

  @override
  ConsumerState<EmailChatScreen> createState() => _EmailChatScreenState();
}

// EmailInbox.tsx N8N_WEBHOOK — the reply is mailed by n8n, then saved to the backend.
const _n8nWebhook = 'https://n8n.flintdeorient.in/webhook-test/send-reply';

class _EmailChatScreenState extends ConsumerState<EmailChatScreen> {
  final _draft = TextEditingController();
  List<EmailChatMessage> _messages = [];
  bool _loading = true;

  // External webhook: a plain client so the bearer token and tenant id stay
  // on our backend, as apiClient.ts only decorates /api-backend requests.
  // Any HTTP status counts as delivered, as fetch() only rejects on network errors.
  static final _plain = Dio(BaseOptions(
    connectTimeout: const Duration(seconds: 15),
    receiveTimeout: const Duration(seconds: 30),
    validateStatus: (_) => true,
  ));

  @override
  void initState() {
    super.initState();
    _fetchMessages();
  }

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _fetchMessages({bool spinner = true}) async {
    if (spinner) setState(() => _loading = true);
    try {
      final data = await fetchEmailChat(ref.read(apiProvider).dio, widget.email);
      if (mounted) setState(() => _messages = data);
    } catch (_) {
      if (mounted) showToast(context, 'Failed to load messages', error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send(String email, String name) async {
    final text = _draft.text.trim();
    if (text.isEmpty) return;
    _draft.clear();
    try {
      // 1. Send to n8n webhook
      await _plain.post(_n8nWebhook, data: {'email': email, 'name': name, 'message': text});

      // 2. Save to MongoDB
      final res = await ref.read(apiProvider).dio.post('/messages', data: {
        'email': email,
        'name': name,
        'sender': 'ai',
        'message': text,
      });
      final data = res.data;
      if (data is Map && data['success'] == true) {
        // Re-fetch to get the rendered email template version.
        await _fetchMessages();
        ref.read(emailConversationsProvider.notifier).touch(email, text, DateTime.now().toUtc().toIso8601String());
      }
    } catch (_) {
      if (mounted) showToast(context, 'Failed to send message', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final convs = ref.watch(emailConversationsProvider).valueOrNull;
    final active = convs?.where((x) => x.email.toLowerCase() == widget.email.toLowerCase()).firstOrNull;
    final email = active?.email ?? widget.email;
    final name = active?.name ?? widget.name ?? '';

    return Scaffold(
      backgroundColor: c.background,
      appBar: ChatHeader(
        title: name.isNotEmpty ? name : email,
        subtitle: email,
        avatarSize: 36,
        height: 64,
        titleSize: 14,
      ),
      body: Column(
        children: [
          Expanded(child: AuroraBackground(child: _messageList(c))),
          _Composer(
            controller: _draft,
            hint: 'Reply to $name…',
            onSend: () => _send(email, name),
          ),
        ],
      ),
    );
  }

  Widget _messageList(AppColors c) {
    if (_loading) return const Align(alignment: Alignment.topCenter, child: MutedNote('Loading messages…'));

    final rows = <Widget>[];
    if (_messages.isEmpty) rows.add(const MutedNote('No messages yet.', padding: EdgeInsets.all(8)));
    for (var i = 0; i < _messages.length; i++) {
      final m = _messages[i];
      if (i == 0 || !isSameDay(_messages[i - 1].timestamp, m.timestamp)) {
        rows.add(DateDivider(formatDateDivider(m.timestamp)));
      }
      rows.add(Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: m.isEmail ? _EmailCard(msg: m) : _LeadBubble(msg: m),
      ));
    }

    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: () => _fetchMessages(spinner: false),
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

/// AI → right-aligned email card (bg-white, border, shadow-md).
class _EmailCard extends StatelessWidget {
  const _EmailCard({required this.msg});
  final EmailChatMessage msg;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Align(
      alignment: Alignment.centerRight,
      child: FractionallySizedBox(
        widthFactor: 0.9,
        child: Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(Radii.xl),
            border: Border.all(color: c.border),
            boxShadow: const [
              BoxShadow(color: Color(0x1A000000), blurRadius: 6, offset: Offset(0, 4), spreadRadius: -1),
              BoxShadow(color: Color(0x1A000000), blurRadius: 4, offset: Offset(0, 2), spreadRadius: -2),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), child: EmailHtml(msg.html ?? '')),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Text(formatTime(msg.timestamp),
                    textAlign: TextAlign.right, style: TextStyle(fontSize: 10, color: c.mutedForeground)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// User → left-aligned bubble.
class _LeadBubble extends StatelessWidget {
  const _LeadBubble({required this.msg});
  final EmailChatMessage msg;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Align(
      alignment: Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.card,
            borderRadius: const BorderRadius.only(
              topLeft: Radius.circular(Radii.xl),
              topRight: Radius.circular(Radii.xl),
              bottomRight: Radius.circular(Radii.xl),
              bottomLeft: Radius.circular(Radii.md),
            ),
            boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.06), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(msg.text ?? '', style: TextStyle(fontSize: 14, color: c.foreground)),
              const SizedBox(height: 4),
              Text(formatTime(msg.timestamp), style: TextStyle(fontSize: 10, color: c.mutedForeground)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Reply box (light #F8FAFC textarea) and the round emerald send button.
class _Composer extends StatelessWidget {
  const _Composer({required this.controller, required this.hint, required this.onSend});
  final TextEditingController controller;
  final String hint;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(Radii.md),
      borderSide: BorderSide(color: c.input),
    );
    return Container(
      decoration: BoxDecoration(color: c.card, border: Border(top: BorderSide(color: c.border))),
      padding: const EdgeInsets.all(12),
      child: SafeArea(
        top: false,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 128),
                child: TextField(
                  controller: controller,
                  minLines: 1,
                  maxLines: 5,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => onSend(),
                  style: const TextStyle(fontSize: 14, color: Color(0xFF171717)),
                  cursorColor: const Color(0xFF171717),
                  decoration: InputDecoration(
                    isDense: true,
                    filled: true,
                    fillColor: Brand.neutral,
                    hintText: hint,
                    hintStyle: TextStyle(fontSize: 14, color: c.mutedForeground),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    border: border,
                    enabledBorder: border,
                    focusedBorder: border.copyWith(borderSide: BorderSide(color: c.ring, width: 2)),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            ValueListenableBuilder(
              valueListenable: controller,
              builder: (_, v, __) {
                final enabled = v.text.trim().isNotEmpty;
                return Opacity(
                  opacity: enabled ? 1 : 0.5,
                  child: Material(
                    color: Brand.secondary,
                    shape: const CircleBorder(),
                    elevation: 0,
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: enabled ? onSend : null,
                      child: Container(
                        width: 40,
                        height: 40,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(shape: BoxShape.circle, boxShadow: c.shadowGlow),
                        child: const Icon(LucideIcons.send, size: 16, color: Colors.white),
                      ),
                    ),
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
