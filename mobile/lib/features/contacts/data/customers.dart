import 'package:dio/dio.dart';

// lib/customers.ts — existing customers of the client (backend /customers).
// Rows are added by hand, imported from a spreadsheet, or carried over when a
// contact is marked "closed won" in Contacts.

const customerChannels = ['whatsapp', 'facebook', 'instagram', 'email'];

const sourceLabel = {
  'manual': 'Added',
  'import': 'Imported',
  'won': 'Won deal',
};

class CustomerNote {
  CustomerNote.fromJson(Map<String, dynamic> j)
      : text = '${j['text'] ?? ''}',
        author = '${j['author'] ?? ''}',
        at = '${j['at'] ?? ''}',
        type = '${j['type'] ?? 'message'}';
  final String text, author, at, type;
}

class Customer {
  Customer.fromJson(Map<String, dynamic> j)
      : id = '${j['_id']}',
        channel = '${j['channel'] ?? 'whatsapp'}',
        customerName = '${j['customer_name'] ?? ''}',
        customerId = '${j['customer_id'] ?? ''}',
        email = '${j['email'] ?? ''}',
        company = '${j['company'] ?? ''}',
        note = '${j['note'] ?? ''}',
        notes = (j['notes'] is List)
            ? (j['notes'] as List).map((n) => CustomerNote.fromJson(Map<String, dynamic>.from(n as Map))).toList()
            : const [],
        source = '${j['source'] ?? 'manual'}',
        createdAt = '${j['createdAt'] ?? ''}',
        updatedAt = '${j['updatedAt'] ?? ''}';

  final String id, channel, customerName, customerId, email, company, note, source, createdAt, updatedAt;
  final List<CustomerNote> notes;
}

final _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// Digits only, with the country code added to a bare 10-digit Indian number —
/// the same shape the inbox stores, so chats line up. Mirrors the server.
String? normaliseCustomerId(String raw, String channel) {
  final value = raw.trim();
  if (value.isEmpty) return null;
  if (channel == 'email') {
    final email = value.toLowerCase();
    return _emailRe.hasMatch(email) ? email : null;
  }
  var digits = value.replaceAll(RegExp(r'\D'), '');
  if (digits.length == 11 && digits.startsWith('0')) digits = digits.substring(1);
  if (digits.length == 10) digits = '91$digits';
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

class ImportProblem {
  ImportProblem(this.row, this.reason);
  final int row;
  final String reason;
}

class ImportResult {
  ImportResult.fromJson(Map<String, dynamic> j)
      : added = (j['added'] as num?)?.toInt() ?? 0,
        alreadyExisted = (j['alreadyExisted'] as num?)?.toInt() ?? 0,
        duplicateInFile = (j['duplicateInFile'] as num?)?.toInt() ?? 0,
        total = (j['total'] as num?)?.toInt() ?? 0,
        invalid = (j['invalid'] is List)
            ? (j['invalid'] as List)
                .map((p) => ImportProblem((p['row'] as num?)?.toInt() ?? 0, '${p['reason'] ?? ''}'))
                .toList()
            : const [];
  final int added, alreadyExisted, duplicateInFile, total;
  final List<ImportProblem> invalid;
}

/// The web throws `body.error || "Request failed (status)"`; same text here.
String customerError(Object e) {
  if (e is DioException) {
    final r = e.response;
    if (r == null) return 'Something went wrong';
    final d = r.data;
    if (d is Map && d['error'] is String && (d['error'] as String).isNotEmpty) return d['error'] as String;
    return 'Request failed (${r.statusCode})';
  }
  return 'Something went wrong';
}

class CustomersApi {
  CustomersApi(this.dio);
  final Dio dio;

  // Never hand back null: an unexpected response shape shows an empty list.
  Future<List<Customer>> list() async {
    final res = await dio.get('/customers');
    final rows = res.data is Map ? (res.data as Map)['customers'] : null;
    if (rows is! List) return [];
    return rows.map((c) => Customer.fromJson(Map<String, dynamic>.from(c as Map))).toList();
  }

  Future<Customer> create(Map<String, dynamic> input) async {
    final res = await dio.post('/customers', data: input);
    return Customer.fromJson(Map<String, dynamic>.from(res.data['customer'] as Map));
  }

  Future<ImportResult> import(List<Map<String, dynamic>> rows) async {
    final res = await dio.post('/customers/import', data: {'rows': rows});
    return ImportResult.fromJson(Map<String, dynamic>.from(res.data as Map));
  }

  Future<Customer> update(String id, Map<String, dynamic> changes) async {
    final res = await dio.patch('/customers/$id', data: changes);
    return Customer.fromJson(Map<String, dynamic>.from(res.data['customer'] as Map));
  }

  Future<void> delete(String id) => dio.delete('/customers/$id');
}
