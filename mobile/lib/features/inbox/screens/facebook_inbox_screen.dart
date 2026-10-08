import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/inbox_models.dart';
import '../data/inbox_providers.dart';
import '../widgets/inbox_widgets.dart';

// pages/FacebookInbox.tsx, left column ("Chats"). On a phone the web shows this
// list alone and swaps to the thread on tap; here the thread is pushed instead.
class FacebookInboxScreen extends ConsumerStatefulWidget {
  const FacebookInboxScreen({super.key, this.wantSenderId});

  /// `/inbox/facebook?senderId=` — the unified inbox, Contacts and the
  /// notification bell open a conversation this way.
  final String? wantSenderId;

  @override
  ConsumerState<FacebookInboxScreen> createState() => _FacebookInboxScreenState();
}

class _FacebookInboxScreenState extends ConsumerState<FacebookInboxScreen> {
  static const _ch = SocialChannel.facebook;
  String _query = '';
  bool _openedTarget = false;

  void _open(SocialConversation c) => context.push(_ch.chatPath(c.senderId), extra: c.name);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final async = ref.watch(socialConversationsProvider(_ch));

    // Open the conversation asked for in the URL once the list has loaded.
    final want = widget.wantSenderId;
    if (want != null && !_openedTarget && async.hasValue) {
      _openedTarget = true;
      final target = async.value!.where((x) => x.senderId == want).firstOrNull;
      if (target != null) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _open(target) : null);
    }

    return Material(
      color: c.card,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Text('Chats', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.5)),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: InboxSearchBox(
              hint: 'Search Messenger',
              height: 36,
              pill: true,
              onChanged: (v) => setState(() => _query = v),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              color: Brand.secondary,
              onRefresh: () async {
                ref.invalidate(myAssignmentsProvider);
                ref.invalidate(socialConversationsProvider(_ch));
                await ref.read(socialConversationsProvider(_ch).future).catchError((_) => <SocialConversation>[]);
              },
              child: async.when(
                skipLoadingOnRefresh: true,
                loading: () => const _Scrollable(child: LoadingState()),
                error: (e, _) => _Scrollable(
                  child: ErrorState(error: e, onRetry: () => ref.invalidate(socialConversationsProvider(_ch))),
                ),
                data: (all) {
                  final q = _query.toLowerCase();
                  final list = all.where((x) => x.name.toLowerCase().contains(q)).toList();
                  if (list.isEmpty) return const _Scrollable(child: MutedNote('No conversations yet.'));
                  return ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.only(bottom: 16),
                    itemCount: list.length,
                    itemBuilder: (_, i) => _ConversationTile(conv: list[i], onTap: () => _open(list[i])),
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Keeps pull-to-refresh working on the loading/empty/error states.
class _Scrollable extends StatelessWidget {
  const _Scrollable({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) =>
      ListView(physics: const AlwaysScrollableScrollPhysics(), children: [child]);
}

class _ConversationTile extends StatelessWidget {
  const _ConversationTile({required this.conv, required this.onTap});
  final SocialConversation conv;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final last = conv.lastMessage;
    final preview = last.isEmpty ? '' : (last.length > 30 ? '${last.substring(0, 30)}…' : last);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(Radii.lg),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                SizedBox(
                  width: 48,
                  height: 48,
                  child: Stack(
                    children: [
                      const UserAvatar(size: 48),
                      // Messenger's green presence dot.
                      Positioned(
                        right: 0,
                        bottom: 0,
                        child: Container(
                          width: 14,
                          height: 14,
                          decoration: BoxDecoration(
                            color: const Color(0xFF22C55E),
                            shape: BoxShape.circle,
                            border: Border.all(color: c.card, width: 2),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(conv.displayName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
                      Text(
                        [preview, if (conv.lastTimestamp.isNotEmpty) ' · ${formatRelative(conv.lastTimestamp)}'].join(),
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
        ),
      ),
    );
  }
}
