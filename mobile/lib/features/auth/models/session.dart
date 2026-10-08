// What POST /profile/login returns, in the shape the web stores it.
class Session {
  const Session({
    required this.token,
    required this.userId,
    required this.name,
    required this.email,
    required this.role,
    required this.tenantId,
    required this.tenantSlug,
    required this.tenantCategory,
    required this.tenantWebhook,
    this.avatarUrl = '',
  });

  final String token, userId, name, email, role;
  final String tenantId, tenantSlug, tenantCategory, tenantWebhook, avatarUrl;

  bool get isAdmin => role == 'Admin';

  Session copyWith({
    String? name,
    String? email,
    String? avatarUrl,
    String? tenantSlug,
    String? tenantCategory,
    String? tenantWebhook,
  }) =>
      Session(
        token: token,
        userId: userId,
        name: name ?? this.name,
        email: email ?? this.email,
        role: role,
        tenantId: tenantId,
        tenantSlug: tenantSlug ?? this.tenantSlug,
        tenantCategory: tenantCategory ?? this.tenantCategory,
        tenantWebhook: tenantWebhook ?? this.tenantWebhook,
        avatarUrl: avatarUrl ?? this.avatarUrl,
      );

  factory Session.fromLogin(Map<String, dynamic> body) {
    final d = body['data'] as Map<String, dynamic>;
    return Session(
      token: body['token'] as String,
      userId: '${d['_id']}',
      name: d['name'] as String? ?? '',
      email: d['email'] as String? ?? '',
      role: d['role'] as String? ?? 'employee',
      tenantId: d['tenant_id'] as String? ?? '',
      tenantSlug: d['tenant_slug'] as String? ?? '',
      tenantCategory: d['tenant_category'] as String? ?? 'college',
      tenantWebhook: d['tenant_webhook'] as String? ?? '',
      avatarUrl: d['avatarUrl'] as String? ?? '',
    );
  }

  factory Session.fromJson(Map<String, dynamic> j) => Session(
        token: j['token'],
        userId: j['userId'],
        name: j['name'],
        email: j['email'],
        role: j['role'],
        tenantId: j['tenantId'],
        tenantSlug: j['tenantSlug'],
        tenantCategory: j['tenantCategory'],
        tenantWebhook: j['tenantWebhook'],
        avatarUrl: j['avatarUrl'] ?? '',
      );

  Map<String, dynamic> toJson() => {
        'token': token,
        'userId': userId,
        'name': name,
        'email': email,
        'role': role,
        'tenantId': tenantId,
        'tenantSlug': tenantSlug,
        'tenantCategory': tenantCategory,
        'tenantWebhook': tenantWebhook,
        'avatarUrl': avatarUrl,
      };
}
