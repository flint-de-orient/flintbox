import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/tenant.dart';
import '../../core/time.dart';
import '../../shared/ui/ui.dart';
import '../auth/auth_controller.dart';
import 'notifications_controller.dart';

// components/NotificationBell.tsx — the header bell. Three kinds, all
// self-expiring: call backs (from 2 hours before the time set on a note), site
// visits / appointments (from 9am on the day) and template review decisions
// (for a week). The popover becomes a bottom sheet.

// Each inbox opens a conversation from its own query param. Instagram has no
// inbox route there, so those land on Contacts.
const _inboxTarget = {
  'whatsapp': (path: '/inbox/whatsapp', param: 'number'),
  'facebook': (path: '/inbox/facebook', param: 'senderId'),
  'email': (path: '/inbox/email', param: 'email'),
};

class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final count = ref.watch(notificationsProvider.select((s) => s.items.length));

    return IconButton(
      tooltip: count > 0 ? 'Notifications — $count due' : 'Notifications',
      onPressed: () => _open(context),
      icon: Stack(
        clipBehavior: Clip.none,
        children: [
          Icon(LucideIcons.bell, size: 24, color: c.foreground),
          // Same look as the notes badge on the chat header: emerald, bordered.
          if (count > 0)
            Positioned(
              right: -3,
              top: -3,
              child: Container(
                constraints: const BoxConstraints(minWidth: 16),
                height: 16,
                padding: const EdgeInsets.symmetric(horizontal: 3),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: Brand.secondary,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: c.background),
                ),
                child: Text(
                  '$count',
                  style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600, height: 1, color: Colors.white),
                ),
              ),
            ),
        ],
      ),
    );
  }

  void _open(BuildContext context) {
    // Opening is a "coming back" moment too: re-check what is due right away.
    final container = ProviderScope.containerOf(context, listen: false);
    container.read(notificationsProvider.notifier).fetchAll();

    final router = GoRouter.of(context);
    showAppSheet<void>(
      context,
      title: 'Notifications',
      builder: (sheetCtx) => _NotificationList(
        onNavigate: (path) {
          Navigator.of(sheetCtx).pop();
          router.go(path);
        },
      ),
    );
  }
}

class _NotificationList extends ConsumerWidget {
  const _NotificationList({required this.onNavigate});
  final ValueChanged<String> onNavigate;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final state = ref.watch(notificationsProvider);
    final items = state.items;
    final session = ref.watch(authProvider).session;
    // A booking is a site visit for the property tenants and an appointment for
    // the clinic. Same record, same reminder window — only the wording differs.
    final medical = session != null && TenantFlags.of(session).medical;
    final ctrl = ref.read(notificationsProvider.notifier);

