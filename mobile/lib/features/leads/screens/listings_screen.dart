import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../data/projects.dart';
import '../widgets/leads_widgets.dart';

// LeadsBox.tsx › UnitListingsBox — the unit inventory property tenants see on
// /leads ("Listings"). Two sources share one list:
//   • /unit-status — the seeded flats and plots (per-project collections),
//     edited in place with the pencil;
//   • /projects    — projects the client added here, edited in the project
//     editor (ProjectDialog on the web).
// The desktop table becomes one card per unit with the same fields.

const _singleTower = '—';

String _str(Object? v) {
  if (v == null) return '';
  if (v is double && v == v.roundToDouble()) return v.toInt().toString();
  return '$v';
}

String _show(Object? v, [String suffix = '']) {
  final s = _str(v);
  return s.isEmpty ? '—' : '$s$suffix';
}

// The Floor field already shows the floor, so drop the "(Floor N)" suffix.
String _shortUnit(String unit) => unit.replaceFirst(RegExp(r'\s*\(Floor\s*\d+\)$', caseSensitive: false), '');

/// One row of the inventory, from either source.
class _Row {
  const _Row({
    required this.id,
    required this.project,
    required this.projectName,
    required this.block,
    required this.floor,
    required this.unit,
    required this.type,
    required this.sold,
    required this.carpet,
    required this.builtUp,
    required this.plotArea,
    required this.facing,
    required this.price,
    this.projectId,
    this.unitId,
  });

  final String id, project, projectName, block, unit, type, carpet, builtUp, plotArea, facing, price;
  final Object? floor;
  final bool sold;
  // Set on rows from the `projects` collection.
  final String? projectId, unitId;
  bool get fromProject => projectId != null;

  factory _Row.legacy(Map<String, dynamic> u) => _Row(
        id: '${u['_id']}',
        project: _str(u['project']),
        projectName: _str(u['project_name']),
        block: _str(u['block']),
        floor: u['floor'],
        unit: _str(u['unit']),
        type: _str(u['type']),
        sold: u['sold'] == true,
        carpet: _show(u['carpet']),
        builtUp: _show(u['super_builtup']),
        plotArea: _show(u['plot_area_decimal'], ' dec'),
        facing: _show(u['facing']),
        price: _show(u['price']),
      );

  // Project units reshaped like the older rows, so one list shows both.
  factory _Row.fromProject(Project p, ProjectUnit u) => _Row(
        id: '${p.projectId}:${u.id}',
        project: p.projectId,
        projectName: p.name,
        block: u.block.isEmpty ? _singleTower : u.block,
        floor: u.floor,
        unit: u.unitNo,
        type: u.type,
        sold: u.sold,
        carpet: _show(u.carpetArea),
        builtUp: _show(u.builtupArea),
        plotArea: _show(u.plotArea),
        facing: _show(u.facing),
        price: _show(formatPrice(u.price)),
        projectId: p.projectId,
        unitId: u.id,
      );

  /// "Aponjon · Block A · 402" — the confirm dialogs' context line.
  String context({bool short = true}) =>
      '$projectName${block != _singleTower ? ' · Block $block' : ''} · ${short ? _shortUnit(unit) : unit}';
}

class ListingsScreen extends ConsumerStatefulWidget {
  const ListingsScreen({super.key});

  @override
  ConsumerState<ListingsScreen> createState() => _ListingsScreenState();
}

class _ListingsScreenState extends ConsumerState<ListingsScreen> {
  List<Map<String, dynamic>> _units = [];
  bool _loading = true;
  bool _projectsEnabled = true;

  String _project = 'all';
  String _block = 'all';
  String _unitType = 'all';

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  Future<void> _loadAll() => Future.wait([_loadUnits(), _loadProjects()]);

