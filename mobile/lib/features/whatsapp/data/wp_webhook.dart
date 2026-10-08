import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../auth/auth_controller.dart';

// The outbound-WhatsApp part of lib/tenant.ts: tenantConfig().whatsappWebhook.
//
// The founding clients have a built-in webhook (TENANTS[slug].whatsappWebhook);
// the webhook stored on the client's own record — handed over at login, and
// re-read from GET /profile/tenant (refreshTenantSettings) — wins over it.
// Absent means this tenant cannot send yet: sending is disabled rather than
// falling back to ANOTHER tenant's number. Keep in step with TENANTS on the web.
const _builtInWebhooks = {
  'nawjan': 'https://nawjan.flintdeorient.in/webhook/wp',
  'easymakan': 'https://n8n.flintdeorient.in/webhook/whatsapp',
  'ledgerit': 'https://ledgeritn8n.flintdeorient.in/webhook/ledgerit',
};

String resolveWhatsappWebhook({required String slug, required String stored}) =>
    stored.isNotEmpty ? stored : (_builtInWebhooks[slug] ?? '');

/// The send webhook for the logged-in tenant ('' when none is set up).
///
/// Starts from what login stored, then re-reads the tenant record so a webhook
/// added from the admin panel mid-session turns sending on straight away — the
/// web does the same through refreshTenantSettings + TENANT_UPDATED.
final whatsappWebhookProvider = FutureProvider.autoDispose<String>((ref) async {
  final s = ref.watch(authProvider.select((a) => a.session));
  if (s == null) return '';
  final fromLogin = resolveWhatsappWebhook(slug: s.tenantSlug, stored: s.tenantWebhook);
  try {
    final res = await ref.read(apiProvider).dio.get('/profile/tenant');
    final d = res.data;
    if (d is! Map) return fromLogin;
    // Only trust the record for the tenant that is actually logged in.
    final slug = '${d['tenant_slug'] ?? s.tenantSlug}';
    if (slug != s.tenantSlug) return fromLogin;
    return resolveWhatsappWebhook(slug: slug, stored: '${d['tenant_webhook'] ?? ''}');
  } catch (_) {
    // Offline or logged out: keep whatever login left behind.
    return fromLogin;
  }
});
