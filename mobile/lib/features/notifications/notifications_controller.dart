import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/providers.dart';
import '../../core/socket/socket_service.dart';
import '../../core/time.dart';
import '../auth/auth_controller.dart';
import '../auth/models/session.dart';

// State behind components/NotificationBell.tsx. It lives in a provider rather
// than the bell widget so the open sheet and the header badge read one source
// and both update live.

const _pollEvery = Duration(seconds: 60); // fallback refetch; the socket normally gets there first
const _tickEvery = Duration(seconds: 20); // how often "is this due yet?" is re-evaluated
const _reviewWindow = Duration(days: 7); // how long a template review stays in the bell
// Dismissals are kept per signed-in user of a tenant, never device-wide: a
// call-back's id carries the customer's own number, and two clients can have
// the same person due at the same time. One of them clearing a reminder must
// not silence the other's, and must not leave their contacts on a shared phone.
const _dismissPrefix = 'flintbox:dismissedNotifications';
String _dismissKey(Session s) => '$_dismissPrefix:${s.tenantId}:${s.userId}';

/// Forgets every stored dismissal on this device — called on sign-out, so a
/// customer's number does not outlive the session that knew them.
Future<void> clearStoredDismissals() async {
  try {
    final p = await SharedPreferences.getInstance();
    for (final key in p.getKeys().where((k) => k.startsWith(_dismissPrefix)).toList()) {
      await p.remove(key);
    }
  } catch (_) {}
}

class CallBack {
  const CallBack({required this.channel, required this.contactId, required this.contactName, required this.followUpAt, required this.text});
  final String channel, contactId, contactName, followUpAt, text;

  factory CallBack.fromJson(Map j) => CallBack(
        channel: '${j['channel'] ?? ''}',
        contactId: '${j['contactId'] ?? ''}',
        contactName: '${j['contactName'] ?? ''}',
        followUpAt: '${j['followUpAt'] ?? ''}',
        text: '${j['text'] ?? ''}',
      );
}

/// A decision the FlintBox team made on one of this client's templates.
class TemplateReview {
  const TemplateReview({required this.id, required this.name, required this.status, required this.reviewNote, required this.reviewedAt});
  final String id, name, status, reviewNote, reviewedAt;

  factory TemplateReview.fromJson(Map j) => TemplateReview(
        id: '${j['_id'] ?? ''}',
        name: '${j['name'] ?? ''}',
        status: '${j['status'] ?? ''}',
        reviewNote: '${j['review_note'] ?? ''}',
        reviewedAt: j['reviewed_at'] == null ? '' : '${j['reviewed_at']}',
      );
}

class SiteVisit {
  const SiteVisit({required this.id, required this.name, required this.phone, this.project, required this.visitDate, this.visitTime, this.status});
  final String id, name, phone, visitDate;
  final String? project, visitTime, status;

  static String? _opt(dynamic v) => (v == null || '$v'.isEmpty) ? null : '$v';

  factory SiteVisit.fromJson(Map j) => SiteVisit(
        id: '${j['_id'] ?? ''}',
        name: '${j['name'] ?? ''}',
        phone: '${j['phone'] ?? ''}',
        project: _opt(j['project']),
        visitDate: '${j['visit_date'] ?? ''}',
        visitTime: _opt(j['visit_time']),
        status: _opt(j['status']),
      );
}

/// lib/templates.ts STATUS_LABEL.
const templateStatusLabel = {
  'SUBMITTED': 'Waiting for review',
  'IN_PROGRESS': 'In progress',
  'APPROVED': 'Approved',
  'REJECTED': 'Needs changes',
};

enum NotificationKind { callback, visit, template }

class NotificationItem {
  const NotificationItem({required this.kind, required this.id, required this.at, required this.since, required this.expiresAt, required this.data});
  final NotificationKind kind;
  final String id;
  final DateTime at;
  final int since; // ms epoch the item started showing
  final int expiresAt; // ms epoch it would have gone anyway
  final Object data; // CallBack | SiteVisit | TemplateReview
}

