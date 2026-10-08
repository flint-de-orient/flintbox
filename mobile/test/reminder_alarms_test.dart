import 'package:flintbox/features/notifications/notifications_controller.dart';
import 'package:flintbox/features/notifications/reminder_alarms.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

// Which reminders get handed to Android, and when they should fire. The rule
// has to match the bell exactly: a call back two hours before the time set, a
// visit at 9am on the day — otherwise the phone and the app disagree.

DateTime at(int hour, [int minute = 0]) => DateTime(2026, 10, 7, hour, minute);

NotificationsState stateWith({List<CallBack> callBacks = const [], List<SiteVisit> visits = const [], DateTime? now}) =>
    NotificationsState(callBacks: callBacks, visits: visits, now: now ?? at(9));

CallBack callBack({required DateTime followUpAt, String name = 'Raj', String number = '917449366526', String text = ''}) =>
    CallBack(
      channel: 'whatsapp',
      contactId: number,
      contactName: name,
      followUpAt: followUpAt.toUtc().toIso8601String(),
      text: text,
    );

SiteVisit visit({String name = 'Mohan', String time = '10:30'}) => SiteVisit(
      id: '66f0a1b2c3d4e5f600112233',
      name: name,
      phone: '917978214563',
      project: 'Green Vista',
      visitDate: '2026-10-07',
      visitTime: time,
      status: 'Pending',
    );

void main() {
  // main() does this before runApp; the times in a reminder are formatted.
  setUpAll(() => initializeDateFormatting('en_IN'));

  test('a call back is queued two hours before the time set', () {
    // Set for 6:01 pm, so the phone should ring at 4:01 pm.
    final items = stateWith(callBacks: [callBack(followUpAt: at(18, 1))], now: at(9)).upcoming;
    final alarms = alarmsFor(items, medical: false, now: at(9));

    // Two: the heads-up two hours before, and the call itself.
    expect(alarms, hasLength(2));
    final lead = alarms.values.firstWhere((a) => a.at == at(16, 1));
    expect(lead.title, contains('06:01'));
    expect(lead.body, contains('Raj'));
    expect(lead.body, contains('917449366526'));
    final due = alarms.values.firstWhere((a) => a.at == at(18, 1));
    expect(due.title, 'Call Raj now');
  });

  test('the note written on the reminder travels with it', () {
    final items = stateWith(
      callBacks: [callBack(followUpAt: at(18), text: 'Phone switched off, try tomorrow')],
      now: at(9),
    ).upcoming;
    expect(alarmsFor(items, medical: false, now: at(9)).values.map((a) => a.body),
        everyElement(contains('Phone switched off, try tomorrow')));
  });

  test('tapping it opens that conversation', () {
    final items = stateWith(callBacks: [callBack(followUpAt: at(18, 1))], now: at(9)).upcoming;
    for (final alarm in alarmsFor(items, medical: false, now: at(9)).values) {
      expect(alarm.data['channel'], 'whatsapp');
      expect(alarm.data['contactId'], '917449366526');
    }
  });

  test('a short-notice reminder still rings at the call time', () {
    // 4:30 pm now, call set for 5 pm: the two-hour mark passed at 3 pm, so only
    // the call time itself is left to ring.
    final items = stateWith(callBacks: [callBack(followUpAt: at(17))], now: at(16, 30)).upcoming;
    final alarms = alarmsFor(items, medical: false, now: at(16, 30));

    expect(alarms, hasLength(1));
    expect(alarms.values.single.at, at(17));
    expect(alarms.values.single.title, 'Call Raj now');
  });

  test('one whose call time has also passed rings no more', () {
    // 6 pm now, the call was at 5 pm: both moments are behind us.
    final items = stateWith(callBacks: [callBack(followUpAt: at(17))], now: at(18)).upcoming;
    expect(alarmsFor(items, medical: false, now: at(18)), isEmpty);
  });

  test('a visit is queued for 9am on the day, and opens the bookings screen', () {
    final items = stateWith(visits: [visit()], now: at(7)).upcoming;
    final alarm = alarmsFor(items, medical: false, now: at(7)).values.single;

    expect(alarm.at, at(9));
    expect(alarm.title, 'Site visit today at 10:30');
    expect(alarm.body, contains('Mohan'));
    expect(alarm.data['route'], '/schedule-leads');
  });

  test('a clinic calls it an appointment', () {
    final items = stateWith(visits: [visit()], now: at(7)).upcoming;
    expect(alarmsFor(items, medical: true, now: at(7)).values.single.title, 'Appointment today at 10:30');
  });

  test('a completed visit is never queued', () {
    final done = SiteVisit(
      id: 'x',
      name: 'Mohan',
      phone: '91',
      visitDate: '2026-10-07',
      visitTime: '10:30',
      status: 'Completed',
    );
    final items = stateWith(visits: [done], now: at(7)).upcoming;
    expect(alarmsFor(items, medical: false, now: at(7)), isEmpty);
  });

  test('a dismissed reminder is not queued', () {
    final cb = callBack(followUpAt: at(18, 1));
    final state = stateWith(callBacks: [cb], now: at(9));
    final item = state.upcoming.single;
    final afterDismiss = state.copyWith(dismissed: {item.id: item.expiresAt});

    expect(alarmsFor(afterDismiss.upcoming, medical: false, now: at(9)), isEmpty);
  });

  test('the same reminder keeps the same id, so it replaces instead of doubling', () {
    final cb = callBack(followUpAt: at(18, 1));
    final first = alarmsFor(stateWith(callBacks: [cb], now: at(9)).upcoming, medical: false, now: at(9));
    final again = alarmsFor(stateWith(callBacks: [cb], now: at(9)).upcoming, medical: false, now: at(9));
    expect(first.keys, equals(again.keys));
  });

  test('two reminders for the same person at different times are both queued', () {
    final items = stateWith(
      callBacks: [callBack(followUpAt: at(18, 1)), callBack(followUpAt: at(20))],
      now: at(9),
    ).upcoming;
    final alarms = alarmsFor(items, medical: false, now: at(9));
    // Two each: the heads-up and the call itself.
    expect(alarms, hasLength(4));
    expect(alarms.values.map((a) => a.at).toSet(), {at(16, 1), at(18, 1), at(18), at(20)});
  });

  test('a template decision is shown in the bell only — there is nothing to schedule', () {
    final state = NotificationsState(
      reviews: [
        TemplateReview(
          id: 't1',
          name: 'site_visit_reminder',
          status: 'APPROVED',
          reviewNote: '',
          reviewedAt: at(8).toUtc().toIso8601String(),
        ),
      ],
      now: at(9),
    );
    expect(state.items, hasLength(1));
    expect(alarmsFor(state.items, medical: false, now: at(9)), isEmpty);
  });
}
