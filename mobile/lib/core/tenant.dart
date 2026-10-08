import '../features/auth/models/session.dart';

// The interface flags from message-unity/src/lib/tenant.ts. A known slug wins
// outright (as TENANTS does on the web); any other client comes from its category.
// Keep the two lists in step when a tenant is added there.
/// Where an account lands after signing in, and the screen the phone's back
/// button returns to from any other drawer screen.
String homeFor(Session s) => TenantFlags.of(s).platform ? '/clients' : (s.isAdmin ? '/dashboard' : '/inbox');

class TenantFlags {
  const TenantFlags({this.siteVisit = false, this.medical = false, this.platform = false});
  final bool siteVisit, medical, platform;

  static const _known = {
    'nawjan': TenantFlags(),
    'easymakan': TenantFlags(siteVisit: true),
    'ledgerit': TenantFlags(siteVisit: true),
    'admin': TenantFlags(platform: true),
    'doctor': TenantFlags(medical: true),
  };

  static const _byCategory = {
    'doctor': TenantFlags(medical: true),
    'realestate': TenantFlags(siteVisit: true),
    'college': TenantFlags(),
    // Software and services: the plain multi-channel lead interface, with
    // enquiries rather than admissions or site visits.
    'it': TenantFlags(),
    'platform': TenantFlags(platform: true),
  };

  static TenantFlags of(Session s) =>
      _known[s.tenantSlug] ?? _byCategory[s.tenantCategory] ?? const TenantFlags();
}