class NotificationsState {
  const NotificationsState({
    this.callBacks = const [],
    this.visits = const [],
    this.reviews = const [],
    this.dismissed = const {},
    required this.now,
  });
  final List<CallBack> callBacks;
  final List<SiteVisit> visits;
  final List<TemplateReview> reviews;
  final Map<String, int> dismissed;
  final DateTime now;

  NotificationsState copyWith({
    List<CallBack>? callBacks,
    List<SiteVisit>? visits,
    List<TemplateReview>? reviews,
    Map<String, int>? dismissed,
    DateTime? now,
  }) =>
      NotificationsState(
        callBacks: callBacks ?? this.callBacks,
        visits: visits ?? this.visits,
        reviews: reviews ?? this.reviews,
        dismissed: dismissed ?? this.dismissed,
        now: now ?? this.now,
      );

  /// Everything known, due or not, with the moment each one starts showing.
  /// The server sends wide windows; the exact timing is worked out here, in the
  /// device's own timezone.
  List<NotificationItem> get _all {
    int endOfDay(DateTime d) => DateTime(d.year, d.month, d.day, 23, 59, 59, 999).millisecondsSinceEpoch;
    final due = <NotificationItem>[
      for (final cb in callBacks)
        if (DateTime.tryParse(cb.followUpAt) != null)
          () {
            final at = DateTime.parse(cb.followUpAt).toLocal();
            return NotificationItem(
              kind: NotificationKind.callback,
              id: 'cb:${cb.channel}:${cb.contactId}:${cb.followUpAt}',
              at: at,
              // A call back starts showing 2 hours before the call.
              since: at.subtract(reminderLead).millisecondsSinceEpoch,
              expiresAt: endOfDay(at),
              data: cb,
            );
          }(),
      // A visit already marked completed has been dealt with — stop nagging.
      for (final v in visits)
        // "YYYY-MM-DD", read as that local day.
        if (v.status != 'Completed' && DateTime.tryParse(v.visitDate) != null)
          () {
            final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(v.visitDate)!;
            final p = [int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!)];
            final at = DateTime(p[0], p[1], p[2]);
            return NotificationItem(
              kind: NotificationKind.visit,
              id: 'sv:${v.id}',
              at: at,
              // A site visit starts showing at 9am on the day.
              since: DateTime(p[0], p[1], p[2], visitReminderHour).millisecondsSinceEpoch,
              expiresAt: endOfDay(at),
              data: v,
            );
          }(),
      // A review is an event, not something that falls due — it shows from the
      // moment the decision was made and ages out after a week.
      for (final t in reviews)
        if (t.reviewedAt.isNotEmpty && DateTime.tryParse(t.reviewedAt) != null)
          () {
            final at = DateTime.parse(t.reviewedAt).toLocal();
            return NotificationItem(
              kind: NotificationKind.template,
              // The time is part of the id, so a later decision on the same
              // template is a new notification rather than one already dismissed.
              id: 'tpl:${t.id}:${t.reviewedAt}',
              at: at,
              since: at.millisecondsSinceEpoch,
              expiresAt: at.add(_reviewWindow).millisecondsSinceEpoch,
              data: t,
            );
          }(),
    ];
    return due.where((i) => !dismissed.containsKey(i.id)).toList();
  }

  /// What the bell shows: inside its window right now, newest first.
  List<NotificationItem> get items {
    final ms = now.millisecondsSinceEpoch;
    return _all.where((i) => ms >= i.since && ms <= i.expiresAt).toList()
      ..sort((a, b) {
        final s = b.since.compareTo(a.since);
        return s != 0 ? s : b.at.compareTo(a.at);
      });
  }

  /// What the phone is told about in advance, so a reminder reaches the screen
  /// with the app closed: everything that has not expired yet, including one
  /// that is already in the bell but whose call time is still ahead.
  List<NotificationItem> get upcoming {
    final ms = now.millisecondsSinceEpoch;
    return _all.where((i) => i.expiresAt > ms).toList();
  }
}

