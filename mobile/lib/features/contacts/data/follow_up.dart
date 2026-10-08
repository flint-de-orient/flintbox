import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

// The follow-up pipeline shared by pages/Contacts.tsx and
// components/ContactFollowUp.tsx: a status per contact plus a timeline of notes,
// stored tenant-wide in /contact-status so every screen sees the same state.

const followUpOptions = <(String, String)>[
  ('not_contacted', 'Not contacted'),
  ('contacted', 'Contacted'),
  ('closed_won', 'Closed Won'),
  ('closed_lost', 'Closed Lost'),
];

const statusLabelMap = {
  'not_contacted': 'Not contacted',
  'contacted': 'Contacted',
  'closed_won': 'Closed Won',
  'closed_lost': 'Closed Lost',
};

/// statusTextClass: emerald / red / sky / muted, light and dark.
Color? statusTextColor(String s, bool dark) => switch (s) {
      'closed_won' => dark ? const Color(0xFF34D399) : const Color(0xFF059669),
      'closed_lost' => dark ? const Color(0xFFF87171) : const Color(0xFFDC2626),
      'contacted' => dark ? const Color(0xFF38BDF8) : const Color(0xFF0284C7),
      _ => null, // text-muted-foreground, resolved by the caller
    };

class NoteEntry {
  const NoteEntry({required this.text, this.author = '', this.at = '', this.type, this.followUpAt});

  factory NoteEntry.fromJson(Map<String, dynamic> j) => NoteEntry(
        text: '${j['text'] ?? ''}',
        author: '${j['author'] ?? ''}',
        at: '${j['at'] ?? ''}',
        type: j['type'] as String?,
        followUpAt: j['followUpAt'] as String?,
      );

  final String text, author, at;
  final String? type, followUpAt;

  NoteEntry copyWith({String? text}) =>
      NoteEntry(text: text ?? this.text, author: author, at: at, type: type, followUpAt: followUpAt);

  // JSON.stringify drops undefined, so absent optionals are left out here too.
  Map<String, dynamic> toJson() => {
        'text': text,
        'author': author,
        'at': at,
        if (type != null) 'type': type,
        if (followUpAt != null) 'followUpAt': followUpAt,
      };
}

class FollowUp {
  const FollowUp({this.status = 'not_contacted', this.notes = const []});
  final String status;
  final List<NoteEntry> notes;
}

/// Older rows carry a single `note` string instead of the `notes` array.
FollowUp followUpFromRow(Map<String, dynamic> s) {
  final raw = s['notes'];
  final notes = raw is List
      ? raw.map((n) => NoteEntry.fromJson(Map<String, dynamic>.from(n as Map))).toList()
      : ((s['note'] ?? '').toString().isNotEmpty ? [NoteEntry(text: '${s['note']}')] : <NoteEntry>[]);
  final status = '${s['status'] ?? ''}';
  return FollowUp(status: status.isEmpty ? 'not_contacted' : status, notes: notes);
}

/// GET /contact-status → map keyed `channel-contactId`, as the web keeps it.
Future<Map<String, FollowUp>> loadFollowUps(Dio dio) async {
  final res = await dio.get('/contact-status');
  final map = <String, FollowUp>{};
  if (res.data is List) {
    for (final row in res.data as List) {
      final s = Map<String, dynamic>.from(row as Map);
      map['${s['channel']}-${s['contactId']}'] = followUpFromRow(s);
    }
  }
  return map;
}

/// POST /contact-status. Leave [notes] null to save the status alone.
Future<void> saveFollowUp(
  Dio dio, {
  required String channel,
  required String contactId,
  required String contactName,
  required String status,
  required String contactedBy,
  List<NoteEntry>? notes,
}) =>
    dio.post('/contact-status', data: {
      'channel': channel,
      'contactId': contactId,
      'contactName': contactName,
      'status': status,
      if (notes != null) 'notes': notes.map((n) => n.toJson()).toList(),
      'contactedBy': contactedBy,
    });
