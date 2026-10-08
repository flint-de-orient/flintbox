import '../../core/config/env.dart';
import '../auth/models/session.dart';

// The parts of message-unity/src/lib/tenant.ts this feature needs: the public
// booking path, the projects offered on the booking form, and the conversion
// wording. Interface flags (siteVisit/medical/platform) stay in core/tenant.dart.
// Keep both in step with the web's TENANTS / CATEGORY_PRESETS.
class ScheduleTenant {
  const ScheduleTenant({this.bookingPath, this.projects = const [], required this.conversionLabel});

  /// Public booking form for this tenant (null for the platform tenant).
  final String? bookingPath;

  /// Projects offered on the booking form. Empty means free-text entry.
  final List<String> projects;

  /// What a converted lead is called here ("Register Leads", "Site visits booked"…).
  final String conversionLabel;

  static const _known = {
    'nawjan': ScheduleTenant(bookingPath: '/schedule', conversionLabel: 'Register Leads'),
    'easymakan': ScheduleTenant(
      bookingPath: '/easymakan-schedule',
      projects: ['4th Avenue', 'Aponjon', 'Green Vista', 'Vivid Vista'],
      conversionLabel: 'Site visits booked',
    ),
    // No projects configured yet, so the project field accepts free text.
    'ledgerit': ScheduleTenant(bookingPath: '/ledgerit-schedule', conversionLabel: 'Site visits booked'),
    'admin': ScheduleTenant(conversionLabel: 'Clients'),
    'doctor': ScheduleTenant(bookingPath: '/doctor-schedule', conversionLabel: 'Appointments booked'),
  };

  static const _byCategory = {
    'doctor': ScheduleTenant(bookingPath: '/doctor-schedule', conversionLabel: 'Appointments booked'),
    'realestate': ScheduleTenant(bookingPath: '/easymakan-schedule', conversionLabel: 'Site visits booked'),
    'college': ScheduleTenant(bookingPath: '/schedule', conversionLabel: 'Register Leads'),
    'platform': ScheduleTenant(conversionLabel: 'Clients'),
  };

  /// tenantConfig(): a known slug wins outright, anything else comes from its category.
  static ScheduleTenant of(Session s) =>
      _known[s.tenantSlug] ?? _byCategory[s.tenantCategory] ?? _byCategory['college']!;

  /// bookingUrl(): founding clients have a route that already fixes the tenant;
  /// every client created from the admin panel shares a category route, so its
  /// link must name the tenant.
  static String bookingUrl(Session s) {
    final path = of(s).bookingPath ?? '/schedule';
    final rel = _known.containsKey(s.tenantSlug) ? path : '$path?tenant=${Uri.encodeComponent(s.tenantSlug)}';
    return '$webOrigin$rel';
  }

  /// The web app's origin. The booking form is a web page, so it is opened on
  /// the site the API is proxied through (…/api-backend → …). Override with
  /// --dart-define=WEB_URL=https://… when the API is reached directly.
  static String get webOrigin {
    const override = String.fromEnvironment('WEB_URL');
    if (override.isNotEmpty) return override.replaceFirst(RegExp(r'/+$'), '');
    const suffix = '/api-backend';
    final base = Env.apiBaseUrl.replaceFirst(RegExp(r'/+$'), '');
    return base.endsWith(suffix) ? base.substring(0, base.length - suffix.length) : Uri.parse(base).origin;
  }
}
