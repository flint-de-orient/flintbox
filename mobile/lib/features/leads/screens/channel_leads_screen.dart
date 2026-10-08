import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/lead_score.dart';
import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../widgets/leads_widgets.dart';

// pages/WhatsAppLeads.tsx, FacebookLeads.tsx, InstagramLeads.tsx, EmailLeads.tsx.
// The four pages are the same list — header, search, cards — and differ only
// in where the leads come from and what the handle line shows, so one screen
// takes the per-channel settings below.

class _Lead {
  const _Lead(this.name, this.handle);
  final String name, handle;
}

class _ChannelSpec {
  const _ChannelSpec({
    required this.channel,
    required this.searchHint,
    required this.handleIcon,
    required this.loadError,
    required this.load,
  });
  final Channel channel;
  final String searchHint, loadError;
  final IconData handleIcon;
  final Future<List<_Lead>> Function(Dio api) load;
}

// The endpoints already dedupe via Mongo $group; the pages keep only name +
// handle and drop any repeat, exactly as the web does.
Future<List<_Lead>> _fromConversations(
  Dio api,
  String path,
  String key, {
  bool lower = false,
}) async {
  final res = await api.get(path);
  final rows = res.data is List ? res.data as List : const [];
  final seen = <String>{};
  final out = <_Lead>[];
  for (final r in rows) {
    if (r is! Map) continue;
    var handle = '${r[key] ?? ''}'.trim();
    if (lower) handle = handle.toLowerCase();
    if (handle.isEmpty || !seen.add(handle)) continue;
    out.add(_Lead('${r['name'] ?? ''}'.trim(), handle));
  }
  return out;
}

// FacebookLeads reads a public Google Sheet as CSV, not the backend.
const _sheetCsv =
    'https://docs.google.com/spreadsheets/d/1S7rMH47G-xJn7xAuzmI9rIxpA1C3WWEWotEIfaoUwM0/export?format=csv';

Future<List<_Lead>> _fromSheet(Dio _) async {
  // A bare Dio: the sheet must not receive the app's bearer token.
  final res = await Dio().get<String>(_sheetCsv, options: Options(responseType: ResponseType.plain));
  return _parseCsv(res.data ?? '');
}

/// FacebookLeads.parseCSV — handles quoted fields with embedded newlines.
List<_Lead> _parseCsv(String csv) {
  final tokens = <List<String>>[];
  var row = <String>[];
  final cell = StringBuffer();
  var inQuote = false;

  for (var i = 0; i < csv.length; i++) {
    final ch = csv[i];
    final next = i + 1 < csv.length ? csv[i + 1] : '';
    if (ch == '"') {
      if (inQuote && next == '"') {
        cell.write('"'); // escaped quote
        i++;
      } else {
        inQuote = !inQuote;
      }
    } else if (ch == ',' && !inQuote) {
      row.add(cell.toString().trim());
      cell.clear();
    } else if ((ch == '\n' || (ch == '\r' && next == '\n')) && !inQuote) {
      if (ch == '\r') i++;
      row.add(cell.toString().trim());
      tokens.add(row);
      row = <String>[];
      cell.clear();
    } else {
      cell.write(ch);
    }
  }
  if (cell.isNotEmpty || row.isNotEmpty) {
    row.add(cell.toString().trim());
    tokens.add(row);
  }
  if (tokens.length < 2) return [];

  final headers = tokens.first.map((h) => h.toLowerCase().trim()).toList();
  final nameIdx = headers.indexOf('name');
  final phoneIdx = headers.indexOf('phone');
  if (nameIdx == -1 || phoneIdx == -1) return [];

  String at(List<String> cols, int i) => i < cols.length ? cols[i] : '';
  return tokens
      .skip(1)
      .map((cols) => _Lead(at(cols, nameIdx).split('\n').first.trim(), at(cols, phoneIdx).trim()))
      .where((l) => l.name.isNotEmpty || l.handle.isNotEmpty)
      .toList();
}

final _specs = {
  Channel.whatsapp: _ChannelSpec(
    channel: Channel.whatsapp,
    searchHint: 'Search by name or number…',
    handleIcon: LucideIcons.phone,
    loadError: 'Could not load WhatsApp leads.',
    load: (api) => _fromConversations(api, '/wp/conversations', 'number'),
  ),
  Channel.facebook: const _ChannelSpec(
    channel: Channel.facebook,
    searchHint: 'Search by name or phone…',
    handleIcon: LucideIcons.phone,
    loadError: 'Could not load leads. Make sure the sheet is publicly accessible.',
    load: _fromSheet,
  ),
  Channel.instagram: _ChannelSpec(
    channel: Channel.instagram,
    searchHint: 'Search by name or ID…',
    handleIcon: LucideIcons.atSign,
    loadError: 'Could not load Instagram leads.',
    load: (api) => _fromConversations(api, '/insta/conversations', 'senderId'),
  ),
  Channel.email: _ChannelSpec(
    channel: Channel.email,
    searchHint: 'Search by name or email…',
    handleIcon: LucideIcons.mail,
    loadError: 'Could not load email leads.',
    load: (api) => _fromConversations(api, '/conversations', 'email', lower: true),
  ),
};

