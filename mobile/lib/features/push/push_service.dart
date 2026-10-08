import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/notifications/local_notifications.dart';
import '../../core/providers.dart';
import '../../core/router/app_router.dart';
import '../auth/auth_controller.dart';
import '../inbox/data/inbox_models.dart';
import '../whatsapp/whatsapp_routes.dart';

// Push notifications (Firebase Cloud Messaging).
//
// The backend (services/push.js) sends one for a customer message and for a
// call-back that is about to fall due. With the app in the background or
// closed the OS shows it by itself; this class covers the rest:
//  - registers the phone with POST /devices while someone is signed in, and
//    unregisters it on sign-out, so a shared phone stops getting their pushes;
//  - shows the notification when the app is open — Android doesn't do that
//    for FCM on its own — unless that very conversation is already on screen;
//  - opens the conversation when a notification is tapped, including one that
//    launched the app.
//
// Needs android/app/google-services.json (and GoogleService-Info.plist on iOS)
// from the Firebase console. Without them Firebase fails to start, push stays
// off and the rest of the app is unaffected.

/// The screen a push opens: the conversation it is about.
String? routeForPush(Map<String, dynamic> data) {
  final channel = '${data['channel'] ?? ''}';
  // Assignments and follow-ups store some handles as "facebook-123".
  final id = '${data['contactId'] ?? ''}'.replaceFirst(RegExp('^$channel-'), '');
  final name = '${data['name'] ?? ''}';
  if (id.isEmpty) return null;
  return switch (channel) {
    'whatsapp' => whatsappChatPath(id, name: name),
    'facebook' => '/inbox/facebook/chat/${Uri.encodeComponent(id)}',
    'instagram' => '/inbox/instagram/chat/${Uri.encodeComponent(id)}',
    'email' => emailChatPath(id),
    _ => '/inbox',
  };
}

class PushService {
  PushService(this._ref) {
    _ready = _start();
  }

  final Ref _ref;
  // One plugin for the whole app: the reminders scheduled by the phone itself
  // go through the same place, and it can only be initialised once.
  final _local = LocalNotifications.instance;
  final _subs = <StreamSubscription>[];
  late final Future<bool> _ready;

  String? _token; // what the backend has for this phone
  ({String route, String name})? _pending; // tapped before the app could navigate

  Future<bool> _start() async {
    try {
      await Firebase.initializeApp();
    } catch (e) {
      debugPrint('Push off — Firebase is not configured: $e');
      return false;
    }

    await _local.init();
    _local.onTap = _openData;

    final fcm = FirebaseMessaging.instance;
    _subs
      ..add(FirebaseMessaging.onMessage.listen(_showForeground))
      ..add(FirebaseMessaging.onMessageOpenedApp.listen((m) => _openData(m.data)))
      ..add(fcm.onTokenRefresh.listen((t) {
        if (_ref.read(authProvider).session != null) _register(t);
      }));

    // The app was launched by tapping a notification.
    final initial = await fcm.getInitialMessage();
    if (initial != null) _openData(initial.data);
    final launched = await _local.launchPayload();
    if (launched != null) _openData(launched);
    return true;
  }

  /// Signed in (or restored at startup): ask permission once and hand the
  /// backend this phone's token.
  Future<void> signedIn() async {
    if (!await _ready) return;
    try {
      final fcm = FirebaseMessaging.instance;
      final perm = await fcm.requestPermission();
      if (perm.authorizationStatus == AuthorizationStatus.denied) return;
      final token = await fcm.getToken();
      // Printed so this phone can be addressed from the Firebase console while
      // the sending half is being built; harmless, and easy to drop later.
      debugPrint("FCM token: $token");
      if (token != null) await _register(token);
    } catch (e) {
      debugPrint('Push registration failed: $e');
    }
    _flushPending();
  }

  Future<void> _register(String token) async {
    await _ref.read(apiProvider).dio.post('/devices', data: {
      'token': token,
      'platform': Platform.isIOS ? 'ios' : 'android',
    });
    _token = token;
  }

  /// Signed out: the backend forgets this phone and FCM retires its token, so
  /// the next account to sign in here gets a fresh one. DELETE /devices needs
  /// no login, which matters when sign-out came from an expired token.
  Future<void> signedOut() async {
    if (!await _ready) return;
    final token = _token ?? await FirebaseMessaging.instance.getToken().catchError((_) => null);
    _token = null;
    try {
      if (token != null) await _ref.read(apiProvider).dio.delete('/devices', data: {'token': token});
    } catch (_) {}
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
    await _local.cancelAll();
  }

  void _showForeground(RemoteMessage m) {
    final n = m.notification;
    if (n == null) return;
    final route = routeForPush(m.data);
    // Already reading this conversation — the message is on screen.
    if (route != null && _currentPath() == Uri.parse(route).path) return;

    final tag = '${m.data['type']}:${m.data['channel']}:${m.data['contactId']}';
    _local.show(
      id: tag.hashCode & 0x7fffffff, // one line per conversation, as the backend's tag does
      title: n.title ?? 'New message',
      body: n.body ?? '',
      channel: messagesChannel,
      data: m.data,
    );
  }

  String? _currentPath() {
    try {
      return _ref.read(routerProvider).state.uri.path;
    } catch (_) {
      return null;
    }
  }

  void _openData(Map<String, dynamic> data) {
    // A reminder scheduled by the phone names its own screen; a push describes
    // a conversation instead.
    final route = data['route'] is String && '${data['route']}'.isNotEmpty
        ? '${data['route']}'
        : routeForPush(data);
    if (route == null) return;
    _pending = (route: route, name: '${data['name'] ?? ''}');
    _flushPending();
  }

  // Navigates once there is somewhere to navigate from: the saved session has
  // been read and someone is signed in. Until then the tap waits in _pending.
  void _flushPending() {
    final p = _pending;
    final auth = _ref.read(authProvider);
    if (p == null || auth.restoring || auth.session == null) return;
    _pending = null;
    // After this frame, so the router has already moved off /signin.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final router = _ref.read(routerProvider);
      if (router.state.uri.path == Uri.parse(p.route).path) return;
      // Facebook/Instagram threads take the contact name as `extra`.
      router.push(p.route, extra: p.name.isEmpty ? null : p.name);
    });
  }

  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
  }
}

final pushProvider = Provider<PushService>((ref) {
  final push = PushService(ref);
  ref.onDispose(push.dispose);

  // Keyed on the login token: a profile edit replaces the Session object but
  // is not a new sign-in.
  ref.listen<String?>(authProvider.select((a) => a.session?.token), (prev, next) {
    if (next != null && next != prev) {
      push.signedIn();
    } else if (next == null && prev != null) {
      push.signedOut();
    }
  }, fireImmediately: true);

  // A tap that arrived while the saved session was still being read.
  ref.listen<bool>(authProvider.select((a) => a.restoring), (_, restoring) {
    if (!restoring) push._flushPending();
  });
  return push;
});
