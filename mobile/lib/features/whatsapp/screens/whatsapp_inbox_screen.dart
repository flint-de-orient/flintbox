import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/lead_score.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/wp_models.dart';
import '../whatsapp_providers.dart';

/// Path of one chat. The number goes in the path; the name rides along for a
/// contact with no history yet (opened from Customers/Contacts), as the web's
/// `?number=…&name=…`.
String whatsappChatPath(String number, {String name = ''}) =>
    '/inbox/whatsapp/chat/${Uri.encodeComponent(number)}${name.isEmpty ? '' : '?name=${Uri.encodeQueryComponent(name)}'}';

// The left pane of pages/WhatsAppInbox.tsx. On a phone the chat panel is its
// own pushed screen (the web does the same below md: one pane at a time).
class WhatsAppInboxScreen extends ConsumerStatefulWidget {
  const WhatsAppInboxScreen({super.key, this.wantNumber, this.wantName = ''});

  /// `?number=` — open this chat straight away (from Contacts, Inbox, the bell).
  final String? wantNumber;

  /// `?name=` — the name to show until the contact replies.
  final String wantName;

  @override
  ConsumerState<WhatsAppInboxScreen> createState() => _WhatsAppInboxScreenState();
}

class _WhatsAppInboxScreenState extends ConsumerState<WhatsAppInboxScreen> {
  String _query = '';
  String? _handledWant;

  @override
  void didUpdateWidget(covariant WhatsAppInboxScreen old) {
    super.didUpdateWidget(old);
    if (old.wantNumber != widget.wantNumber) _handledWant = null;
  }

  // Once the list is in, open the requested chat — the matching conversation if
  // there is one, otherwise an empty chat so a first message can be sent.
  void _openWanted(List<WpConversation> data) {
    final want = widget.wantNumber;
    if (want == null || want.isEmpty || _handledWant == want) return;
    _handledWant = want;
    final target = data.where((c) => sameNumber(c.number, want)).firstOrNull;
    final path = target != null
        ? whatsappChatPath(target.number, name: target.name)
        : whatsappChatPath(digitsOf(want), name: widget.wantName);
    // Remembered in _handledWant, so coming back to the list doesn't reopen it.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.push(path);
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    ref.listen(wpConversationsProvider, (_, next) {
      if (next.hasError && !next.isLoading) showToast(context, 'Failed to load conversations', error: true);
    });
    final async = ref.watch(wpConversationsProvider);
    if (async.hasValue && !async.isLoading) _openWanted(async.requireValue);
    final q = _query.toLowerCase();

    return ColoredBox(
      color: c.card,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border), top: BorderSide(color: c.border))),
            child: SearchField(hint: 'Search or start new chat', onChanged: (v) => setState(() => _query = v)),
          ),
          Expanded(
            child: AsyncBody<List<WpConversation>>(
              value: async,
              onRetry: () => ref.invalidate(wpConversationsProvider),
              data: (all) {
                final filtered = all
                    .where((x) => x.name.toLowerCase().contains(q) || x.number.toLowerCase().contains(q))
                    .toList();
                return RefreshIndicator(
                  color: Brand.secondary,
                  onRefresh: () => ref.read(wpConversationsProvider.notifier).refresh(),
                  child: filtered.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(32),
                              child: Text('No conversations yet.',
                                  textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                            ),
                          ],
                        )
                      : ListView.builder(
                          physics: const AlwaysScrollableScrollPhysics(),
                          itemCount: filtered.length,
                          itemBuilder: (_, i) => _ConversationRow(
                            conv: filtered[i],
                            onTap: () =>
                                context.push(whatsappChatPath(filtered[i].number, name: filtered[i].name)),
                          ),
                        ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _ConversationRow extends StatelessWidget {
  const _ConversationRow({required this.conv, required this.onTap});
  final WpConversation conv;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border.withValues(alpha: 0.5)))),
        child: Row(
          children: [
            const UserAvatar(size: 40),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          conv.name.isNotEmpty ? conv.name : conv.number,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.foreground),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(formatRelative(conv.lastTimestamp),
                          style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    conv.lastMessage,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 12, color: c.mutedForeground),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