class NotificationsController extends Notifier<NotificationsState> {
  // Bumped on every rebuild (sign-in/out), so a request started for the
  // previous session cannot write into this one.
  int _gen = 0;

  @override
  NotificationsState build() {
    final gen = ++_gen;
    final session = ref.watch(authProvider.select((a) => a.session));
    final initial = NotificationsState(now: DateTime.now());
    if (session == null) return initial;

    final SocketService? socket = ref.watch(socketProvider);
    final offs = <void Function()>[];
    if (socket != null) {
      // Live push: a new booking or a note with a call-back time arrives without
      // waiting for the poll below; template_reviewed is the FlintBox team
      // moving one of this client's templates through review.
      for (final e in const ['schedule_booked', 'contact_status_updated', 'template_reviewed']) {
        offs.add(socket.on(e, (_) => fetchAll()));
      }
    }

    // Safety net for a dropped socket, and the clock that moves an item into
    // its window (2 hours before a call, 9am for a visit) with no new data.
    final poll = Timer.periodic(_pollEvery, (_) => fetchAll());
    final tick = Timer.periodic(_tickEvery, (_) => state = state.copyWith(now: DateTime.now()));

    // Coming back to the app should show the current state immediately.
    final life = AppLifecycleListener(onResume: () {
      state = state.copyWith(now: DateTime.now());
      fetchAll();
    });

    ref.onDispose(() {
      _gen++;
      for (final off in offs) {
        off();
      }
      poll.cancel();
      tick.cancel();
      life.dispose();
    });

    Future.microtask(() async {
      await _loadDismissed(gen, session);
      await fetchAll();
    });
    return initial;
  }

  Future<void> fetchAll() async {
    final gen = _gen;
    final dio = ref.read(apiProvider).dio;
    Future<List?> get(String path) async {
      try {
        final r = await dio.get(path);
        return r.data is List ? r.data as List : null;
      } catch (_) {
        return null;
      }
    }

    final res = await Future.wait([
      get('/contact-status/reminders'),
      get('/api/schedule/reminders'),
      get('/templates/reviews'),
    ]);
    if (gen != _gen) return;
    // One source failing must not blank the others.
    state = state.copyWith(
      callBacks: res[0]?.whereType<Map>().map(CallBack.fromJson).toList(),
      visits: res[1]?.whereType<Map>().map(SiteVisit.fromJson).toList(),
      reviews: res[2]?.whereType<Map>().map(TemplateReview.fromJson).toList(),
      now: DateTime.now(),
    );
  }

  // Dismissals are stored with the moment each one would have expired anyway,
  // so the list prunes itself instead of growing forever.
  Future<void> _loadDismissed(int gen, Session session) async {
    try {
      final p = await SharedPreferences.getInstance();
      // An older build kept one list for the whole device, contact numbers and
      // all; it is dropped rather than carried over.
      await p.remove(_dismissPrefix);
      final raw = jsonDecode(p.getString(_dismissKey(session)) ?? '{}');
      final now = DateTime.now().millisecondsSinceEpoch;
      final live = <String, int>{};
      if (raw is Map) {
        raw.forEach((id, until) {
          if (until is num && until > now) live['$id'] = until.toInt();
        });
      }
      if (gen == _gen) state = state.copyWith(dismissed: live);
    } catch (_) {}
  }

  Future<void> dismiss(NotificationItem item) async {
    final session = ref.read(authProvider).session;
    if (session == null) return;
    final next = {...state.dismissed, item.id: item.expiresAt};
    state = state.copyWith(dismissed: next);
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_dismissKey(session), jsonEncode(next));
    } catch (_) {}
  }
}

final notificationsProvider = NotifierProvider<NotificationsController, NotificationsState>(NotificationsController.new);
