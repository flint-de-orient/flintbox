import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/inbox_models.dart';
import '../data/inbox_providers.dart';
import '../widgets/inbox_widgets.dart';

// pages/EmailInbox.tsx, conversation list. The thread is pushed on tap, as the
// web swaps panes at phone width.
class EmailInboxScreen extends ConsumerStatefulWidget {
  const EmailInboxScreen({super.key, this.wantEmail});

  /// `/inbox/email?email=` — the unified inbox, Contacts and the notification
  /// bell open a conversation this way.
  final String? wantEmail;

  @override
  ConsumerState<EmailInboxScreen> createState() => _EmailInboxScreenState();
}

class _EmailInboxScreenState extends ConsumerState<EmailInboxScreen> {
  String _query = '';
  bool _openedTarget = false;

  void _open(EmailConversation c) => context.push(emailChatPath(c.email), extra: c.name);

  Future<void> _refresh() async {
    ref.invalidate(myAssignmentsProvider);
    ref.invalidate(emailConversationsProvider);
    await ref.read(emailConversationsProvider.future).catchError((_) => <EmailConversation>[]);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final async = ref.watch(emailConversationsProvider);
    final q = _query.toLowerCase();
    final filtered = (async.valueOrNull ?? const <EmailConversation>[])
        .where((x) => x.name.toLowerCase().contains(q) || x.email.toLowerCase().contains(q))
        .toList();

    final want = widget.wantEmail;
    if (want != null && !_openedTarget && async.hasValue) {
      _openedTarget = true;
      final target = async.value!.where((x) => x.email.toLowerCase() == want.toLowerCase()).firstOrNull;
      if (target != null) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _open(target) : null);
    }

    final n = filtered.length;
    return Material(
      color: c.card,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(LucideIcons.mail, size: 20, color: c.email),
                    const SizedBox(width: 8),
                    const Text('Email Inbox',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.4)),
                  ],
                ),
                const SizedBox(height: 2),
                Text('$n ${n == 1 ? 'conversation' : 'conversations'}',
                    style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                const SizedBox(height: 12),
                InboxSearchBox(
                  hint: 'Search by name or email…',
                  height: 36,
                  onChanged: (v) => setState(() => _query = v),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              color: Brand.secondary,
              onRefresh: _refresh,
              child: async.hasError && !async.hasValue
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: [ErrorState(error: async.error!, onRetry: () => ref.invalidate(emailConversationsProvider))],
                    )
                  : !async.hasValue
                      ? ListView(physics: const AlwaysScrollableScrollPhysics(), children: const [LoadingState()])
                      : filtered.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              children: const [MutedNote('No conversations yet.')],
                            )
                          : ListView.builder(
                              physics: const AlwaysScrollableScrollPhysics(),
                              itemCount: n,
                              itemBuilder: (_, i) => _Tile(conv: filtered[i], onTap: () => _open(filtered[i])),
                            ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.conv, required this.onTap});
  final EmailConversation conv;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border.withValues(alpha: 0.6)))),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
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
                        child: Text(conv.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                      ),
                      const SizedBox(width: 8),
                      Text(formatRelative(conv.lastTimestamp), style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                    ],
                  ),
                  Text(conv.email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: Color(0xFF3B82F6))), // text-blue-500
                  const SizedBox(height: 2),
                  Text(conv.lastMessage,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
