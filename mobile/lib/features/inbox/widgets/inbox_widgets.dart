import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';

// Small pieces shared by the inbox screens.

/// The inbox search inputs. Default is the light box the web hard-codes
/// (`border rounded-md style={{ backgroundColor: "#F8FAFC" }}`, neutral-900 text,
/// same in dark mode); [pill] is Messenger's `rounded-full bg-muted` variant.
class InboxSearchBox extends StatefulWidget {
  const InboxSearchBox({super.key, required this.hint, required this.onChanged, this.height = 40, this.pill = false});
  final String hint;
  final ValueChanged<String> onChanged;
  final double height;
  final bool pill;

  @override
  State<InboxSearchBox> createState() => _InboxSearchBoxState();
}

class _InboxSearchBoxState extends State<InboxSearchBox> {
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _focus.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final pill = widget.pill;
    final focused = _focus.hasFocus;
    return Container(
      height: widget.height,
      padding: EdgeInsets.symmetric(horizontal: pill ? 12 : 10),
      decoration: BoxDecoration(
        color: pill ? c.muted : Brand.neutral,
        borderRadius: BorderRadius.circular(pill ? 999 : Radii.md),
        // focus-within:ring-2 ring-ring
        border: Border.all(
          color: focused && !pill ? c.ring : (pill ? Colors.transparent : c.border),
          width: focused && !pill ? 2 : 1,
        ),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.search, size: 16, color: c.mutedForeground),
          const SizedBox(width: 8),
          Expanded(
            child: TextField(
              focusNode: _focus,
              onChanged: widget.onChanged,
              style: TextStyle(fontSize: 14, color: pill ? c.foreground : const Color(0xFF171717)),
              cursorColor: pill ? c.foreground : const Color(0xFF171717),
              decoration: InputDecoration(
                isDense: true,
                filled: false,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
                hintText: widget.hint,
                hintStyle: TextStyle(fontSize: 14, color: pill ? c.mutedForeground : const Color(0xFF737373)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Avatar with the small channel badge at its corner (Inbox.tsx list rows).
class ChannelAvatar extends StatelessWidget {
  const ChannelAvatar({super.key, required this.channel, this.size = 40});
  final Channel channel;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SizedBox(
      width: size + 2,
      height: size + 2,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          UserAvatar(size: size),
          Positioned(
            right: -2,
            bottom: -2,
            child: Container(
              width: 16,
              height: 16,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: const Color(0xFFF1F5F9), // channelMeta bg-slate-100
                shape: BoxShape.circle,
                border: Border.all(color: c.card, width: 2),
              ),
              child: ChannelIcon(channel, size: 10, color: const Color(0xFF64748B)), // text-slate-500
            ),
          ),
        ],
      ),
    );
  }
}

/// Chat date divider: "Today" / "Yesterday" / a date, in a muted pill.
class DateDivider extends StatelessWidget {
  const DateDivider(this.label, {super.key});
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          decoration: BoxDecoration(
            color: c.muted,
            borderRadius: BorderRadius.circular(Radii.md),
            boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.mutedForeground)),
        ),
      ),
    );
  }
}

/// Header of a pushed thread screen: card surface, border-bottom, back arrow,
/// avatar, name and an optional second line — the web's chat <header>.
class ChatHeader extends StatelessWidget implements PreferredSizeWidget {
  const ChatHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.avatarSize = 38,
    this.height = 60,
    this.titleSize = 15,
    this.trailing,
  });
  final String title;
  final String? subtitle;
  final double avatarSize, height, titleSize;
  final Widget? trailing;

  @override
  Size get preferredSize => Size.fromHeight(height);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: c.card,
      child: SafeArea(
        bottom: false,
        child: Container(
          height: height,
          padding: const EdgeInsets.symmetric(horizontal: 8),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
          child: Row(
            children: [
              Btn.icon(
                icon: LucideIcons.arrowLeft,
                tooltip: 'Back',
                onPressed: () => context.canPop() ? context.pop() : context.go('/inbox'),
              ),
              const SizedBox(width: 4),
              UserAvatar(size: avatarSize),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: titleSize, fontWeight: FontWeight.w600, color: c.foreground)),
                    if (subtitle != null && subtitle!.isNotEmpty)
                      Text(subtitle!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ],
                ),
              ),
              if (trailing != null) trailing!,
            ],
          ),
        ),
      ),
    );
  }
}

/// Centered muted line used for "Loading messages…" / "No messages yet.".
class MutedNote extends StatelessWidget {
  const MutedNote(this.text, {super.key, this.padding = const EdgeInsets.all(32)});
  final String text;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: Text(text, textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: context.colors.mutedForeground)),
      );
}
