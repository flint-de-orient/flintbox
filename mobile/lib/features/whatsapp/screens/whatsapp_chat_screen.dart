import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/socket/socket_service.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/wp_models.dart';
import '../data/wp_webhook.dart';
import '../whatsapp_providers.dart';
import '../widgets/ai_sparkle_icon.dart';
import '../widgets/chat_input.dart';
import '../widgets/contact_follow_up.dart';
import '../widgets/message_bubble.dart';

// The right pane of pages/WhatsAppInbox.tsx: header (contact, AI switch,
// follow-up notes), the WhatsApp-styled thread and the composer.
class WhatsAppChatScreen extends ConsumerStatefulWidget {
  const WhatsAppChatScreen({super.key, required this.number, this.name = ''});
  final String number;

  /// Shown until the conversation list (or the contact's first reply) names them.
  final String name;

  @override
  ConsumerState<WhatsAppChatScreen> createState() => _WhatsAppChatScreenState();
}

class _WhatsAppChatScreenState extends ConsumerState<WhatsAppChatScreen> {
  final _draft = TextEditingController();
  final _scroll = ScrollController();
  // The send webhook is an external n8n endpoint: like the web's plain fetch, it
  // gets no bearer token or tenant header.
  final _hookDio = Dio(BaseOptions(connectTimeout: const Duration(seconds: 15)));

  List<WpMessage> _messages = const [];
  bool _loading = false;
  SelectedFile? _file;
  bool _togglePending = false;

  SocketService? _socket;
  String? _room;
  void Function()? _offNewMessage;

  @override
  void initState() {
    super.initState();
    // Join the per-conversation room, namespaced by tenant, and leave it again on
    // close — otherwise the socket stays subscribed to every chat ever opened.
    _socket = ref.read(socketProvider);
    if (_socket != null && widget.number.isNotEmpty) {
      _room = _socket!.conversationRoom(widget.number);
      _socket!.join(_room!);
      _offNewMessage = _socket!.on('new_message', _onNewMessage);
    }
    _fetchMessages();
  }

  @override
  void dispose() {
    _offNewMessage?.call();
    if (_room != null) _socket?.leave(_room!);
    _draft.dispose();
    _scroll.dispose();
    _hookDio.close();
    super.dispose();
  }

  void _onNewMessage(dynamic raw) {
    if (raw is! Map || !mounted) return;
    final msg = WpMessage.fromJson(raw);
    // Only append to the chat that is actually open — a message from another
    // contact must not land in this conversation.
    if (!sameNumber(msg.number, widget.number)) return;
    setState(() => _messages = [..._messages, msg]);
    _scrollToBottom();
  }

  Future<void> _fetchMessages() async {
    setState(() => _loading = true);
    try {
      final res = await ref.read(apiProvider).dio.get('/wp/messages', queryParameters: {'number': widget.number});
      if (!mounted) return;
      setState(() => _messages = [
            if (res.data is List)
              for (final m in res.data as List)
                if (m is Map) WpMessage.fromJson(m),
          ]);
      _scrollToBottom();
    } catch (_) {
      if (mounted) showToast(context, 'Failed to load messages', error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // The list is reversed, so "bottom" is offset 0.
  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(0, duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
      }
    });
  }

  String _webhook() {
    final fresh = ref.read(whatsappWebhookProvider).valueOrNull;
    if (fresh != null) return fresh;
    final s = ref.read(authProvider).session;
    return s == null ? '' : resolveWhatsappWebhook(slug: s.tenantSlug, stored: s.tenantWebhook);
  }

  Future<void> _send(String name) async {
    final text = _draft.text.trim();
    final file = _file;
    if ((text.isEmpty && file == null) || widget.number.isEmpty) return;
    // No number connected for this tenant yet. Say so instead of posting to
    // someone else's webhook or failing silently.
    final hook = _webhook();
    if (hook.isEmpty) {
      showToast(context, 'WhatsApp sending is not set up for this account yet.', error: true);
      return;
    }
    _draft.clear();
    setState(() => _file = null);

    // Nothing is appended here: n8n saves the outgoing message through
    // POST /wp/messages, and its new_message push draws the bubble.
    try {
      if (file != null) {
        await _hookDio.post(hook,
            data: FormData.fromMap({
              'number': widget.number,
              'name': name,
              'message': text,
              'fileType': file.type,
              'file': await MultipartFile.fromFile(file.path, filename: file.name),
            }));
      } else {
        await _hookDio.post(hook,
            data: {'number': widget.number, 'name': name, 'message': text},
            options: Options(contentType: Headers.jsonContentType));
      }
    } catch (_) {
      if (mounted) showToast(context, 'Failed to send message', error: true);
    }
  }

