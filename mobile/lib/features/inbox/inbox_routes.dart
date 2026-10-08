import 'package:go_router/go_router.dart';

import '../../shared/widgets/channel_icon.dart';
import 'data/inbox_models.dart';
import 'screens/email_chat_screen.dart';
import 'screens/email_inbox_screen.dart';
import 'screens/facebook_inbox_screen.dart';
import 'screens/social_chat_screen.dart';
import 'screens/unified_inbox_screen.dart';

// Routes owned by the inbox feature. Shell routes render inside the app shell
// (drawer + header); full routes are pushed over it (thread screens).
//
// The list routes accept the web's query parameters (?senderId=, ?email=), so a
// link built the web way opens the matching thread once the list has loaded.
final inboxShellRoutes = <GoRoute>[
  GoRoute(
    path: '/inbox',
    pageBuilder: (_, __) => const NoTransitionPage(child: UnifiedInboxScreen()),
  ),
  GoRoute(
    path: '/inbox/instagram',
    pageBuilder: (_, st) => NoTransitionPage(
      key: st.pageKey,
      child: UnifiedInboxScreen(channel: Channel.instagram, wantSenderId: st.uri.queryParameters['senderId']),
    ),
  ),
  GoRoute(
    path: '/inbox/facebook',
    pageBuilder: (_, st) => NoTransitionPage(
      key: st.pageKey,
      child: FacebookInboxScreen(wantSenderId: st.uri.queryParameters['senderId']),
    ),
  ),
  GoRoute(
    path: '/inbox/email',
    pageBuilder: (_, st) => NoTransitionPage(
      key: st.pageKey,
      child: EmailInboxScreen(wantEmail: st.uri.queryParameters['email']),
    ),
  ),
];

// `extra` may carry the conversation name (String) from the list that opened it.
String? _name(GoRouterState st) => st.extra is String ? st.extra as String : null;

final inboxFullRoutes = <GoRoute>[
  GoRoute(
    path: '/inbox/facebook/chat/:senderId',
    builder: (_, st) => SocialChatScreen(
      channel: SocialChannel.facebook,
      senderId: st.pathParameters['senderId']!,
      name: _name(st),
    ),
  ),
  GoRoute(
    path: '/inbox/instagram/chat/:senderId',
    builder: (_, st) => SocialChatScreen(
      channel: SocialChannel.instagram,
      senderId: st.pathParameters['senderId']!,
      name: _name(st),
    ),
  ),
  GoRoute(
    path: '/inbox/email/chat/:email',
    builder: (_, st) => EmailChatScreen(email: st.pathParameters['email']!, name: _name(st)),
  ),
];