  Future<void> _loadUnits() async {
    try {
      final res = await ref.read(apiProvider).dio.get('/unit-status');
      final list = res.data is List ? res.data as List : const [];
      if (mounted) setState(() => _units = [for (final u in list) if (u is Map<String, dynamic>) u]);
    } catch (_) {
      if (mounted) showToast(context, "Couldn't load listings", error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadProjects() async {
    try {
      final list = await ProjectsApi(ref.read(apiProvider).dio).list();
      if (!mounted) return;
      ref.read(projectsStoreProvider.notifier).setAll(list);
    } on ApiError catch (e) {
      if (!mounted) return;
      // 403 = not a real-estate client: hide the feature rather than complain.
      if (e.status == 403) {
        setState(() => _projectsEnabled = false);
      } else {
        showToast(context, "Couldn't load your projects", error: true);
      }
    }
  }

  void _openProject(Project? p, {String tab = 'details', String? focusUnitId}) {
    if (p == null) {
      context.push('/leads/projects/new');
      return;
    }
    final q = {'tab': tab, if (focusUnitId != null) 'unit': focusUnitId};
    context.push(Uri(path: '/leads/projects/${p.projectId}', queryParameters: q).toString());
  }

  // Persist any field change for one unit (optimistic, reverts on failure).
  Future<void> _patchUnit(String id, Map<String, dynamic> updates) async {
    final snapshot = _units;
    setState(() => _units = [for (final x in _units) x['_id'] == id ? {...x, ...updates} : x]);
    try {
      final res = await ref.read(apiProvider).dio.patch('/unit-status/$id', data: updates);
      // Adopt the server's normalised document (numbers coerced, etc.).
      final data = res.data is Map ? (res.data as Map)['data'] : null;
      if (data is Map<String, dynamic> && mounted) {
        setState(() => _units = [for (final x in _units) x['_id'] == id ? {...x, ...data} : x]);
      }
    } catch (e) {
      if (!mounted) return;
      // The server's { error }, else "Update failed"; no answer at all → "Couldn't save change".
      final err = apiErrorOf(e);
      final msg = err.status == null
          ? "Couldn't save change"
          : (err.message.startsWith('Request failed') ? 'Update failed' : err.message);
      showToast(context, msg, error: true);
      setState(() => _units = snapshot);
    }
  }

  // Project units save through /projects (optimistic, reverts on failure).
  Future<void> _setProjectUnitSold(_Row r, bool sold) async {
    final store = ref.read(projectsStoreProvider.notifier);
    final snapshot = ref.read(projectsStoreProvider);
    final status = sold ? UnitStatus.sold : UnitStatus.available;
    store.setAll([
      for (final p in snapshot) p.projectId == r.projectId ? p.withUnitStatus(r.unitId!, status) : p,
    ]);
    try {
      store.upsert(await ProjectsApi(ref.read(apiProvider).dio)
          .updateUnit(r.projectId!, r.unitId!, {'status': status.name}));
    } on ApiError catch (e) {
      if (!mounted) return;
      showToast(context, e.message.isEmpty ? "Couldn't save change" : e.message, error: true);
      store.setAll(snapshot);
    }
  }

  Future<void> _confirmStatus(_Row r) async {
    final ok = await confirmYesNo(
      context,
      title: r.sold ? 'Are you sure to change to Available?' : 'Are you sure to change to SOLD?',
      message: r.context(short: false),
    );
    if (!ok) return;
    r.fromProject ? _setProjectUnitSold(r, !r.sold) : _patchUnit(r.id, {'sold': !r.sold});
  }

  // Pencil → edit sheet → Save → confirm.
  Future<void> _startEdit(_Row r) async {
    // Project units are edited in their project's editor, next to the others.
    if (r.fromProject) {
      final p = ref.read(projectsStoreProvider).where((x) => x.projectId == r.projectId).firstOrNull;
      if (p != null) _openProject(p, tab: 'units', focusUnitId: r.unitId);
      return;
    }
    final raw = _units.where((u) => u['_id'] == r.id).firstOrNull;
    if (raw == null) return;
    final draft = await showAppSheet<Map<String, String>>(
      context,
      title: 'Edit listing',
      description: r.context(),
      builder: (_) => _EditListingForm(row: raw, contextLine: r.context()),
    );
    if (draft == null) return;
    num? n(String v) => v.trim().isEmpty ? null : num.tryParse(v.trim());
    _patchUnit(r.id, {
      'project_name': draft['project_name']!.trim(),
      'block': draft['block']!.trim(),
      'floor': n(draft['floor']!),
      'unit': draft['unit']!.trim(),
      'type': draft['type']!.trim(),
      'carpet': draft['carpet']!.trim(),
      'super_builtup': draft['super_builtup']!.trim(),
      'plot_area_decimal': n(draft['plot_area_decimal']!),
      'facing': draft['facing']!.trim(),
      'price': draft['price']!.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final projectDocs = ref.watch(projectsStoreProvider);

    final projectRows = [
      for (final p in projectDocs)
        for (final u in [...p.units]..sort(compareUnits)) _Row.fromProject(p, u),
    ];
    final inventory = [for (final u in _units) _Row.legacy(u), ...projectRows];

    // Dropdown options are derived from the data itself.
    final projectOptions = <String, String>{};
    for (final u in inventory) {
      projectOptions[u.project] = u.projectName.isNotEmpty ? u.projectName : u.project;
    }
    final scoped = _project == 'all' ? inventory : inventory.where((u) => u.project == _project).toList();
    List<String> uniq(Iterable<String> xs) => xs.where((x) => x.isNotEmpty).toSet().toList()..sort();
    final blockOptions = uniq(scoped.map((u) => u.block)).where((b) => b != _singleTower).toList();
    final typeOptions = uniq(scoped.map((u) => u.type));

    final rows = scoped
        .where((u) => (_block == 'all' || u.block == _block) && (_unitType == 'all' || u.type == _unitType))
        .toList();
    final soldCount = rows.where((r) => r.sold).length;

    Widget select(String label, String value, List<(String, String)> opts, ValueChanged<String>? onChanged) =>
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.mutedForeground)),
            const SizedBox(height: 6),
            Opacity(
              opacity: onChanged == null ? 0.6 : 1,
              child: AppSelect<String>(
                value: value,
                hint: 'All',
                items: [('all', 'All'), ...opts],
                onChanged: onChanged == null ? null : (v) => onChanged(v ?? 'all'),
              ),
            ),
          ],
        );

    return RefreshIndicator(
      color: Brand.secondary,
      onRefresh: _loadAll,
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
            sliver: SliverList.list(children: [
              Text('Filter listings by project, block and unit type. Use the pencil icon to edit a row.',
                  style: TextStyle(fontSize: 14, color: c.mutedForeground)),
              if (_projectsEnabled) ...[
                const SizedBox(height: 16),
                Align(
                  alignment: Alignment.centerRight,
                  child: Btn(label: 'Add project', icon: LucideIcons.filePlus, onPressed: () => _openProject(null)),
                ),
              ],
              if (_projectsEnabled && projectDocs.isNotEmpty) ...[
                const SizedBox(height: 24),
                const Text('Your projects', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                SizedBox(
                  height: 168,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: projectDocs.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 12),
                    itemBuilder: (_, i) => _ProjectCard(
                      project: projectDocs[i],
                      onEdit: () => _openProject(projectDocs[i]),
                      onUnits: () => _openProject(projectDocs[i], tab: 'units'),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 24),
              // Three dependent dropdowns.
              select('Project', _project, [for (final e in projectOptions.entries) (e.key, e.value)], (v) {
                setState(() {
                  _project = v;
                  _block = 'all';
                  _unitType = 'all';
                });
              }),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: select('Block', _block, [for (final b in blockOptions) (b, b)],
                        blockOptions.isEmpty ? null : (v) => setState(() => _block = v)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: select('Unit type', _unitType, [for (final t in typeOptions) (t, t)],
                        (v) => setState(() => _unitType = v)),
                  ),
                ],
              ),
              const SizedBox(height: 24),
              _loading
                  ? Text('Loading listings…', style: TextStyle(fontSize: 14, color: c.mutedForeground))
                  : SoldSummary(
                      total: rows.length,
                      sold: soldCount,
                      noun: (n) => '${n == 1 ? 'unit' : 'units'} match your selection',
                    ),
              const SizedBox(height: 8),
              if (!_loading && rows.isEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 12),
                  decoration: BoxDecoration(
                    color: c.card,
                    borderRadius: BorderRadius.circular(Radii.lg),
                    border: Border.all(color: c.border),
                  ),
                  child: Text('No units match the selected filters.',
                      textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                ),
            ]),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            sliver: SliverList.separated(
              itemCount: rows.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (_, i) => _UnitCard(
                row: rows[i],
                onEdit: () => _startEdit(rows[i]),
                onStatus: () => _confirmStatus(rows[i]),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ProjectCard extends StatelessWidget {
  const _ProjectCard({required this.project, required this.onEdit, required this.onUnits});
  final Project project;
  final VoidCallback onEdit, onUnits;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cover = project.images.firstOrNull;
    Widget action(IconData icon, String label, VoidCallback onTap) => Expanded(
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(Radii.sm),
              child: Container(
                height: 30,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(Radii.sm),
                  border: Border.all(color: c.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(icon, size: 13),
                    const SizedBox(width: 4),
                    Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500)),
                  ],
                ),
              ),
            ),
          ),
        );

    return Container(
      width: 168,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            height: 84,
            color: c.muted,
            child: cover != null
                ? Image.network(fileUrl(cover), fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox())
                : Icon(LucideIcons.building2, size: 22, color: c.mutedForeground.withValues(alpha: 0.6)),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(project.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, height: 1.2)),
                  const SizedBox(height: 2),
                  Text(
                    project.reraNumber.isNotEmpty ? 'RERA ${project.reraNumber}' : project.projectId,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      color: c.mutedForeground,
                      fontFamily: project.reraNumber.isEmpty ? 'monospace' : null,
                    ),
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
            child: Row(
              children: [
                action(LucideIcons.squarePen, 'Edit', onEdit),
                const SizedBox(width: 6),
                action(LucideIcons.houses, 'Units', onUnits),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _UnitCard extends StatelessWidget {
  const _UnitCard({required this.row, required this.onEdit, required this.onStatus});
  final _Row row;
  final VoidCallback onEdit, onStatus;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = isDark(context);
    final meta = [
      if (row.block != _singleTower && row.block.isNotEmpty) 'Block ${row.block}',
      'Floor ${_show(row.floor)}',
      _shortUnit(row.unit),
      if (row.type.isNotEmpty) row.type,
    ].join(' · ');

    Widget fact(String label, String value) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label.toUpperCase(),
                style: TextStyle(
                    fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: c.foreground.withValues(alpha: 0.8))),
            const SizedBox(height: 2),
            Text(value, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          ],
        );

    return Container(
      padding: const EdgeInsets.fromLTRB(4, 8, 12, 12),
      decoration: BoxDecoration(
        color: row.sold
            ? Color.alphaBlend(
                dark ? Tw.red950.withValues(alpha: 0.2) : Tw.red50.withValues(alpha: 0.6), c.card)
            : c.card,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              IconButton(
                tooltip: 'Edit this row',
                visualDensity: VisualDensity.compact,
                onPressed: onEdit,
                icon: Icon(LucideIcons.squarePen, size: 16, color: c.mutedForeground),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(row.projectName, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, height: 1.2)),
                    const SizedBox(height: 2),
                    Text(meta, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusPill(sold: row.sold, onTap: onStatus),
            ],
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.only(left: 12),
            child: LayoutBuilder(builder: (_, box) {
              final w = (box.maxWidth - 24) / 3;
              return Wrap(
                spacing: 12,
                runSpacing: 10,
                children: [
                  for (final (l, v) in [
                    ('Carpet', row.carpet),
                    ('Built-up', row.builtUp),
                    ('Plot area', row.plotArea),
                    ('Facing', row.facing),
                    ('Price', row.price),
                  ])
                    SizedBox(width: w, child: fact(l, v)),
                ],
              );
            }),
          ),
        ],
      ),
    );
  }
}

