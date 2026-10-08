import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import '../../features/auth/auth_controller.dart';
import '../config/env.dart';

// One Socket.IO connection for the whole app, where the web opens one per page.
// Rooms follow the server's naming: "tenant:<tid>" for list-level updates and
// "<tid>:<handle>" for a single conversation's message stream.
class SocketService {
  SocketService(this.tenantId, String token)
      : socket = io.io(
          Env.socketUrl,
          io.OptionBuilder()
              .setTransports(['websocket'])
              .setAuth({'token': token}) // ignored by today's server; ready for handshake auth
              .enableReconnection()
              .disableAutoConnect()
              .build(),
        ) {
    // Rooms are dropped on a reconnect, so join them again every time.
    socket.onConnect((_) {
      for (final r in _rooms) {
        socket.emit('join', r);
      }
    });
    socket.connect();
    join('tenant:$tenantId');
  }

  final String tenantId;
  final io.Socket socket;
  final _rooms = <String>{};

  void join(String room) {
    if (_rooms.add(room) && socket.connected) socket.emit('join', room);
  }

  void leave(String room) {
    if (room == 'tenant:$tenantId') return; // the tenant room stays for the session
    if (_rooms.remove(room)) socket.emit('leave', room);
  }

  /// Room for one conversation, as the web composes it.
  String conversationRoom(String handle) => '$tenantId:$handle';

  /// Subscribe to an event; call the returned function to unsubscribe.
  void Function() on(String event, void Function(dynamic data) handler) {
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }

  void dispose() {
    socket.dispose();
  }
}

/// Null while signed out. Rebuilt (and the old socket closed) only when the
/// signed-in identity changes — not when a profile edit replaces the session.
final socketProvider = Provider<SocketService?>((ref) {
  final id = ref.watch(authProvider.select((a) => (a.session?.tenantId, a.session?.token)));
  final (tenantId, token) = id;
  if (tenantId == null || token == null) return null;
  final svc = SocketService(tenantId, token);
  ref.onDispose(svc.dispose);
  return svc;
});
