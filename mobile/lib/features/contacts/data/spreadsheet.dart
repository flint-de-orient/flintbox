import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:excel/excel.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

// Spreadsheet in and out, standing in for SheetJS on the web. Kept free of
// Flutter widgets on purpose: the excel package has its own TextSpan/Border
// types that would clash with material's.

const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/// Writes [bytes] to a temp file and opens the share sheet — the phone's
/// equivalent of the web's download link.
Future<void> shareFile(List<int> bytes, String filename, String mime) async {
  final dir = await getTemporaryDirectory();
  final file = File('${dir.path}/$filename');
  await file.writeAsBytes(bytes, flush: true);
  await SharePlus.instance.share(ShareParams(files: [XFile(file.path, mimeType: mime)]));
}

/// One sheet from rows of String / num values (aoa_to_sheet), with column widths.
List<int> buildXlsx(String sheetName, List<List<Object?>> rows, {List<double> widths = const []}) {
  final book = Excel.createExcel();
  final first = book.getDefaultSheet() ?? 'Sheet1';
  book.rename(first, sheetName);
  book.setDefaultSheet(sheetName);
  final sheet = book[sheetName];
  for (final r in rows) {
    sheet.appendRow(r.map<CellValue?>((v) {
      if (v == null) return null;
      if (v is int) return IntCellValue(v);
      if (v is double) return DoubleCellValue(v);
      return TextCellValue('$v');
    }).toList());
  }
  // Without explicit widths every column opens collapsed to ~8 characters.
  for (var i = 0; i < widths.length; i++) {
    sheet.setColumnWidth(i, widths[i]);
  }
  final out = book.encode();
  if (out == null) throw StateError('encode failed');
  return out;
}