/// The "Edit listing" modal for a /unit-status row. Pops the draft once the
/// change is confirmed ("Are you sure to change this data?").
class _EditListingForm extends StatefulWidget {
  const _EditListingForm({required this.row, required this.contextLine});
  final Map<String, dynamic> row;
  final String contextLine;

  @override
  State<_EditListingForm> createState() => _EditListingFormState();
}

class _EditListingFormState extends State<_EditListingForm> {
  static const _fields = [
    ('Project name', 'project_name', false),
    ('Block', 'block', false),
    ('Floor', 'floor', true),
    ('Unit', 'unit', false),
    ('Type', 'type', false),
    ('Facing', 'facing', false),
    ('Carpet (sq.ft)', 'carpet', false),
    ('Super built-up', 'super_builtup', false),
    ('Plot area (dec)', 'plot_area_decimal', true),
    ('Price', 'price', false),
  ];

  late final Map<String, TextEditingController> _ctl = {
    for (final f in _fields) f.$2: TextEditingController(text: _str(widget.row[f.$2])),
  };

  @override
  void dispose() {
    for (final c in _ctl.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final ok = await confirmYesNo(context, title: 'Are you sure to change this data?', message: widget.contextLine);
    if (ok && mounted) Navigator.of(context).pop({for (final e in _ctl.entries) e.key: e.value.text});
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
            child: TwoColumn(
              children: [
                for (final f in _fields)
                  MiniField(
                    label: f.$1,
                    child: CompactInput(
                      controller: _ctl[f.$2]!,
                      numeric: f.$3,
                      onSubmitted: f.$2 == 'price' ? _save : null,
                    ),
                  ),
              ],
            ),
          ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              Btn(label: 'Cancel', variant: BtnVariant.outline, onPressed: () => Navigator.of(context).pop()),
              const SizedBox(width: 8),
              Btn(label: 'Save', icon: LucideIcons.check, onPressed: _save),
            ],
          ),
        ),
      ],
    );
  }
}