  Future<void> _toggleAi(bool on) async {
    setState(() => _togglePending = true);
    final ok = await ref.read(wpTogglesProvider.notifier).set(widget.number, on);
    if (!mounted) return;
    setState(() => _togglePending = false);
    if (!ok) showToast(context, 'Could not switch ${on ? 'on' : 'off'}', error: true);
  }

  @override
  Widget build(BuildContext context) {
    // The header follows the conversation list, so a name that arrives over the
    // socket shows up here too.
    final conv = ref
        .watch(wpConversationsProvider)
        .valueOrNull
        ?.where((c) => c.number == widget.number)
        .firstOrNull;
    final name = conv?.name.isNotEmpty == true ? conv!.name : widget.name;
    ref.watch(whatsappWebhookProvider); // fetch early so the first send has it
    ref.watch(wpTogglesProvider);
    final aiOn = ref.read(wpTogglesProvider.notifier).isOn(widget.number);

    return Scaffold(
      backgroundColor: WaColors.of(context).wallpaper,
      appBar: _ChatHeader(
        name: name,
        number: widget.number,
        aiOn: aiOn,
        togglePending: _togglePending,
        onToggle: () => _toggleAi(!aiOn),
      ),
      body: Column(
        children: [
          Expanded(child: ChatWallpaper(child: _thread())),
          ChatInput(
            controller: _draft,
            onSend: () => _send(name),
            selectedFile: _file,
            onFileChanged: (f) => setState(() => _file = f),
          ),
        ],
      ),
    );
  }

  Widget _thread() {
    const note = TextStyle(fontSize: 14, color: WaColors.gray500);
    if (_loading) {
      return const Align(
        alignment: Alignment.topCenter,
        child: Padding(padding: EdgeInsets.all(16), child: Text('Loading messages…', style: note)),
      );
    }
    if (_messages.isEmpty) {
      return const Align(
        alignment: Alignment.topCenter,
        child: Padding(padding: EdgeInsets.all(16), child: Text('No messages yet.', style: note)),
      );
    }

    // Chronological rows with a day divider before the first message of each day.
    final rows = <Widget>[];
    for (var i = 0; i < _messages.length; i++) {
      final m = _messages[i];
      if (i == 0 || !isSameDay(_messages[i - 1].timestamp, m.timestamp)) {
        rows.add(DateDivider(timestamp: m.timestamp));
      }
      rows.add(Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: MessageBubble(msg: m)));
    }

    // Reversed so the thread opens at the newest message and stays anchored there.
    return ListView.builder(
      controller: _scroll,
      reverse: true,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      itemCount: rows.length,
      itemBuilder: (_, i) => rows[rows.length - 1 - i],
    );
  }
}

/// h-16 border-b bg-card header: back, avatar, name + number, AI switch, notes.
class _ChatHeader extends StatelessWidget implements PreferredSizeWidget {
  const _ChatHeader({
    required this.name,
    required this.number,
    required this.aiOn,
    required this.togglePending,
    required this.onToggle,
  });
  final String name, number;
  final bool aiOn, togglePending;
  final VoidCallback onToggle;

  @override
  Size get preferredSize => const Size.fromHeight(64);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final title = name.isNotEmpty ? name : number;
    return Container(
      decoration: BoxDecoration(color: c.card, border: Border(bottom: BorderSide(color: c.border))),
      child: SafeArea(
        bottom: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              IconButton(
                tooltip: 'Back',
                icon: Icon(LucideIcons.arrowLeft, size: 20, color: c.mutedForeground),
                onPressed: () => context.canPop() ? context.pop() : context.go('/inbox/whatsapp'),
              ),
              const UserAvatar(size: 36),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
                    Text(number,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ],
                ),
              ),
              // On/off for this chat. Available to every user, no role check.
              Semantics(
                button: true,
                toggled: aiOn,
                label: 'Turn AI replies ${aiOn ? 'off' : 'on'} for $title',
                child: Tooltip(
                  message: aiOn ? 'AI replies are ON for this chat' : 'AI replies are OFF for this chat',
                  child: Opacity(
                    opacity: togglePending ? 0.5 : 1,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(Radii.md),
                      onTap: togglePending ? null : onToggle,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text('Ai',
                                style: TextStyle(
                                  fontSize: 13,
                                  height: 1,
                                  fontWeight: FontWeight.w600,
                                  color: aiOn ? c.foreground : c.mutedForeground.withValues(alpha: 0.6),
                                )),
                            const SizedBox(width: 4),
                            AiSparkleIcon(size: 24, on: aiOn),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              // Pulled in a little: these two controls belong together.
              ContactFollowUp(channel: 'whatsapp', contactId: number, contactName: name),
              const SizedBox(width: 8),
            ],
          ),
        ),
      ),
    );
  }
}