/// CSV with every cell quoted, as the web's exportCSV writes it.
String buildCsv(List<List<Object?>> rows) =>
    rows.map((r) => r.map((c) => '"${'${c ?? ''}'.replaceAll('"', '""')}"').join(',')).join('\n');

// ── Import ───────────────────────────────────────────────────────────────────

class ParsedRow {
  ParsedRow(this.row, this.customerName, this.customerId, this.email, this.company, this.note);
  final int row; // the row number in the file, so problems can be pointed at
  final String customerName, customerId, email, company, note;

  Map<String, dynamic> toJson() => {
        '__row': row,
        'customer_name': customerName,
        'customer_id': customerId,
        'email': email,
        'company': company,
        'note': note,
      };
}

class ParseResult {
  ParseResult(this.rows, this.headers, this.mapping, this.missingNumberColumn);
  final List<ParsedRow> rows;
  final List<String> headers;

  /// Which spreadsheet column was used for each field, in field order.
  final List<(String field, String header)> mapping;
  final bool missingNumberColumn;
}

class SpreadsheetError implements Exception {
  SpreadsheetError(this.message);
  final String message;
  @override
  String toString() => message;
}

// Header names people actually use, lower-cased and stripped of punctuation.
const _headerAliases = {
  'customer_name': ['name', 'customername', 'customer', 'fullname', 'clientname', 'contactname', 'partyname'],
  'customer_id': [
    'number', 'phone', 'mobile', 'whatsapp', 'whatsappnumber', 'phonenumber', 'mobilenumber', 'contact',
    'contactnumber', 'customerid',
  ],
  'email': ['email', 'emailid', 'mail', 'emailaddress'],
  'company': ['company', 'business', 'businessname', 'firm', 'organisation', 'organization'],
  'note': ['note', 'notes', 'remark', 'remarks', 'comment', 'comments', 'description'],
};

const importColumns = 'Name · Number · Email · Company · Note';

String _tidy(String h) => h.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');

/// Cell text the way SheetJS hands it over: a whole number stored as a float
/// (9876543210.0) reads as "9876543210", not with a trailing ".0".
String _cellText(CellValue? v) {
  if (v == null) return '';
  if (v is DoubleCellValue) {
    final d = v.value;
    if (d == d.truncateToDouble() && d.abs() < 1e15) return d.toInt().toString();
    return d.toString();
  }
  return v.toString();
}

List<List<String>> _parseCsv(String src) {
  final rows = <List<String>>[];
  var row = <String>[];
  final cell = StringBuffer();
  var quoted = false;
  for (var i = 0; i < src.length; i++) {
    final ch = src[i];
    if (quoted) {
      if (ch == '"') {
        if (i + 1 < src.length && src[i + 1] == '"') {
          cell.write('"');
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell.write(ch);
      }
    } else if (ch == '"') {
      quoted = true;
    } else if (ch == ',') {
      row.add(cell.toString());
      cell.clear();
    } else if (ch == '\n' || ch == '\r') {
      if (ch == '\r' && i + 1 < src.length && src[i + 1] == '\n') i++;
      row.add(cell.toString());
      cell.clear();
      rows.add(row);
      row = <String>[];
    } else {
      cell.write(ch);
    }
  }
  if (cell.isNotEmpty || row.isNotEmpty) {
    row.add(cell.toString());
    rows.add(row);
  }
  return rows;
}

/// Read an .xlsx or .csv file into rows ready for import.
ParseResult parseSpreadsheet(Uint8List bytes, String filename) {
  final lower = filename.toLowerCase();
  List<List<String>> grid;
  if (lower.endsWith('.csv')) {
    var text = utf8.decode(bytes, allowMalformed: true);
    if (text.startsWith('﻿')) text = text.substring(1); // Excel's BOM
    grid = _parseCsv(text);
  } else if (lower.endsWith('.xls')) {
    // The old binary format has no reader on the phone.
    throw SpreadsheetError('Old .xls files cannot be read here — save it as .xlsx or .csv and try again');
  } else {
    final Excel book;
    try {
      book = Excel.decodeBytes(bytes);
    } catch (_) {
      throw SpreadsheetError('Could not read that file');
    }
    final name = book.getDefaultSheet() ?? (book.tables.keys.isEmpty ? null : book.tables.keys.first);
    final sheet = name == null ? null : book.tables[name];
    if (sheet == null) throw SpreadsheetError('That file has no sheets in it');
    grid = sheet.rows.map((r) => r.map((c) => _cellText(c?.value)).toList()).toList();
  }

  // blankrows: false
  final numbered = <(int, List<String>)>[];
  for (var i = 0; i < grid.length; i++) {
    if (grid[i].any((c) => c.trim().isNotEmpty)) numbered.add((i + 1, grid[i]));
  }
  if (numbered.isEmpty) throw SpreadsheetError('That file is empty');

  final headers = numbered.first.$2.map((h) => h.trim()).toList();
  final tidied = headers.map(_tidy).toList();

  int columnFor(String field) {
    final aliases = _headerAliases[field]!;
    final exact = tidied.indexWhere(aliases.contains);
    if (exact != -1) return exact;
    // "customer phone no." style headers: fall back to a contains match.
    return tidied.indexWhere((h) => h.isNotEmpty && aliases.any(h.contains));
  }

  final index = {for (final f in _headerAliases.keys) f: columnFor(f)};
  final mapping = [
    for (final f in _headerAliases.keys)
      if (index[f] != -1) (f, headers[index[f]!]),
  ];

  String cell(List<String> row, int i) => (i == -1 || i >= row.length) ? '' : row[i].trim();

  final rows = <ParsedRow>[];
  for (final (rowNo, row) in numbered.skip(1)) {
    final p = ParsedRow(
      rowNo, // 1-based, as shown in Excel
      cell(row, index['customer_name']!),
      cell(row, index['customer_id']!),
      cell(row, index['email']!),
      cell(row, index['company']!),
      cell(row, index['note']!),
    );
    // Skip rows that are entirely blank.
    if ([p.customerName, p.customerId, p.email, p.company, p.note].every((v) => v.isEmpty)) continue;
    rows.add(p);
  }
  return ParseResult(rows, headers, mapping, index['customer_id'] == -1);
}

/// A small .xlsx with the expected headings, so the client knows the format.
Future<void> shareImportTemplate() async {
  final bytes = buildXlsx('Customers', [
    ['Name', 'Number', 'Email', 'Company', 'Note'],
    ['Rahul Sharma', '9876543210', 'rahul@example.com', 'Sharma Traders', 'Bought Flat A-402'],
    ['Priya Das', '+91 98300 11122', '', '', 'Repeat customer'],
  ], widths: [22, 18, 26, 22, 30]);
  await shareFile(bytes, 'flintbox-customers-template.xlsx', xlsxMime);
}
