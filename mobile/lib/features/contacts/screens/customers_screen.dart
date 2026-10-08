import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/lead_score.dart';
import '../../../core/providers.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/customers.dart';
import '../widgets/caps_label.dart';
import '../widgets/customer_form_sheet.dart';
import '../widgets/import_customers_sheet.dart';

// pages/RealEstateCustomers.tsx — people who already buy from the client:
// added by hand, imported in bulk, or carried over from a won deal. The table
// becomes one card per customer with the same columns.

const _sources = ['all', 'manual', 'import', 'won'];

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  List<Customer> _customers = [];
  bool _loading = true;
  String _loadError = '';
  String _query = '';
  String _source = 'all';

  CustomersApi get _api => CustomersApi(ref.read(apiProvider).dio);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final rows = await _api.list();
      if (mounted) {
        setState(() {
          _customers = rows;
          _loadError = '';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _loadError = customerError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<Customer> get _rows {
    final term = _query.trim().toLowerCase();
    return _customers.where((c) {
      if (_source != 'all' && c.source != _source) return false;
      if (term.isEmpty) return true;
      return [c.customerName, c.customerId, c.email, c.company, c.note].any((v) => v.toLowerCase().contains(term));
    }).toList();
  }

  Map<String, int> get _counts {
    final by = {'manual': 0, 'import': 0, 'won': 0};
    for (final c in _customers) {
      by[c.source] = (by[c.source] ?? 0) + 1;
    }
    return by;
  }

  Future<void> _openAdd() async {
    final saved = await showAddCustomerSheet(context, _api);
    if (saved != null && mounted) setState(() => _customers = [saved, ..._customers]);
  }

  Future<void> _openEdit(Customer c) async {
    final author = ref.read(authProvider).session?.name ?? '';
    final saved = await showEditCustomerSheet(context, _api, c, author);
    if (saved != null && mounted) {
      setState(() => _customers = [for (final x in _customers) x.id == saved.id ? saved : x]);
    }
  }

  void _openImport() => showImportCustomersSheet(context, _api, onImported: _load);

  void _openChat(Customer c) {
    if (c.channel != 'whatsapp') {
      showToast(context, 'Chat opens from here for WhatsApp customers only');
      return;
    }
    final d = digitsOf(c.customerId);
    final name = c.customerName.isNotEmpty ? '?name=${Uri.encodeComponent(c.customerName)}' : '';
    context.push('/inbox/whatsapp/chat/${d.isNotEmpty ? d : Uri.encodeComponent(c.customerId)}$name');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final rows = _rows;
    final counts = _counts;
    final labels = {
      'all': 'All (${_customers.length})',
      'manual': 'Added (${counts['manual']})',
      'import': 'Imported (${counts['import']})',
      'won': 'Won (${counts['won']})',
    };

    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: _load,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            sliver: SliverList.list(children: [
              Text(
                'People who already buy from you — added by hand, imported in bulk, or carried over from a won deal.',
                style: TextStyle(fontSize: 14, color: c.mutedForeground),
              ),
              const SizedBox(height: 16),
              Row(children: [
                Expanded(
                  child: Btn(
                    label: 'Import Excel',
                    icon: LucideIcons.fileDown,
                    variant: BtnVariant.outline,
                    size: BtnSize.sm,
                    expand: true,
                    onPressed: _openImport,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Btn(
                    label: 'Add customer',
                    icon: LucideIcons.users,
                    size: BtnSize.sm,
                    expand: true,
                    onPressed: _openAdd,
                  ),
                ),
              ]),
              const SizedBox(height: 16),
              SearchField(
                hint: 'Search name, number, email or company…',
                onChanged: (v) => setState(() => _query = v),
              ),
              const SizedBox(height: 12),
              _SourceTabs(value: _source, labels: labels, onChanged: (v) => setState(() => _source = v)),
              if (_loadError.isNotEmpty) ...[const SizedBox(height: 12), InlineError(_loadError, size: 14)],
            ]),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            sliver: DecoratedSliver(
              decoration: BoxDecoration(
                color: c.card,
                borderRadius: BorderRadius.circular(Radii.xl),
                border: Border.all(color: c.border),
                boxShadow: const [BoxShadow(color: Color(0x0A062127), blurRadius: 2, offset: Offset(0, 1))],
              ),
              sliver: _loading
                  ? const SliverToBoxAdapter(child: LoadingState())
                  : rows.isEmpty
                      ? SliverToBoxAdapter(child: _empty())
                      : SliverList.separated(
                          itemCount: rows.length,
                          separatorBuilder: (_, __) => Divider(height: 1, thickness: 1, color: c.border),
                          itemBuilder: (_, i) => _customerCard(rows[i]),
                        ),
            ),
          ),
          if (rows.isNotEmpty)
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
              sliver: SliverToBoxAdapter(
                child: Text(
                  'Showing ${rows.length} of ${_customers.length} customer${_customers.length == 1 ? '' : 's'}.',
                  style: TextStyle(fontSize: 12, color: c.mutedForeground),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _empty() {
    final c = context.colors;
    final none = _customers.isEmpty;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 48),
      child: Column(
        children: [
          Icon(LucideIcons.users, size: 32, color: c.mutedForeground.withValues(alpha: 0.5)),
          const SizedBox(height: 12),
          Text(none ? 'No customers yet' : 'No customers match your search',
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
          if (none) ...[
            const SizedBox(height: 4),
            Text(
              'Add your existing customers one by one, or import your whole list from an Excel file.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: c.mutedForeground),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.center,
              children: [
                Btn(label: 'Import Excel', icon: LucideIcons.fileDown, variant: BtnVariant.outline, onPressed: _openImport),
                Btn(label: 'Add customer', icon: LucideIcons.users, onPressed: _openAdd),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _customerCard(Customer cu) {
    final c = context.colors;
    final lastNote = cu.notes.isNotEmpty ? cu.notes.last.text : cu.note;
    final channel = Channel.values.where((ch) => ch.name == cu.channel).firstOrNull ?? Channel.whatsapp;

    return InkWell(
      onTap: () => _openEdit(cu),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const UserAvatar(size: 36),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(cu.customerName.isEmpty ? 'Unnamed' : cu.customerName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                      if (cu.company.isNotEmpty)
                        Text(cu.company,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                    ],
                  ),
                ),
                _SourceBadge(cu.source),
                const SizedBox(width: 4),
                IconButton(
                  tooltip: 'Open the chat',
                  onPressed: () => _openChat(cu),
                  icon: ChannelIcon(Channel.whatsapp, size: 17, color: c.mutedForeground),
                ),
                Btn.icon(icon: LucideIcons.squarePen, tooltip: 'Edit', onPressed: () => _openEdit(cu)),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(cu.customerId,
                          style: const TextStyle(
                              fontSize: 14, fontWeight: FontWeight.w500, fontFeatures: [FontFeature.tabularFigures()])),
                      if (cu.email.isNotEmpty)
                        Text(cu.email,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                ChannelIcon(channel, size: 18, color: c.mutedForeground),
                const SizedBox(width: 6),
                Text(cu.channel[0].toUpperCase() + cu.channel.substring(1),
                    style: TextStyle(fontSize: 12, color: c.mutedForeground)),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(lastNote.isEmpty ? '—' : lastNote,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                      if (cu.notes.isNotEmpty)
                        Text('${cu.notes.length} note${cu.notes.length == 1 ? '' : 's'}',
                            style: TextStyle(fontSize: 10, color: c.mutedForeground)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(formatRelative(cu.createdAt), style: TextStyle(fontSize: 12, color: c.mutedForeground)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// SOURCE_STYLE pills: slate for added, muted for imported, emerald for won.
class _SourceBadge extends StatelessWidget {
  const _SourceBadge(this.source);
  final String source;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final (Color border, Color bg, Color fg) = switch (source) {
      'won' => dark
          ? (const Color(0xFF064E3B), const Color(0x66022C22), const Color(0xFF6EE7B7))
          : (const Color(0xFFA7F3D0), const Color(0xFFECFDF5), const Color(0xFF047857)),
      'import' => (c.border, c.muted.withValues(alpha: 0.4), c.mutedForeground),
      _ => dark
          ? (const Color(0xFF334155), const Color(0x660F172A), const Color(0xFFCBD5E1))
          : (const Color(0xFFE2E8F0), const Color(0xFFF8FAFC), const Color(0xFF475569)),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(sourceLabel[source] ?? source,
          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: fg)),
    );
  }
}

/// The bordered All / Added / Imported / Won switcher.
class _SourceTabs extends StatelessWidget {
  const _SourceTabs({required this.value, required this.labels, required this.onChanged});
  final String value;
  final Map<String, String> labels;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(Radii.lg),
          border: Border.all(color: c.border),
        ),
        child: Row(
          children: [
            for (final s in _sources) ...[
              if (s != 'all') const SizedBox(width: 4),
              InkWell(
                onTap: () => onChanged(s),
                borderRadius: BorderRadius.circular(Radii.md),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: value == s ? c.primary.withValues(alpha: 0.1) : null,
                    borderRadius: BorderRadius.circular(Radii.md),
                  ),
                  child: Text(
                    labels[s]!,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: value == s ? c.primary : c.mutedForeground,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
