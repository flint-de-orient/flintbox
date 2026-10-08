import 'package:flutter/material.dart';

import '../../../core/config/env.dart';

// Port of message-unity/src/lib/templates.ts: the template shape (Meta's
// template manager: optional header, a body with {{1}} variables, optional
// footer, up to three buttons), the option lists, and the text rules.

// Category / header format / button type / status travel as the same upper-case
// strings the backend stores, so they are kept as plain strings here.
class TemplateFile {
  const TemplateFile({required this.url, required this.name, required this.mime, required this.size});
  final String url, name, mime;
  final int size;

  factory TemplateFile.fromJson(Map<String, dynamic> j) => TemplateFile(
        url: '${j['url'] ?? ''}',
        name: '${j['name'] ?? ''}',
        mime: '${j['mime'] ?? ''}',
        size: (j['size'] as num?)?.toInt() ?? 0,
      );
}

class TemplateButton {
  const TemplateButton({required this.type, this.text = '', this.url = '', this.phoneNumber = ''});
  final String type; // QUICK_REPLY | URL | PHONE_NUMBER
  final String text, url, phoneNumber;

  factory TemplateButton.fromJson(Map<String, dynamic> j) => TemplateButton(
        type: '${j['type'] ?? 'QUICK_REPLY'}',
        text: '${j['text'] ?? ''}',
        url: '${j['url'] ?? ''}',
        phoneNumber: '${j['phone_number'] ?? ''}',
      );

  Map<String, dynamic> toJson() => {'type': type, 'text': text, 'url': url, 'phone_number': phoneNumber};
}

