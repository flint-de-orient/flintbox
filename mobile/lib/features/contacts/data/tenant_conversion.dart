import '../../auth/models/session.dart';

// tenantConfig().conversion from lib/tenant.ts: what a converted lead is called
// for this tenant. A known slug wins; any other client comes from its category.
class Conversion {
  const Conversion(this.label, this.description, this.column);
  final String label, description, column;

  static const _college = Conversion('Register Leads', 'Admission applications received', 'Registered');
  static const _siteVisit = Conversion('Site visits booked', 'Site visit bookings received', 'Booked');
  static const _medical = Conversion('Appointments booked', 'Patient appointments received', 'Booked');
  static const _platform = Conversion('Clients', 'Client accounts on FlintBox', 'Active');
  static const _it = Conversion('Enquiries', 'Project enquiries received', 'Enquired');

  static const _bySlug = {
    'nawjan': _college,
    'easymakan': _siteVisit,
    'ledgerit': _siteVisit,
    'admin': _platform,
    'doctor': _medical,
  };

  static const _byCategory = {
    'doctor': _medical,
    'realestate': _siteVisit,
    'college': _college,
    'it': _it,
    'platform': _platform,
  };

  static Conversion of(Session? s) =>
      _bySlug[s?.tenantSlug] ?? _byCategory[s?.tenantCategory] ?? _college;
}
