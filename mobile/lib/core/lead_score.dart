import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'providers.dart';

// lib/leadScore.ts — lead temperature from the backend scoring engine.
//   0-29 Cold · 30-54 Warm · 55-74 Hot · 75-100 Priority Hot
class LeadScore {
  LeadScore.fromJson(Map<String, dynamic> j)
      : channel = '${j['channel'] ?? ''}',
        contactId = '${j['contactId'] ?? ''}',
        contactName = j['contactName'] as String?,
        leadScore = (j['lead_score'] as num?)?.toInt() ?? 0,
        temperature = '${j['temperature'] ?? ''}',
        crmLabel = '${j['crm_label'] ?? ''}',
        intentLevel = '${j['intent_level'] ?? ''}',
        visitStatus = '${j['visit_status'] ?? ''}',
        humanHandoff = j['human_handoff'] == true,
        nextBestAction = '${j['next_best_action'] ?? ''}';

  final String channel, contactId, temperature, crmLabel, intentLevel, visitStatus, nextBestAction;
  final String? contactName;
  final int leadScore;
  final bool humanHandoff;
}

/// Stored numbers carry stray formatting, so match on digits alone.
String digitsOf(String? v) => (v ?? '').replaceAll(RegExp(r'\D'), '');

const leadLabel = {
  'PRIORITY_HOT': 'Priority hot lead',
  'HOT': 'Hot lead',
  'WARM': 'Warm lead',
  'COLD': 'Cold lead',
  'CLOSED': 'Closed',
};

/// (border, background, text) for leadBadgeClass, light and dark.
({Color border, Color bg, Color fg}) leadBadgeColors(String t, bool dark) {
  switch (t) {
    case 'PRIORITY_HOT':
      return dark
          ? (border: const Color(0xFF991B1B), bg: const Color(0x99450A0A), fg: const Color(0xFFFCA5A5))
          : (border: const Color(0xFFFCA5A5), bg: const Color(0xFFFEE2E2), fg: const Color(0xFFB91C1C));
    case 'HOT':
      return dark
          ? (border: const Color(0xFF7F1D1D), bg: const Color(0x66450A0A), fg: const Color(0xFFF87171))
          : (border: const Color(0xFFFECACA), bg: const Color(0xFFFEF2F2), fg: const Color(0xFFDC2626));
    case 'WARM':
      return dark
          ? (border: const Color(0xFF78350F), bg: const Color(0x66451A03), fg: const Color(0xFFFBBF24))
          : (border: const Color(0xFFFDE68A), bg: const Color(0xFFFFFBEB), fg: const Color(0xFFB45309));
    case 'COLD':
      return dark
          ? (border: const Color(0xFF0C4A6E), bg: const Color(0x66082F49), fg: const Color(0xFF38BDF8))
          : (border: const Color(0xFFBAE6FD), bg: const Color(0xFFF0F9FF), fg: const Color(0xFF0369A1));
    default:
      return dark
          ? (border: const Color(0xFF1C3A40), bg: const Color(0xFF0F262B), fg: const Color(0xFF8A9AB0))
          : (border: const Color(0xFFE2E8F0), bg: const Color(0xFFF1F5F9), fg: const Color(0xFF64748B));
  }
}

class LeadScores {
  const LeadScores(this._map);
  final Map<String, LeadScore> _map;

  LeadScore? scoreFor(String handle, {String channel = 'whatsapp'}) {
    final d = digitsOf(handle);
    return _map['$channel:${d.isNotEmpty ? d : handle.toLowerCase()}'];
  }
}

/// Loads every scored lead once. Failure is silent: a scoring outage leaves
/// screens working without badges.
final leadScoresProvider = FutureProvider.autoDispose<LeadScores>((ref) async {
  try {
    final res = await ref.read(apiProvider).dio.get('/lead-scores');
    final map = <String, LeadScore>{};
    if (res.data is List) {
      for (final row in res.data as List) {
        final s = LeadScore.fromJson(Map<String, dynamic>.from(row as Map));
        final d = digitsOf(s.contactId);
        map['${s.channel}:${d.isNotEmpty ? d : s.contactId.toLowerCase()}'] = s;
      }
    }
    return LeadScores(map);
  } catch (_) {
    return const LeadScores({});
  }
});
