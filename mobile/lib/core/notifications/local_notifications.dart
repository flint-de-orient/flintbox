import 'dart:convert';
import 'dart:ui' show Color;

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

// The one place that talks to Android's notification system.
//
// Two jobs, two channels:
//  • Messages — what a server push shows when a customer writes (needs the
//    sending half; nothing arrives until that exists).
//  • Reminders — call backs, site visits and appointments. The time is known in
//    advance, so the phone is told about them up front and fires them itself.
//    That is what makes a reminder appear with the app closed and no server.
//
// The plugin can only be initialised once, with one tap handler, so everything
// goes through this single instance.

/// Must match ANDROID_CHANNEL_ID wherever the server push is built.
const messagesChannel = AndroidNotificationChannel(
  'flintbox_messages',
  'Messages',
  description: 'New messages from your customers',
  importance: Importance.high,
);

/// High importance so a reminder makes a sound and lights the screen.
const remindersChannel = AndroidNotificationChannel(
  'flintbox_reminders',
  'Reminders',
  description: 'Call backs, site visits and appointments you scheduled',
  importance: Importance.high,
);

class LocalNotifications {
  LocalNotifications._();
  static final instance = LocalNotifications._();

  final plugin = FlutterLocalNotificationsPlugin();
  bool _ready = false;
  bool _zonesReady = false;

  /// Called when a notification is tapped, with whatever data it carried.
  void Function(Map<String, dynamic> data)? onTap;

  /// Safe to call more than once; only the first call does the work.
  Future<bool> init() async {
    if (_ready) return true;
    try {
      await plugin.initialize(
        const InitializationSettings(
          android: AndroidInitializationSettings('@drawable/ic_notification'),
          // Permission is asked for separately, after sign-in.
          iOS: DarwinInitializationSettings(
            requestAlertPermission: false,
            requestBadgePermission: false,
            requestSoundPermission: false,
          ),
        ),
        onDidReceiveNotificationResponse: (r) => handlePayload(r.payload),
      );
      final android = plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      await android?.createNotificationChannel(messagesChannel);
      await android?.createNotificationChannel(remindersChannel);
      _ready = true;
      return true;
    } catch (e) {
      debugPrint('Notifications unavailable: $e');
      return false;
    }
  }

  /// Android 13+ asks before anything can be shown. Older versions grant it at
  /// install, and iOS is handled by the push service.
  Future<void> askPermission() async {
    try {
      await plugin
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.requestNotificationsPermission();
    } catch (_) {}
  }

  void handlePayload(String? payload) {
    if (payload == null || payload.isEmpty) return;
    try {
      final data = jsonDecode(payload);
      if (data is Map) onTap?.call(Map<String, dynamic>.from(data));
    } catch (_) {}
  }

  /// The notification a tap launched the app with, if any.
  Future<Map<String, dynamic>?> launchPayload() async {
    try {
      final details = await plugin.getNotificationAppLaunchDetails();
      if (!(details?.didNotificationLaunchApp ?? false)) return null;
      final raw = details?.notificationResponse?.payload;
      if (raw == null || raw.isEmpty) return null;
      final data = jsonDecode(raw);
      return data is Map ? Map<String, dynamic>.from(data) : null;
    } catch (_) {
      return null;
    }
  }

  /// Show one now.
  Future<void> show({
    required int id,
    required String title,
    required String body,
    required AndroidNotificationChannel channel,
    Map<String, dynamic>? data,
  }) async {
    if (!await init()) return;
    await plugin.show(id, title, body, _details(channel), payload: data == null ? null : jsonEncode(data));
  }

  /// Hand one to Android to fire at [when]. Nothing is scheduled for a moment
  /// that has already passed.
  Future<void> scheduleAt({
    required int id,
    required DateTime when,
    required String title,
    required String body,
    Map<String, dynamic>? data,
  }) async {
    if (!await init()) return;
    await _loadZones();
    final at = tz.TZDateTime.from(when, tz.local);
    if (!at.isAfter(tz.TZDateTime.now(tz.local))) return;
    try {
      await plugin.zonedSchedule(
        id,
        title,
        body,
        at,
        _details(remindersChannel),
        payload: data == null ? null : jsonEncode(data),
        // Exact when the phone allows it, so a call back lands on the minute;
        // otherwise Android picks a nearby moment rather than refusing.
        androidScheduleMode: await _canBeExact()
            ? AndroidScheduleMode.exactAllowWhileIdle
            : AndroidScheduleMode.inexactAllowWhileIdle,
      );
    } catch (e) {
      debugPrint('Could not schedule reminder $id: $e');
    }
  }

  Future<List<int>> pendingIds() async {
    if (!_ready) return const [];
    try {
      final pending = await plugin.pendingNotificationRequests();
      return pending.map((p) => p.id).toList();
    } catch (_) {
      return const [];
    }
  }

  Future<void> cancel(int id) async {
    if (!_ready) return;
    try {
      await plugin.cancel(id);
    } catch (_) {}
  }

  Future<void> cancelAll() async {
    if (!_ready) return;
    try {
      await plugin.cancelAll();
    } catch (_) {}
  }

  /// FlintBox green. Android tints the small icon with this; without it the
  /// phone picks its own accent, which on MIUI is blue.
  static const _brand = Color(0xFF10B981);

  NotificationDetails _details(AndroidNotificationChannel channel) => NotificationDetails(
        android: AndroidNotificationDetails(
          channel.id,
          channel.name,
          channelDescription: channel.description,
          importance: Importance.high,
          priority: Priority.high,
          // The status-bar icon can only ever be a silhouette — Android keeps
          // the shape and throws the colour away — so the full-colour logo goes
          // in the notification body instead, where colour survives.
          icon: '@drawable/ic_notification',
          color: _brand,
          largeIcon: const DrawableResourceAndroidBitmap('@mipmap/ic_launcher'),
        ),
        iOS: const DarwinNotificationDetails(presentAlert: true, presentSound: true),
      );

  /// Android 12 and newer can refuse exact alarms; asking first avoids an
  /// exception that would lose the reminder altogether.
  Future<bool> _canBeExact() async {
    try {
      return await plugin
              .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
              ?.canScheduleExactNotifications() ??
          false;
    } catch (_) {
      return false;
    }
  }

  /// zonedSchedule needs the device's own zone, or a reminder set for 6pm in
  /// Kolkata would fire at 6pm UTC.
  Future<void> _loadZones() async {
    if (_zonesReady) return;
    try {
      tzdata.initializeTimeZones();
      final info = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(info.identifier));
    } catch (e) {
      debugPrint('Falling back to UTC for scheduling: $e');
    }
    _zonesReady = true;
  }
}