class MessageTemplate {
  const MessageTemplate({
    required this.id,
    required this.name,
    required this.category,
    required this.language,
    required this.headerFormat,
    required this.headerText,
    required this.headerImage,
    required this.body,
    required this.footer,
    required this.buttons,
    required this.headerSamples,
    required this.bodySamples,
    required this.status,
    required this.reviewNote,
    required this.deleteRequested,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id, name, category, language;
  final String headerFormat, headerText; // NONE | TEXT | IMAGE
  final TemplateFile? headerImage;
  final String body, footer;
  final List<TemplateButton> buttons;
  final List<String> headerSamples, bodySamples;
  final String status; // SUBMITTED | IN_PROGRESS | APPROVED | REJECTED
  /// What the FlintBox team said when they reviewed it.
  final String reviewNote;
  /// The client has asked us to take this template down (also on Meta).
  final bool deleteRequested;
  final String createdAt, updatedAt;

  static List<String> _strings(dynamic v) => v is List ? v.map((e) => '$e').toList() : const [];

  factory MessageTemplate.fromJson(Map<String, dynamic> j) {
    final header = (j['header'] as Map?)?.cast<String, dynamic>() ?? const {};
    final samples = (j['samples'] as Map?)?.cast<String, dynamic>() ?? const {};
    final image = header['image'];
    return MessageTemplate(
      id: '${j['_id']}',
      name: '${j['name'] ?? ''}',
      category: '${j['category'] ?? 'MARKETING'}',
      language: '${j['language'] ?? 'en'}',
      headerFormat: '${header['format'] ?? 'NONE'}',
      headerText: '${header['text'] ?? ''}',
      headerImage: image is Map ? TemplateFile.fromJson(image.cast<String, dynamic>()) : null,
      body: '${j['body'] ?? ''}',
      footer: '${j['footer'] ?? ''}',
      buttons: (j['buttons'] is List)
          ? (j['buttons'] as List).whereType<Map>().map((b) => TemplateButton.fromJson(b.cast<String, dynamic>())).toList()
          : const [],
      headerSamples: _strings(samples['header']),
      bodySamples: _strings(samples['body']),
      status: '${j['status'] ?? 'SUBMITTED'}',
      reviewNote: '${j['review_note'] ?? ''}',
      deleteRequested: j['delete_requested'] == true,
      createdAt: '${j['createdAt'] ?? ''}',
      updatedAt: '${j['updatedAt'] ?? ''}',
    );
  }
}

const categories = [
  (value: 'MARKETING', label: 'Marketing', hint: 'Offers, launches, invitations'),
  (value: 'UTILITY', label: 'Utility', hint: 'Order, booking and account updates'),
  (value: 'AUTHENTICATION', label: 'Authentication', hint: 'One-time passcodes'),
];

String categoryLabel(String v) => categories.where((c) => c.value == v).firstOrNull?.label ?? '';

const languages = [
  ('en', 'English'),
  ('en_US', 'English (US)'),
  ('en_GB', 'English (UK)'),
  ('hi', 'Hindi'),
  ('bn', 'Bengali'),
  ('ta', 'Tamil'),
  ('te', 'Telugu'),
  ('mr', 'Marathi'),
  ('gu', 'Gujarati'),
];

const statusLabel = {
  'SUBMITTED': 'Waiting for review',
  'IN_PROGRESS': 'In progress',
  'APPROVED': 'Approved',
  'REJECTED': 'Needs changes',
};

/// STATUS_STYLE: (background, foreground, border) per status, light and dark.
({Color bg, Color fg, Color border}) statusColors(String status, {required bool dark, required Color muted, required Color mutedFg, required Color borderColor}) {
  switch (status) {
    case 'IN_PROGRESS': // sky
      return dark
          ? (bg: const Color(0xFF082F49).withValues(alpha: 0.4), fg: const Color(0xFF7DD3FC), border: const Color(0xFF0C4A6E))
          : (bg: const Color(0xFFF0F9FF), fg: const Color(0xFF0369A1), border: const Color(0xFFBAE6FD));
    case 'APPROVED': // emerald
      return dark
          ? (bg: const Color(0xFF022C22).withValues(alpha: 0.4), fg: const Color(0xFF6EE7B7), border: const Color(0xFF064E3B))
          : (bg: const Color(0xFFECFDF5), fg: const Color(0xFF047857), border: const Color(0xFFA7F3D0));
    case 'REJECTED': // red
      return dark
          ? (bg: const Color(0xFF450A0A).withValues(alpha: 0.4), fg: const Color(0xFFFCA5A5), border: const Color(0xFF7F1D1D))
          : (bg: const Color(0xFFFEF2F2), fg: const Color(0xFFB91C1C), border: const Color(0xFFFECACA));
    default: // SUBMITTED
      return (bg: muted.withValues(alpha: 0.4), fg: mutedFg, border: borderColor);
  }
}

// Meta's own limits, so a template that passes here passes there.
class Limits {
  static const name = 60;
  static const headerText = 60;
  static const body = 1024;
  static const footer = 60;
  static const buttonText = 25;
  static const buttons = 3;
  static const imageBytes = 5 * 1024 * 1024;
}

final nameRe = RegExp(r'^[a-z0-9_]+$');
final _varRe = RegExp(r'\{\{\s*(\d+)\s*\}\}');

/// Variable numbers used in a piece of text, in order of appearance.
List<int> variablesIn(String value) => _varRe.allMatches(value).map((m) => int.parse(m[1]!)).toList();

/// How many variables a piece of text needs samples for: the highest number used.
int variableCount(String value) {
  final used = variablesIn(value);
  return used.isEmpty ? 0 : used.reduce((a, b) => a > b ? a : b);
}

/// Swap {{1}}, {{2}} … for their sample values, for the preview.
String renderWithSamples(String value, List<String> samples) => value.replaceAllMapped(_varRe, (m) {
      final i = int.parse(m[1]!) - 1;
      final sample = i >= 0 && i < samples.length ? samples[i] : '';
      return sample.trim().isNotEmpty ? sample : m[0]!;
    });

/// The same rules Meta applies, checked as you type so problems show up here
/// rather than after a rejected submission.
String? checkTemplateText(String value, String label, {bool allowStartEnd = true}) {
  final used = variablesIn(value);
  if (used.isEmpty) return null;

  final highest = used.reduce((a, b) => a > b ? a : b);
  final missing = [for (var i = 1; i <= highest; i++) if (!used.contains(i)) '{{$i}}'];
  if (missing.isNotEmpty) {
    return '$label: ${missing.join(', ')} ${missing.length == 1 ? 'is' : 'are'} missing — variables must run from {{1}} with no gaps.';
  }

  if (RegExp(r'\}\}\s*\{\{').hasMatch(value)) return '$label: put some text between two variables.';
  if (!allowStartEnd) {
    final trimmed = value.trim();
    if (RegExp(r'^\{\{\s*\d+\s*\}\}').hasMatch(trimmed)) return '$label cannot start with a variable.';
    if (RegExp(r'\{\{\s*\d+\s*\}\}$').hasMatch(trimmed)) return '$label cannot end with a variable.';
  }
  return null;
}

/// Stored images are either absolute (R2) or served by the backend under /uploads.
String fileUrl(TemplateFile f) => f.url.startsWith('http') ? f.url : '${Env.apiBaseUrl}${f.url}';
