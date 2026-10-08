import '../../../shared/widgets/channel_icon.dart';

// Shapes the inbox screens read from the backend, named after the web interfaces
// they mirror (Inbox.tsx UItem, FacebookInbox.tsx Conversation/FbMessage,
// EmailInbox.tsx Conversation/ChatMessage).

String _str(dynamic v) => v == null ? '' : '$v';

/// data/mockLeads.ts channelMeta labels.
const channelLabel = {
  Channel.whatsapp: 'WhatsApp',
  Channel.facebook: 'Facebook',
  Channel.instagram: 'Instagram',
  Channel.email: 'Email',
};

/// One row of the unified inbox (Inbox.tsx UItem).
class UItem {
  const UItem({
    required this.id,
    required this.name,
    required this.handle,
    required this.channel,
    required this.lastMessage,
    required this.lastMessageAt,
  });

  /// `${channel}-${handle}` — the same key assignments use as contactId.
  final String id;
  final String name, handle, lastMessage, lastMessageAt;
  final Channel channel;
}

/// Facebook and Instagram run on identical backends (fbController / instaController):
/// same routes under a different prefix, same socket events under a different prefix.
enum SocialChannel {
  facebook('/fb', 'fb', Channel.facebook),
  instagram('/insta', 'insta', Channel.instagram);

  const SocialChannel(this.base, this.eventPrefix, this.channel);
  final String base;
  final String eventPrefix;
  final Channel channel;

  /// Path of the thread screen for one sender.
  String chatPath(String senderId) => '/inbox/${channel.name}/chat/${Uri.encodeComponent(senderId)}';
}

/// GET /fb/conversations (and /insta/conversations) row.
class SocialConversation {
  const SocialConversation({
    required this.senderId,
    required this.name,
    required this.lastMessage,
    required this.lastTimestamp,
  });

  factory SocialConversation.fromJson(Map j) => SocialConversation(
        senderId: _str(j['senderId']),
        name: _str(j['name']),
        lastMessage: _str(j['lastMessage']),
        lastTimestamp: _str(j['lastTimestamp']),
      );

  final String senderId, name, lastMessage, lastTimestamp;

  String get displayName => name.isNotEmpty ? name : senderId;

  /// `{ ...c, ...u }` on the web: fields present in [u] win.
  SocialConversation merge(Map u) => SocialConversation(
        senderId: senderId,
        name: u.containsKey('name') ? _str(u['name']) : name,
        lastMessage: u.containsKey('lastMessage') ? _str(u['lastMessage']) : lastMessage,
        lastTimestamp: u.containsKey('lastTimestamp') ? _str(u['lastTimestamp']) : lastTimestamp,
      );

  SocialConversation copyWith({String? lastMessage, String? lastTimestamp}) => SocialConversation(
        senderId: senderId,
        name: name,
        lastMessage: lastMessage ?? this.lastMessage,
        lastTimestamp: lastTimestamp ?? this.lastTimestamp,
      );
}

/// GET /fb/messages row; POST /fb/messages `data` and the fb_new_message payload
/// carry the same fields plus `_id`.
class SocialMessage {
  const SocialMessage({required this.sender, required this.message, this.image, required this.timestamp, this.id});

  factory SocialMessage.fromJson(Map j) => SocialMessage(
        sender: _str(j['sender']),
        message: _str(j['message']),
        image: (j['image'] is String && (j['image'] as String).isNotEmpty) ? j['image'] as String : null,
        timestamp: _str(j['timestamp']),
        id: j['_id'] == null ? null : '${j['_id']}',
      );

  /// "user" (the lead) or "ai" (agent/bot reply).
  final String sender;
  final String message;
  final String? image;
  final String timestamp;

  /// Only on freshly saved messages — used to drop the socket echo of our own send.
  final String? id;

  bool get isUser => sender == 'user';
}

/// Path of the email thread screen.
String emailChatPath(String email) => '/inbox/email/chat/${Uri.encodeComponent(email)}';

/// GET /conversations row (email).
class EmailConversation {
  const EmailConversation({
    required this.email,
    required this.name,
    required this.lastMessage,
    required this.lastTimestamp,
  });

  factory EmailConversation.fromJson(Map j) => EmailConversation(
        email: _str(j['email']),
        name: _str(j['name']),
        lastMessage: _str(j['lastMessage']),
        lastTimestamp: _str(j['lastTimestamp']),
      );

  final String email, name, lastMessage, lastTimestamp;

  EmailConversation copyWith({String? lastMessage, String? lastTimestamp}) => EmailConversation(
        email: email,
        name: name,
        lastMessage: lastMessage ?? this.lastMessage,
        lastTimestamp: lastTimestamp ?? this.lastTimestamp,
      );
}

/// GET /api/chat/:email row: agent replies come back as the rendered email
/// template (type "email", html), lead messages as plain text.
class EmailChatMessage {
  const EmailChatMessage({required this.type, this.html, this.text, required this.timestamp});

  factory EmailChatMessage.fromJson(Map j) => EmailChatMessage(
        type: _str(j['type']),
        html: j['html'] as String?,
        text: j['text'] as String?,
        timestamp: _str(j['timestamp']),
      );

  final String type;
  final String? html, text;
  final String timestamp;

  bool get isEmail => type == 'email';
}
