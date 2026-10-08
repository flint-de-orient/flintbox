import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import '../widgets/platform_widgets.dart';

// pages/AdminTemplates.tsx — templates clients submitted for WhatsApp approval.
// The web opens a request out in place; on a phone it opens its own screen
// (/template-requests/:id, TemplateRequestScreen).
class AdminTemplatesScreen extends ConsumerStatefulWidget {
  const AdminTemplatesScreen({super.key});

  @override
  ConsumerState<AdminTemplatesScreen> createState() => _AdminTemplatesScreenState();
}

class _AdminTemplatesScreenState extends ConsumerState<AdminTemplatesScreen> {
  String _query = '';
  String _filter = 'ALL'; // ALL | a status | DELETE_REQUESTED

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final value = ref.watch(templateQueueProvider);
    final queue = value.valueOrNull;
    final templates = queue?.templates ?? const <AdminTemplate>[];
    final counts = queue?.counts ?? const {};
    final loading = value.isLoading && !value.hasValue;
    final loadError = value.hasError ? '${value.error}' : '';

    final term = _query.trim().toLowerCase();
    final rows = templates.where((t) {
      if (_filter == 'DELETE_REQUESTED' && !t.deleteRequested) return false;
      if (_filter != 'ALL' && _filter != 'DELETE_REQUESTED' && t.status != _filter) return false;
      if (term.isEmpty) return true;
      return [t.name, t.body, t.clientName, t.clientSlug].any((v) => v.toLowerCase().contains(term));
    }).toList();

    final tabs = [
      ('ALL', 'All (${templates.length})'),
      ('SUBMITTED', 'New (${counts['SUBMITTED'] ?? 0})'),
      ('IN_PROGRESS', 'In progress (${counts['IN_PROGRESS'] ?? 0})'),
      ('APPROVED', 'Approved (${counts['APPROVED'] ?? 0})'),
      ('REJECTED', 'Needs changes (${counts['REJECTED'] ?? 0})'),
      ('DELETE_REQUESTED', 'Removal asked (${counts['DELETE_REQUESTED'] ?? 0})'),
    ];

    return PageBody(
      onRefresh: () => ref.read(templateQueueProvider.notifier).reload(),
      children: [
        // PageHeading's subtitle; the shell header already carries the title.
        Text('Templates your clients submitted for WhatsApp approval.',
            style: TextStyle(fontSize: 14, color: c.mutedForeground)),
        const SizedBox(height: 16),
        SearchField(hint: 'Search by template or client…', onChanged: (v) => setState(() => _query = v)),
        const SizedBox(height: 12),
        _FilterTabs(value: _filter, tabs: tabs, onChanged: (v) => setState(() => _filter = v)),
        const SizedBox(height: 16),
        if (loadError.isNotEmpty) ...[
          Row(
            children: [
              const Icon(LucideIcons.circleAlert, size: 16, color: Tw.red600),
              const SizedBox(width: 6),
              Expanded(
                child: Text(loadError,
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: Tw.red600)),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],
        if (loading)
          const Padding(padding: EdgeInsets.symmetric(vertical: 48), child: LoadingState())
        else if (rows.isEmpty)
          _EmptyQueue(title: templates.isEmpty ? 'No templates submitted yet' : 'Nothing matches this view')
        else
          Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: c.card,
              borderRadius: BorderRadius.circular(Radii.xl),
              border: Border.all(color: c.border),
              boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
            ),
            child: Column(
              children: [
                for (var i = 0; i < rows.length; i++) ...[
                  if (i > 0) Divider(height: 1, thickness: 1, color: c.border),
                  _RequestRow(t: rows[i], onTap: () => context.push('/template-requests/${rows[i].id}')),
                ],
              ],
            ),
          ),
      ],
    );
  }
}

// The bordered tab strip: active tab tinted with the primary colour.
class _FilterTabs extends StatelessWidget {
  const _FilterTabs({required this.value, required this.tabs, required this.onChanged});
  final String value;
  final List<(String, String)> tabs;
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
            for (final (v, label) in tabs)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: Material(
                  color: v == value ? c.primary.withValues(alpha: 0.1) : Colors.transparent,
                  borderRadius: BorderRadius.circular(Radii.md),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(Radii.md),
                    onTap: () => onChanged(v),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      child: Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: v == value ? c.primary : c.mutedForeground,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _EmptyQueue extends StatelessWidget {
  const _EmptyQueue({required this.title});
  final String title;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 64, horizontal: 16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: Column(
        children: [
          Icon(LucideIcons.clock, size: 32, color: c.mutedForeground.withValues(alpha: 0.5)),
          const SizedBox(height: 12),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
          const SizedBox(height: 4),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 384),
            child: Text(
              'When a client creates a template in their panel, it arrives here for verification.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: c.mutedForeground),
            ),
          ),
        ],
      ),
    );
  }
}

/// One line per request: name and status, then client, category, image,
/// removal flag and when it last changed.
class _RequestRow extends StatelessWidget {
  const _RequestRow({required this.t, required this.onTap});
  final AdminTemplate t;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final meta = TextStyle(fontSize: 11, color: c.mutedForeground);
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          t.name,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, fontFamily: 'monospace'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      StatusBadge(status: t.status),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(LucideIcons.building2, size: 13, color: c.mutedForeground),
                          const SizedBox(width: 6),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 160),
                            child: Text(t.clientName,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
                          ),
                        ],
                      ),
                      if (templateCategoryLabels[t.category] != null)
                        Text(templateCategoryLabels[t.category]!.toUpperCase(),
                            style: meta.copyWith(letterSpacing: 0.3)),
                      if (t.headerFormat == 'IMAGE') Icon(LucideIcons.image, size: 13, color: c.mutedForeground),
                      if (t.deleteRequested) const RemovalBadge(),
                      Text(formatRelative(t.updatedAt), style: meta),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Icon(LucideIcons.chevronRight, size: 15, color: c.mutedForeground),
          ],
        ),
      ),
    );
  }
}

/// STATUS_LABEL in STATUS_STYLE colours.
class StatusBadge extends StatelessWidget {
  const StatusBadge({super.key, required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final (bg, fg, border) =
        statusStyle(status, isDark(context), muted: c.muted, mutedFg: c.mutedForeground, border: c.border);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(statusLabel[status] ?? status,
          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: fg)),
    );
  }
}

/// The amber "Removal asked" pill.
class RemovalBadge extends StatelessWidget {
  const RemovalBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final dark = isDark(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: dark ? Tw.amber950.withValues(alpha: 0.4) : Tw.amber50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: dark ? Tw.amber900 : Tw.amber200),
      ),
      child: Text(
        'Removal asked',
        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: dark ? Tw.amber300 : Tw.amber800),
      ),
    );
  }
}