class ChannelLeadsScreen extends ConsumerStatefulWidget {
  const ChannelLeadsScreen({super.key, required this.channel});
  final Channel channel;

  @override
  ConsumerState<ChannelLeadsScreen> createState() => _ChannelLeadsScreenState();
}

class _ChannelLeadsScreenState extends ConsumerState<ChannelLeadsScreen> {
  List<_Lead> _leads = const [];
  bool _loading = true;
  String _error = '';
  String _query = '';
  // WhatsApp only: contacted / not contacted, shared across the team.
  Map<String, bool> _contacted = {};

  _ChannelSpec get _spec => _specs[widget.channel]!;
  bool get _isWhatsApp => widget.channel == Channel.whatsapp;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final api = ref.read(apiProvider).dio;
    if (_isWhatsApp) _loadContacted(api);
    try {
      final leads = await _spec.load(api);
      if (mounted) {
        setState(() {
          _leads = leads;
          _error = '';
        });
      }
    } catch (_) {
      if (mounted) setState(() => _error = _spec.loadError);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadContacted(Dio api) async {
    try {
      final res = await api.get('/contact-status', queryParameters: {'channel': 'whatsapp'});
      if (res.data is! List) return;
      final map = <String, bool>{};
      for (final s in res.data as List) {
        if (s is Map) map['${s['contactId']}'] = s['contacted'] == true;
      }
      if (mounted) setState(() => _contacted = map);
    } catch (_) {}
  }

  Future<void> _toggleContacted(String number) async {
    final next = !(_contacted[number] ?? false);
    setState(() => _contacted = {..._contacted, number: next}); // optimistic
    try {
      await ref.read(apiProvider).dio.post('/contact-status', data: {
        'channel': 'whatsapp',
        'contactId': number,
        'contacted': next,
        'contactedBy': ref.read(authProvider).session?.name ?? '',
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _contacted = {..._contacted, number: !next}); // revert on failure
      showToast(context, "Couldn't update status", error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final q = _query.trim().toLowerCase();
    final filtered = q.isEmpty
        ? _leads
        : _leads.where((l) => l.name.toLowerCase().contains(q) || l.handle.toLowerCase().contains(q)).toList();
    final scores = _isWhatsApp ? ref.watch(leadScoresProvider).valueOrNull : null;

    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: () async {
        if (_isWhatsApp) ref.invalidate(leadScoresProvider);
        await _load();
      },
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            sliver: SliverList.list(children: [
              ChannelLeadsHeader(
                channel: widget.channel,
                subtitle: _loading ? 'Loading…' : '${filtered.length} lead${filtered.length != 1 ? 's' : ''} found',
              ),
              const SizedBox(height: 24),
              PillSearch(hint: _spec.searchHint, onChanged: (v) => setState(() => _query = v)),
              const SizedBox(height: 24),
              if (_loading)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 64),
                  child: Center(
                    child: Text('Loading leads…', style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                  ),
                ),
              if (_error.isNotEmpty) ErrorBox(_error),
              if (!_loading && _error.isEmpty && filtered.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text('No leads found.', style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                  ),
                ),
            ]),
          ),
          if (!_loading && _error.isEmpty)
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              sliver: SliverList.separated(
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (_, i) {
                  final lead = filtered[i];
                  return LeadCard(
                    name: lead.name,
                    handle: lead.handle,
                    icon: _spec.handleIcon,
                    footer: _isWhatsApp
                        ? Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              _ContactedPill(
                                contacted: _contacted[lead.handle] ?? false,
                                onTap: () => _toggleContacted(lead.handle),
                              ),
                              LeadBadge(score: scores?.scoreFor(lead.handle)),
                            ],
                          )
                        : null,
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _ContactedPill extends StatelessWidget {
  const _ContactedPill({required this.contacted, required this.onTap});
  final bool contacted;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = isDark(context);
    final (Color border, Color bg, Color fg) = contacted
        ? (
            dark ? Tw.emerald900 : Tw.emerald200,
            dark ? Tw.emerald950.withValues(alpha: 0.4) : Tw.emerald50,
            dark ? Tw.emerald400 : Tw.emerald700,
          )
        : (c.border, c.muted.withValues(alpha: 0.5), c.mutedForeground);
    return Tooltip(
      message: contacted ? 'Contacted — tap to mark not contacted' : 'Mark as contacted',
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          // A touch bigger than the web's 9px pill so it is tappable.
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (contacted) ...[Icon(LucideIcons.check, size: 12, color: fg), const SizedBox(width: 4)],
              Text(contacted ? 'Contacted' : 'Not contacted',
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: fg)),
            ],
          ),
        ),
      ),
    );
  }
}