    if (items.isEmpty) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 24, 16, 40),
        child: Text('Nothing due today.',
            textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
      );
    }

    return Container(
      decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
      child: ListView.separated(
        shrinkWrap: true,
        padding: const EdgeInsets.only(bottom: 16),
        itemCount: items.length,
        separatorBuilder: (_, __) => Divider(height: 1, thickness: 1, color: c.border.withValues(alpha: 0.5)),
        itemBuilder: (_, i) {
          final item = items[i];
          return _Row(
            item: item,
            now: state.now,
            medical: medical,
            onDismiss: () => ctrl.dismiss(item),
            onTap: () => onNavigate(_targetOf(item)),
          );
        },
      ),
    );
  }

  String _targetOf(NotificationItem item) {
    switch (item.kind) {
      case NotificationKind.callback:
        final cb = item.data as CallBack;
        final t = _inboxTarget[cb.channel];
        return t == null ? '/contacts' : '${t.path}?${t.param}=${Uri.encodeComponent(cb.contactId)}';
      case NotificationKind.template:
        return '/templates';
      case NotificationKind.visit:
        return '/schedule-leads';
    }
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.item, required this.now, required this.medical, required this.onDismiss, required this.onTap});
  final NotificationItem item;
  final DateTime now;
  final bool medical;
  final VoidCallback onDismiss, onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;

    // Icon tints: emerald-50/600, red-50/600, sky-50/600 (and their dark pairs).
    ({Color bg, Color fg}) tint(String hue) => switch (hue) {
          'emerald' => dark
              ? (bg: const Color(0x66022C22), fg: const Color(0xFF34D399))
              : (bg: const Color(0xFFECFDF5), fg: const Color(0xFF059669)),
          'red' => dark
              ? (bg: const Color(0x66450A0A), fg: const Color(0xFFF87171))
              : (bg: const Color(0xFFFEF2F2), fg: const Color(0xFFDC2626)),
          _ => dark
              ? (bg: const Color(0x66082F49), fg: const Color(0xFF38BDF8))
              : (bg: const Color(0xFFF0F9FF), fg: const Color(0xFF0284C7)),
        };

    final small = TextStyle(fontSize: 11, color: c.mutedForeground);
    final medium = TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.foreground);
    final body = TextStyle(fontSize: 14, color: c.foreground);
    final bold = body.copyWith(fontWeight: FontWeight.w600);

    late final IconData icon;
    late final ({Color bg, Color fg}) colors;
    late final List<Widget> lines;

    switch (item.kind) {
      case NotificationKind.callback:
        final cb = item.data as CallBack;
        icon = LucideIcons.phone;
        colors = tint('emerald');
        lines = [
          Text.rich(TextSpan(style: body, children: [
            const TextSpan(text: 'Call at '),
            TextSpan(text: formatClock(cb.followUpAt), style: bold),
            if (!item.at.isAfter(now))
              TextSpan(
                text: '  DUE',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  color: dark ? const Color(0xFFFBBF24) : const Color(0xFFD97706),
                ),
              ),
          ])),
          _line(cb.contactName.isNotEmpty ? cb.contactName : cb.contactId, medium),
          if (cb.contactName.isNotEmpty) _line(cb.contactId, small),
          if (cb.text.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: _line(cb.text, small)),
        ];
      case NotificationKind.template:
        final t = item.data as TemplateReview;
        icon = LucideIcons.layoutTemplate;
        colors = tint(t.status == 'APPROVED' ? 'emerald' : t.status == 'REJECTED' ? 'red' : 'sky');
        lines = [
          Text.rich(TextSpan(style: body, children: [
            const TextSpan(text: 'Template '),
            TextSpan(text: (templateStatusLabel[t.status] ?? t.status).toLowerCase(), style: bold),
          ])),
          _line(t.name, medium.copyWith(fontFamily: 'monospace')),
          if (t.reviewNote.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: _line(t.reviewNote, small)),
        ];
      case NotificationKind.visit:
        final v = item.data as SiteVisit;
        icon = medical ? LucideIcons.stethoscope : LucideIcons.calendarCheck;
        colors = tint('sky');
        lines = [
          Text.rich(TextSpan(style: body, children: [
            TextSpan(text: medical ? 'Appointment today' : 'Site visit today'),
            if (v.visitTime != null) ...[
              const TextSpan(text: ' at '),
              TextSpan(text: v.visitTime, style: bold),
            ],
          ])),
          _line(v.name, medium),
          _line('${v.phone}${v.project != null ? ' · ${v.project}' : ''}', small),
        ];
    }

    return Stack(
      children: [
        InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 48, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  margin: const EdgeInsets.only(top: 2),
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(color: colors.bg, shape: BoxShape.circle),
                  child: Icon(icon, size: 15, color: colors.fg),
                ),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: lines)),
              ],
            ),
          ),
        ),
        // Beside the row rather than inside it; always visible on touch.
        Positioned(
          right: 6,
          top: 6,
          child: IconButton(
            tooltip: 'Remove',
            visualDensity: VisualDensity.compact,
            iconSize: 14,
            onPressed: onDismiss,
            icon: Icon(LucideIcons.x, color: c.mutedForeground.withValues(alpha: 0.8)),
          ),
        ),
      ],
    );
  }

  Widget _line(String text, TextStyle style) =>
      Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: style);
}
