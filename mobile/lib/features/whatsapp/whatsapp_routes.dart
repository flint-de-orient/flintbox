import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import 'screens/whatsapp_chat_screen.dart';
import 'screens/whatsapp_inbox_screen.dart';

export 'screens/whatsapp_inbox_screen.dart' show whatsappChatPath;

// Routes owned by the whatsapp feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (detail/chat screens).
//
// Other screens open a chat the way the web does — `/inbox/whatsapp?number=…`
// (optionally `&name=…`) — or push whatsappChatPath(number) directly.
final whatsappShellRoutes = <GoRoute>[
  GoRoute(
    path: '/inbox/whatsapp',
    pageBuilder: (_, st) => NoTransitionPage(
      child: WhatsAppInboxScreen(
        wantNumber: st.uri.queryParameters['number'],
        wantName: st.uri.queryParameters['name'] ?? '',
      ),
    ),
  ),
];

final whatsappFullRoutes = <GoRoute>[
  GoRoute(
    path: '/inbox/whatsapp/chat/:number',
    builder: (_, st) => WhatsAppChatScreen(
      // A new key per number, so going from one chat straight to another
      // re-joins the right room and reloads the thread.
      key: ValueKey('wa-chat-${st.pathParameters['number']}'),
      number: st.pathParameters['number'] ?? '',
      name: st.uri.queryParameters['name'] ?? '',
    ),
  ),
];
