import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/notifications/local_notifications.dart';
import '../../core/tenant.dart';
import '../../core/time.dart';
import '../auth/auth_controller.dart';
import 'notifications_controller.dart';

// The bell only rings while the app is open. These are the same reminders handed
// to Android ahead of time, so a call back or a visit lights the phone up on its
// own — app closed, screen off, no server involved.
//
// Only things with a known future time can work this way. A customer's new
// message cannot be predicted, so that one still needs a push from the server.

/// What one scheduled alert looks like.
class Alarm {
  const Alarm({required this.id, required this.at, required this.title, required this.body, required this.data});
  final int id;
  final DateTime at;
  final String title, body;
  final Map<String, dynamic> data;
}

/// The alerts [items] deserve, keyed by id.
///
/// A call back gets two: one when it enters the bell's window, two hours ahead,
/// and one at the time itself. Without the second, a reminder set for half an
/// hour from now would never reach the phone — its two-hour mark is already
/// behind us. Anything whose moment has passed is skipped: Android cannot fire
/// into the past, and the bell is already showing it.
Map<int, Alarm> alarmsFor(List<NotificationItem> items, {required bool medical, DateTime? now}) {
  final from = now ?? DateTime.now();
  final out = <int, Alarm>{};

  for (final item in items) {
    final at = DateTime.fromMillisecondsSinceEpoch(item.since);

    // A stable id, so re-scheduling replaces rather than duplicates.
    final id = item.id.hashCode & 0x7fffffff;

    switch (item.kind) {
      case NotificationKind.callback:
        final cb = item.data as CallBack;
        final who = cb.contactName.isNotEmpty ? cb.contactName : cb.contactId;
        final detail = [
          if (cb.contactName.isNotEmpty) cb.contactId,
          if (cb.text.isNotEmpty) cb.text,
        ].join(' · ');
        final data = {'channel': cb.channel, 'contactId': cb.contactId, 'name': cb.contactName};

        if (at.isAfter(from)) {
          out[id] = Alarm(
            id: id,
            at: at,
            title: 'Call at ${formatClock(cb.followUpAt)}',
            body: [who, if (detail.isNotEmpty) detail].join(' · '),
            // The same fields a push carries, so a tap opens that conversation.
            data: data,
          );
        }
        // And again when the call is actually due.
        if (item.at.isAfter(from)) {
          final dueId = '${item.id}:due'.hashCode & 0x7fffffff;
          out[dueId] = Alarm(
            id: dueId,
            at: item.at,
            title: 'Call $who now',
            body: detail.isNotEmpty ? detail : 'Call back due',
            data: data,
          );
        }
      case NotificationKind.visit:
        if (!at.isAfter(from)) continue;
        final v = item.data as SiteVisit;
        final when = v.visitTime == null || v.visitTime!.isEmpty ? 'today' : 'today at ${v.visitTime}';
        out[id] = Alarm(
          id: id,
          at: at,
          title: medical ? 'Appointment $when' : 'Site visit $when',
          body: [v.name, if (v.phone.isNotEmpty) v.phone, if (v.project != null) v.project!].join(' · '),
          data: {'route': '/schedule-leads'},
        );
      // A review decision has already happened by the time it is known, so
      // there is nothing to schedule — it shows in the bell.
      case NotificationKind.template:
        continue;
    }
  }
  return out;
}

/// Keeps what Android has queued in step with what the bell is showing.
class ReminderAlarms {
  ReminderAlarms(this._notifications);
  final LocalNotifications _notifications;

  /// What was queued last time, so a rebuild every 20 seconds does no work.
  Map<int, DateTime> _queued = const {};

  Future<void> sync(List<NotificationItem> items, {required bool medical, DateTime? now}) async {
    final wanted = alarmsFor(items, medical: medical, now: now);
    final signature = {for (final a in wanted.values) a.id: a.at};
    if (_mapsEqual(signature, _queued)) return;

    // Drop anything no longer wanted: dismissed, dealt with, or re-timed.
    for (final id in await _notifications.pendingIds()) {
      if (!wanted.containsKey(id)) await _notifications.cancel(id);
    }
    for (final alarm in wanted.values) {
      await _notifications.scheduleAt(
        id: alarm.id,
        when: alarm.at,
        title: alarm.title,
        body: alarm.body,
        data: alarm.data,
      );
    }
    _queued = signature;
  }

  /// Signing out takes the queue with it — the next person on this phone must
  /// not get someone else's call backs.
  Future<void> clear() async {
    _queued = const {};
    await _notifications.cancelAll();
  }

  static bool _mapsEqual(Map<int, DateTime> a, Map<int, DateTime> b) {
    if (a.length != b.length) return false;
    for (final e in a.entries) {
      if (b[e.key] != e.value) return false;
    }
    return true;
  }
}

/// Watched by the app shell: it follows the bell, and empties on sign-out.
final reminderAlarmsProvider = Provider<ReminderAlarms>((ref) {
  final alarms = ReminderAlarms(LocalNotifications.instance);

  ref.listen<NotificationsState>(notificationsProvider, (_, next) {
    final session = ref.read(authProvider).session;
    if (session == null) return;
    alarms.sync(next.upcoming, medical: TenantFlags.of(session).medical);
  }, fireImmediately: true);

  ref.listen<String?>(authProvider.select((a) => a.session?.token), (prev, next) {
    if (next == null && prev != null) alarms.clear();
  });

  return alarms;
});
