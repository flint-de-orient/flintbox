import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/router/drill_down.dart';

import '../../../core/lead_score.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/inbox_models.dart';
import '../data/inbox_providers.dart';
import '../widgets/inbox_widgets.dart';

// pages/Inbox.tsx — every channel's conversations in one list ("Unified Inbox",
// or "My Conversations" for an employee, who sees only assigned conversations).
// /inbox/instagram is the same page filtered to Instagram, as on the web.
class UnifiedInboxScreen extends ConsumerStatefulWidget {
  const UnifiedInboxScreen({super.key, this.channel, this.wantSenderId});

  /// The `:channel` filter; only Instagram lands here on mobile (the other
  /// channels have their own inbox screens, as on the web).
  final Channel? channel;

  /// `/inbox/instagram?senderId=` — Contacts opens a conversation this way.
  final String? wantSenderId;

  @override
  ConsumerState<UnifiedInboxScreen> createState() => _UnifiedInboxScreenState();
}

const _tabs = <Channel?>[null, Channel.whatsapp, Channel.facebook, Channel.instagram, Channel.email];

class _UnifiedInboxScreenState extends ConsumerState<UnifiedInboxScreen> {
  String _query = '';
  bool _openedTarget = false;

  // Open a conversation in its channel's dedicated thread screen.
  void _open(UItem l) {
    switch (l.channel) {
      case Channel.whatsapp:
        context.push('/inbox/whatsapp/chat/${digitsOf(l.handle)}');
      case Channel.facebook:
        context.push(SocialChannel.facebook.chatPath(l.handle));
      case Channel.instagram:
        context.push(SocialChannel.instagram.chatPath(l.handle));
      case Channel.email:
        context.push(emailChatPath(l.handle));
    }
  }

  Future<void> _refresh() async {
    ref.invalidate(myAssignmentsProvider);
    ref.invalidate(unifiedInboxProvider);
    await ref.read(unifiedInboxProvider.future).catchError((_) => <UItem>[]);
  }

  List<UItem> _filter(List<UItem> items, List<Map>? assignments, bool isAdmin) {
    var list = items;
    // Employees: restrict to their assigned conversations (empty until loaded).
    if (!isAdmin) {
      final ids = {for (final a in assignments ?? const <Map>[]) '${a['contactId'] ?? ''}'};
      list = list.where((l) => ids.contains(l.id)).toList();
    }
    if (widget.channel != null) list = list.where((l) => l.channel == widget.channel).toList();
    final q = _query.trim().toLowerCase();
    if (q.isNotEmpty) {
      list = list
          .where((l) =>
              l.name.toLowerCase().contains(q) ||
              l.handle.toLowerCase().contains(q) ||
              l.lastMessage.toLowerCase().contains(q))
          .toList();
    }
    DateTime at(UItem l) => DateTime.tryParse(l.lastMessageAt) ?? DateTime.fromMillisecondsSinceEpoch(0);
    return [...list]..sort((a, b) => at(b).compareTo(at(a)));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final session = ref.watch(authProvider).session;
    final isAdmin = session?.isAdmin ?? true;
    final itemsAsync = ref.watch(unifiedInboxProvider);
    final assignAsync = ref.watch(myAssignmentsProvider);

    final loading = !itemsAsync.hasValue;
    final filtered = _filter(itemsAsync.valueOrNull ?? const [], assignAsync.valueOrNull, isAdmin);

    // Deep link from Contacts: open the wanted thread once the list is in.
    final want = widget.wantSenderId;
    if (want != null && !_openedTarget && itemsAsync.hasValue && assignAsync.hasValue) {
      _openedTarget = true;
      final target = filtered.where((l) => l.handle == want).firstOrNull;
      if (target != null) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _open(target) : null);
    }

    final n = filtered.length;
    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: _refresh,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            sliver: SliverList.list(children: [
              Text(
                loading ? 'Loading…' : '$n conversation${n != 1 ? 's' : ''} across your channels',
                style: TextStyle(fontSize: 14, color: c.mutedForeground),
              ),
              const SizedBox(height: 16),
              _ChannelTabs(active: widget.channel),
              const SizedBox(height: 16),
              InboxSearchBox(
                hint: 'Search name, number, email or message…',
                onChanged: (v) => setState(() => _query = v),
              ),
              const SizedBox(height: 16),
            ]),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            sliver: DecoratedSliver(
              decoration: BoxDecoration(
                color: c.card,
                borderRadius: BorderRadius.circular(Radii.xl),
                border: Border.all(color: c.border),
                boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
              ),
              sliver: filtered.isEmpty
                  ? SliverToBoxAdapter(
                      child: MutedNote(
                        loading ? 'Loading conversations…' : 'No conversations yet.',
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 48),
                      ),
                    )
                  : SliverList.separated(
                      itemCount: n,
                      separatorBuilder: (_, __) => Divider(height: 1, thickness: 1, color: c.border),
                      itemBuilder: (_, i) => _Row(item: filtered[i], first: i == 0, last: i == n - 1, onTap: _open),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

/// All / WhatsApp / Facebook / Instagram / Email pills. Each navigates, as on the
/// web: All → `/inbox`, a channel → `/inbox/<channel>` (its own inbox where one exists).
class _ChannelTabs extends StatelessWidget {
  const _ChannelTabs({required this.active});
  final Channel? active;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        for (final t in _tabs) _Tab(t: t, on: t == active, active: active),
      ],
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({required this.t, required this.on, required this.active});
  final Channel? t;
  final bool on;

  /// Which channel is being shown now; null on the combined list.
  final Channel? active;

  void _open(BuildContext context) {
    if (t == active) return;
    final path = t == null ? '/inbox' : '/inbox/${t!.name}';
    // From the combined list into one channel, the list stays behind so the
    // phone's back button returns to it. Moving between channels swaps the
    // screen instead, so back still leads to the list rather than through
    // every channel visited on the way.
    active == null ? context.drillTo(path) : context.swapTo(path);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fg = on ? Colors.white : c.mutedForeground;
    return Material(
      color: on ? Brand.primary : Colors.transparent, // style={{ backgroundColor: "#062127" }}
      shape: StadiumBorder(side: BorderSide(color: on ? Colors.transparent : c.border)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _open(context),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (t != null) ...[ChannelIcon(t!, size: 14, color: fg), const SizedBox(width: 6)],
              Text(t == null ? 'All' : channelLabel[t]!,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: fg)),
            ],
          ),
        ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.item, required this.first, required this.last, required this.onTap});
  final UItem item;
  final bool first, last;
  final ValueChanged<UItem> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final l = item;
    final muted = TextStyle(fontSize: 12, color: c.mutedForeground);
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.vertical(
        top: first ? const Radius.circular(Radii.xl) : Radius.zero,
        bottom: last ? const Radius.circular(Radii.xl) : Radius.zero,
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => onTap(l),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              ChannelAvatar(channel: l.channel),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(l.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        ),
                        const SizedBox(width: 8),
                        Text(l.lastMessageAt.isNotEmpty ? formatRelative(l.lastMessageAt) : '',
                            style: TextStyle(fontSize: 11, color: c.mutedForeground)),
                      ],
                    ),
                    Text(l.handle, maxLines: 1, overflow: TextOverflow.ellipsis, style: muted),
                    const SizedBox(height: 2),
                    Text(l.lastMessage, maxLines: 1, overflow: TextOverflow.ellipsis, style: muted),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
