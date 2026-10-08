import '../../../core/lead_score.dart';

// The shapes pages/WhatsAppInbox.tsx works with, as GET /wp/conversations,
// GET /wp/messages and the socket pushes return them.

String _str(Object? v) => v == null ? '' : '$v';

/// Do two WhatsApp numbers identify the same chat? Stored numbers can carry stray
/// whitespace or formatting, so compare on digits alone. A missing number never
/// matches — better to skip the live append (the next fetch shows it) than to
/// drop someone else's message into the open conversation.
bool sameNumber(String? a, String? b) {
  final x = digitsOf(a);
  return x.isNotEmpty && x == digitsOf(b);
}

class WpConversation {
  const WpConversation({
    required this.number,
    required this.name,
    required this.lastMessage,
    required this.lastTimestamp,
  });

  final String number, name, lastMessage, lastTimestamp;

  factory WpConversation.fromJson(Map j) => WpConversation(
        number: _str(j['number']),
        name: _str(j['name']),
        lastMessage: _str(j['lastMessage']),
        lastTimestamp: _str(j['lastTimestamp']),
      );

  /// `{ ...c, ...updated }` from the conversation_updated handler. A push for an
  /// AI reply often carries no name, so an empty one keeps the name we have.
  WpConversation merge(WpConversation u) => WpConversation(
        number: number,
        name: u.name.isNotEmpty ? u.name : name,
        lastMessage: u.lastMessage,
        lastTimestamp: u.lastTimestamp.isNotEmpty ? u.lastTimestamp : lastTimestamp,
      );

  DateTime get _at => DateTime.tryParse(lastTimestamp) ?? DateTime.fromMillisecondsSinceEpoch(0);

  /// Newest first, as the web sorts after every live update.
  static int newestFirst(WpConversation a, WpConversation b) => b._at.compareTo(a._at);
}

class WpMessage {
  const WpMessage({
    required this.sender,
    required this.message,
    required this.timestamp,
    this.image,
    this.buttonText = '',
    this.buttonUrl = '',
    this.number,
  });

  /// "user" (the contact) or "ai" (everything we send — bot and human alike).
  final String sender;
  final String message;
  final String? image;
  final String buttonText, buttonUrl;
  final String timestamp;

  /// Present on socket pushes (the saved document); the history endpoint omits it.
  final String? number;

  bool get isUser => sender == 'user';

  factory WpMessage.fromJson(Map j) {
    final img = j['image'];
    return WpMessage(
      sender: _str(j['sender']).isEmpty ? 'user' : _str(j['sender']),
      message: _str(j['message']),
      image: img is String && img.isNotEmpty ? img : null,
      buttonText: _str(j['button_text']),
      buttonUrl: _str(j['button_url']),
      timestamp: _str(j['timestamp']),
      number: j['number'] == null ? null : _str(j['number']),
    );
  }
}
