import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../data/projects.dart';
import '../widgets/leads_widgets.dart';

// components/listings/ProjectDialog.tsx as a full screen: create a project,
// edit its details and files, and add / edit its units. The web dialog's
// footer (Cancel/Done + Save) stays pinned at the bottom.

const _typeSuggestions = ['1BHK', '2BHK', '3BHK', '4BHK', 'Studio', 'Duplex', 'Villa', 'Plot', 'Shop', 'Office'];
const _facingSuggestions = [
  'North', 'South', 'East', 'West', 'North-East', 'North-West', 'South-East', 'South-West',
];

class ProjectEditorScreen extends ConsumerStatefulWidget {
  const ProjectEditorScreen({super.key, this.projectId, this.initialTab = 'details', this.focusUnitId});

  /// null → create a new project.
  final String? projectId;
  final String initialTab;

  /// Open straight into editing this unit.
  final String? focusUnitId;

  @override
  ConsumerState<ProjectEditorScreen> createState() => _ProjectEditorScreenState();
}

class _ProjectEditorScreenState extends ConsumerState<ProjectEditorScreen> {
  Project? _current;
  bool _resolving = false;
  String _tab = 'details';

  // ── Details state ──
  final _name = TextEditingController();
  final _rera = TextEditingController();
  List<PlatformFile> _newImages = [];
  List<String> _removed = []; // urls of saved files to drop
  Map<DocField, PlatformFile> _newDocs = {};
  bool _savingDetails = false;
  String _detailsError = '';

  // ── Unit state ──
  String? _editingUnitId;
  final Map<String, TextEditingController> _unit = {
    for (final f in unitFields)
      if (f != 'status') f: TextEditingController(),
  };
  String _unitStatus = 'available';
  bool _savingUnit = false;
  String _unitError = '';
  final _unitNoFocus = FocusNode();
  final _scroll = ScrollController();

  ProjectsApi get _api => ProjectsApi(ref.read(apiProvider).dio);
  bool get _busy => _savingDetails || _savingUnit;

  @override
  void initState() {
    super.initState();
    for (final c in [_name, _rera]) {
      c.addListener(() => setState(() {}));
    }
    final id = widget.projectId;
    if (id == null) return;
    final p = ref.read(projectsStoreProvider).where((x) => x.projectId == id).firstOrNull;
    if (p != null) {
      _adoptInitial(p);
    } else {
      // Opened without the Listings screen's copy (e.g. a deep link): fetch it.
      _resolving = true;
      _api.list().then((list) {
        if (!mounted) return;
        ref.read(projectsStoreProvider.notifier).setAll(list);
        final found = list.where((x) => x.projectId == id).firstOrNull;
        setState(() {
          if (found != null) _adoptInitial(found);
          _resolving = false;
        });
      }).catchError((Object e) {
        if (mounted) setState(() => _resolving = false);
      });
    }
  }

  void _adoptInitial(Project p) {
    _current = p;
    _name.text = p.name;
    _rera.text = p.reraNumber;
    _tab = widget.initialTab == 'units' ? 'units' : 'details';
    final focus = p.units.where((u) => u.id == widget.focusUnitId).firstOrNull;
    if (focus != null) _fillUnit(focus);
  }

  @override
  void dispose() {
    _name.dispose();
    _rera.dispose();
    for (final c in _unit.values) {
      c.dispose();
    }
    _unitNoFocus.dispose();
    _scroll.dispose();
    super.dispose();
  }

  List<ProjectFile> get _keptImages => (_current?.images ?? []).where((i) => !_removed.contains(i.url)).toList();
  int get _imageRoom => maxImages - _keptImages.length - _newImages.length;

  bool get _detailsDirty =>
      _name.text.trim() != (_current?.name ?? '') ||
      _rera.text.trim() != (_current?.reraNumber ?? '') ||
      _newImages.isNotEmpty ||
      _removed.isNotEmpty ||
      _newDocs.isNotEmpty;

  Future<bool> _confirmDiscard() async {
    if (_busy) return false;
    if (!_detailsDirty) return true;
    return confirmDialog(
      context,
      title: 'Unsaved changes',
      message: 'You have unsaved project details. Close without saving?',
      confirmLabel: 'Close',
      destructive: true,
    );
  }

  Future<void> _requestClose() async {
    if (await _confirmDiscard() && mounted) context.pop();
  }

  void _adopt(Project saved) {
    setState(() => _current = saved);
    ref.read(projectsStoreProvider.notifier).upsert(saved);
  }

  // ── Files ──
  Future<void> _pickImages() async {
    final res = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: extensionsFor(images: true),
      allowMultiple: true,
    );
    if (res == null || !mounted) return;
    final valid = <PlatformFile>[];
    for (final f in res.files) {
      final problem = checkFile(f, images: true, label: 'Project image');
      if (problem != null) {
        showToast(context, problem, error: true);
      } else {
        valid.add(f);
      }
    }
    final room = _imageRoom < 0 ? 0 : _imageRoom;
    if (valid.length > _imageRoom) {
      showToast(context, 'A project can have $maxImages images — ${valid.length - room} not added', error: true);
    }
    final take = valid.take(room).toList();
    if (take.isNotEmpty) setState(() => _newImages = [..._newImages, ...take]);
  }

  Future<void> _pickDoc(DocField field) async {
    final res = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: extensionsFor(images: false));
    final file = res?.files.firstOrNull;
    if (file == null || !mounted) return;
    final problem = checkFile(file, images: false, label: field.label);
    if (problem != null) return showToast(context, problem, error: true);
    setState(() => _newDocs = {..._newDocs, field: file});
  }

  void _undoDoc(DocField f) => setState(() => _newDocs = {..._newDocs}..remove(f));

  void _toggleRemoved(String url) => setState(
      () => _removed = _removed.contains(url) ? _removed.where((x) => x != url).toList() : [..._removed, url]);

  // ── Save details ──
  Future<void> _saveDetails() async {
    FocusScope.of(context).unfocus();
    setState(() => _detailsError = '');
    if (_name.text.trim().isEmpty) return setState(() => _detailsError = 'Project name is required.');
    if (_current != null && !_detailsDirty) return showToast(context, 'No changes to save');
    // Restoring a removed image could push the total over the cap.
    if (_imageRoom < 0) return setState(() => _detailsError = 'A project can have at most $maxImages images.');

    setState(() => _savingDetails = true);
    try {
      final form = FormData();
      form.fields
        ..add(MapEntry('name', _name.text.trim()))
        ..add(MapEntry('rera_number', _rera.text.trim()));
      if (_removed.isNotEmpty) form.fields.add(MapEntry('remove', jsonEncode(_removed)));
      for (final f in _newImages) {
        form.files.add(MapEntry('images', await multipartOf(f)));
      }
      for (final d in DocField.values) {
        final f = _newDocs[d];
        if (f != null) form.files.add(MapEntry(d.key, await multipartOf(f)));
      }

      final wasNew = _current == null;
      final saved = wasNew ? await _api.create(form) : await _api.update(_current!.projectId, form);
      if (!mounted) return;
      _adopt(saved);
      setState(() {
        _name.text = saved.name;
        _rera.text = saved.reraNumber;
        _newImages = [];
        _removed = [];
        _newDocs = {};
      });
      if (wasNew) {
        showToast(context, '${saved.name} created — now add its units');
        setState(() => _tab = 'units');
        Future.delayed(const Duration(milliseconds: 60), () => _unitNoFocus.requestFocus());
      } else {
        showToast(context, 'Project details saved');
      }
    } on ApiError catch (e) {
      if (mounted) setState(() => _detailsError = e.message);
    } catch (_) {
      if (mounted) setState(() => _detailsError = 'Something went wrong');
    } finally {
      if (mounted) setState(() => _savingDetails = false);
    }
  }

  // ── Units ──
  Map<String, String> get _unitDraft => {
        for (final e in _unit.entries) e.key: e.value.text,
        'status': _unitStatus,
      };

  void _fillUnit(ProjectUnit u) {
    final d = draftFromUnit(u);
    _editingUnitId = u.id;
    for (final e in _unit.entries) {
      e.value.text = d[e.key] ?? '';
    }
    _unitStatus = d['status']!;
    _unitError = '';
  }

  void _startUnitEdit(String unitId) {
    final u = _current?.units.where((x) => x.id == unitId).firstOrNull;
    if (u == null) return;
    setState(() => _fillUnit(u));
    // The form sits above the list: bring it into view.
    _scroll.animateTo(0, duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    Future.delayed(const Duration(milliseconds: 30), () => _unitNoFocus.requestFocus());
  }

  void _cancelUnitEdit() => setState(() {
        _editingUnitId = null;
        for (final c in _unit.values) {
          c.clear();
        }
        _unitStatus = 'available';
        _unitError = '';
      });

  Future<void> _submitUnit() async {
    final cur = _current;
    if (cur == null || _savingUnit) return;
    setState(() => _unitError = '');
    if (_unit['unit_no']!.text.trim().isEmpty) {
      _unitNoFocus.requestFocus();
      return setState(() => _unitError = 'Unit no is required.');
    }
    final label = unitLabel(_unit['block']!.text.trim(), _unit['unit_no']!.text.trim());
    setState(() => _savingUnit = true);
    try {
      if (_editingUnitId != null) {
        _adopt(await _api.updateUnit(cur.projectId, _editingUnitId!, _unitDraft));
        if (!mounted) return;
        showToast(context, 'Unit $label updated');
        _cancelUnitEdit();
      } else {
        _adopt(await _api.addUnit(cur.projectId, _unitDraft));
        if (!mounted) return;
        showToast(context, 'Unit $label added');
        // Keep block / floor / type / facing etc. — the next unit is usually a
        // neighbour — and clear only the unit number.
        _unit['unit_no']!.clear();
        _unitNoFocus.requestFocus();
      }
    } on ApiError catch (e) {
      if (mounted) setState(() => _unitError = e.message);
    } finally {
      if (mounted) setState(() => _savingUnit = false);
    }
  }

  // ── Build ──
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cur = _current;
    final title = cur != null ? cur.name : 'Add project';

    return PopScope(
      canPop: !_busy && !_detailsDirty,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _requestClose();
      },
      child: Scaffold(
        backgroundColor: c.card,
        body: SafeArea(
          child: _resolving
              ? const LoadingState()
              : Column(
                  children: [
                    _header(title, cur),
                    Expanded(
                      child: SingleChildScrollView(
                        controller: _scroll,
                        padding: const EdgeInsets.fromLTRB(16, 20, 16, 24),
                        child: _tab == 'details' ? _details() : (cur != null ? _units(cur) : const SizedBox()),
                      ),
                    ),
                    _footer(cur),
                  ],
                ),
        ),
      ),
    );
  }

  Widget _header(String title, Project? cur) {
    final c = context.colors;
    Widget tab(String t) {
      final disabled = t == 'units' && cur == null;
      final on = _tab == t;
      final label = t == 'details' ? 'Project details' : 'Units${cur != null ? ' (${cur.units.length})' : ''}';
      return Tooltip(
        message: disabled ? 'Save the project first' : '',
        child: GestureDetector(
          onTap: disabled ? null : () => setState(() => _tab = t),
          child: Opacity(
            opacity: disabled ? 0.5 : 1,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: on ? c.primary.withValues(alpha: 0.1) : Colors.transparent,
                borderRadius: BorderRadius.circular(Radii.sm),
              ),
              child: Text(label,
                  style: TextStyle(
                      fontSize: 14, fontWeight: FontWeight.w500, color: on ? c.primary : c.mutedForeground)),
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(4, 4, 16, 12),
      decoration: BoxDecoration(color: c.card, border: Border(bottom: BorderSide(color: c.border))),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          IconButton(
            tooltip: 'Back',
            icon: Icon(LucideIcons.arrowLeft, size: 20, color: c.foreground),
            onPressed: _requestClose,
          ),
          const SizedBox(width: 4),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, letterSpacing: -0.3)),
                  const SizedBox(height: 4),
                  if (cur != null)
                    Text.rich(
                      TextSpan(style: TextStyle(fontSize: 12, color: c.mutedForeground), children: [
                        TextSpan(text: cur.projectId, style: const TextStyle(fontFamily: 'monospace')),
                        if (cur.reraNumber.isNotEmpty) TextSpan(text: ' · RERA ${cur.reraNumber}'),
                        TextSpan(text: ' · ${cur.units.length} ${cur.units.length == 1 ? 'unit' : 'units'}'),
                      ]),
                    )
                  else
                    Text("Add the project's details and files, then add its units one by one.",
                        style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  const SizedBox(height: 8),
                  Row(children: [tab('details'), const SizedBox(width: 4), tab('units')]),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _footer(Project? cur) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      decoration: BoxDecoration(color: c.card, border: Border(top: BorderSide(color: c.border))),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Btn(
            label: _tab == 'units' ? 'Done' : 'Cancel',
            variant: BtnVariant.outline,
            onPressed: _busy ? null : _requestClose,
          ),
          if (_tab == 'details') ...[
            const SizedBox(width: 8),
            Flexible(
              child: Btn(
                label: _savingDetails ? 'Uploading…' : (cur != null ? 'Save details' : 'Create project'),
                icon: LucideIcons.save,
                loading: _savingDetails,
                onPressed: _savingDetails ? null : _saveDetails,
              ),
            ),
          ],
        ],
      ),
    );
  }

  // ── Details tab ──
  Widget _details() {
    final c = context.colors;
    final cur = _current;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        MiniField(
          label: 'Project name *',
          child: CompactInput(
            controller: _name,
            hint: 'e.g. Green Vista Phase 2',
            maxLength: 120,
            enabled: !_savingDetails,
          ),
        ),
        const SizedBox(height: 12),
        MiniField(
          label: 'RERA number',
          child: CompactInput(
            controller: _rera,
            hint: 'e.g. WBRERA/P/NOR/2024/001234',
            maxLength: 60,
            mono: true,
            enabled: !_savingDetails,
          ),
        ),
        const SizedBox(height: 20),

        Text('PROJECT IMAGES · UP TO $maxImages',
            style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: c.mutedForeground)),
        const SizedBox(height: 2),
        Text('${fileHint(images: true)} each', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
        const SizedBox(height: 8),
        LayoutBuilder(builder: (_, box) {
          final w = (box.maxWidth - 24) / 3;
          final h = w * 3 / 4;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final img in cur?.images ?? <ProjectFile>[]) SizedBox(width: w, height: h, child: _savedImage(img)),
              for (final (i, f) in _newImages.indexed) SizedBox(width: w, height: h, child: _newImage(i, f)),
              if (_imageRoom > 0) SizedBox(width: w, height: h, child: _addImageTile()),
            ],
          );
        }),
        const SizedBox(height: 20),

        Text('DOCUMENTS',
            style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.5, color: c.mutedForeground)),
        const SizedBox(height: 4),
        for (final d in DocField.values) ...[_docRow(d), const SizedBox(height: 8)],
        const SizedBox(height: 4),
        FormError(_detailsError),
      ],
    );
  }

  Widget _overlayBtn({required Widget child, required VoidCallback? onTap, required String tip}) => Tooltip(
        message: tip,
        child: GestureDetector(
          onTap: onTap,
          child: Opacity(
            opacity: onTap == null ? 0.5 : 1,
            child: Container(
              height: 28,
              constraints: const BoxConstraints(minWidth: 28),
              padding: const EdgeInsets.symmetric(horizontal: 6),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: context.colors.background.withValues(alpha: 0.9),
                borderRadius: BorderRadius.circular(Radii.sm),
                boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 2, offset: Offset(0, 1))],
              ),
              child: child,
            ),
          ),
        ),
      );

  Widget _savedImage(ProjectFile img) {
    final c = context.colors;
    final gone = _removed.contains(img.url);
    Widget pic = Image.network(fileUrl(img), fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox());
    if (gone) {
      pic = Opacity(
        opacity: 0.3,
        child: ColorFiltered(colorFilter: const ColorFilter.matrix(_grayscale), child: pic),
      );
    }
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.muted,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          pic,
          Positioned(
            right: 6,
            top: 6,
            child: _overlayBtn(
              tip: gone ? 'Keep this image' : 'Remove this image',
              onTap: _savingDetails || (gone && _imageRoom <= 0) ? null : () => _toggleRemoved(img.url),
              child: gone
                  ? const Row(mainAxisSize: MainAxisSize.min, children: [
                      Icon(LucideIcons.undo2, size: 12),
                      SizedBox(width: 4),
                      Text('Keep', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500)),
                    ])
                  : const Icon(LucideIcons.x, size: 14),
            ),
          ),
        ],
      ),
    );
  }

  Widget _newImage(int i, PlatformFile f) {
    final c = context.colors;
    final file = localFileOf(f);
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.muted,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.primary.withValues(alpha: 0.4), width: 2),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (file != null)
            Image.file(file, fit: BoxFit.cover)
          else if (f.bytes != null)
            Image.memory(f.bytes!, fit: BoxFit.cover),
          Positioned(
            left: 6,
            bottom: 6,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(color: c.primary, borderRadius: BorderRadius.circular(4)),
              child: Text('New',
                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.primaryForeground)),
            ),
          ),
          Positioned(
            right: 6,
            top: 6,
            child: _overlayBtn(
              tip: "Don't add this image",
              onTap: _savingDetails ? null : () => setState(() => _newImages = [..._newImages]..removeAt(i)),
              child: const Icon(LucideIcons.x, size: 14),
            ),
          ),
        ],
      ),
    );
  }

  Widget _addImageTile() {
    final c = context.colors;
    return GestureDetector(
      onTap: _savingDetails ? null : _pickImages,
      child: CustomPaint(
        painter: _DashedRRect(color: c.border, radius: Radii.md),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(LucideIcons.imagePlus, size: 20, color: c.mutedForeground),
              const SizedBox(height: 4),
              Text('Add image', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: c.mutedForeground)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _docRow(DocField field) {
    final c = context.colors;
    final saved = _current?.doc(field);
    final pending = _newDocs[field];
    final markedForRemoval = saved != null && _removed.contains(saved.url);
    final dis = _savingDetails;

    Widget ghost(IconData icon, String label, VoidCallback? onTap, {Color? fg}) => TextButton.icon(
          onPressed: dis ? null : onTap,
          style: TextButton.styleFrom(
            foregroundColor: fg ?? c.mutedForeground,
            minimumSize: const Size(0, 32),
            padding: const EdgeInsets.symmetric(horizontal: 10),
            textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.sm)),
          ),
          icon: Icon(icon, size: 14),
          label: Text(label),
        );

    final Widget sub;
    if (pending != null) {
      sub = Text('New: ${pending.name} · ${formatBytes(pending.size)}',
          maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 11, color: c.primary));
    } else if (saved != null) {
      sub = Text('${saved.name.isEmpty ? 'Uploaded file' : saved.name} · ${formatBytes(saved.size)}',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontSize: 11,
            color: c.mutedForeground,
            decoration: markedForRemoval ? TextDecoration.lineThrough : null,
          ));
    } else {
      sub = Text(fileHint(images: false), style: TextStyle(fontSize: 11, color: c.mutedForeground));
    }

    final actions = <Widget>[
      if (pending != null)
        ghost(LucideIcons.undo2, 'Undo', () => _undoDoc(field))
      else if (markedForRemoval)
        ghost(LucideIcons.undo2, 'Keep', () => _toggleRemoved(saved.url))
      else ...[
        if (saved != null)
          ghost(LucideIcons.externalLink, 'View',
              () => launchUrl(Uri.parse(fileUrl(saved)), mode: LaunchMode.externalApplication)),
        ghost(LucideIcons.upload, saved != null ? 'Replace' : 'Upload', () => _pickDoc(field)),
        if (saved != null) ghost(LucideIcons.trash2, 'Remove', () => _toggleRemoved(saved.url), fg: Tw.red600),
      ],
    ];

    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 6, 6),
      decoration: BoxDecoration(
        color: c.background,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.fileText, size: 16, color: c.mutedForeground),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(field.label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                    sub,
                  ],
                ),
              ),
            ],
          ),
          Align(alignment: Alignment.centerRight, child: Wrap(spacing: 2, children: actions)),
        ],
      ),
    );
  }

  // ── Units tab ──
  Widget _units(Project cur) {
    final c = context.colors;
    final sorted = [...cur.units]..sort(compareUnits);
    final soldCount = cur.units.where((u) => u.sold).length;
    final editing = _editingUnitId != null;

    Widget input(String label, String key, {bool numeric = false, String? hint, List<String>? suggestions}) =>
        MiniField(
          label: label,
          child: CompactInput(
            controller: _unit[key]!,
            focusNode: key == 'unit_no' ? _unitNoFocus : null,
            numeric: numeric,
            hint: hint,
            suggestions: suggestions,
            enabled: !_savingUnit,
            onSubmitted: _submitUnit,
          ),
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: c.muted.withValues(alpha: 0.3),
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: c.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                editing
                    ? 'Edit unit ${unitLabel(_unit['block']!.text, _unit['unit_no']!.text)}'
                    : 'Add a unit',
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 12),
              TwoColumn(children: [
                input('Unit no *', 'unit_no', hint: 'e.g. 402'),
                input('Block', 'block', hint: 'e.g. A'),
                input('Floor', 'floor', numeric: true, hint: 'e.g. 4'),
                input('Type', 'type', hint: 'e.g. 3BHK', suggestions: _typeSuggestions),
                input('Facing', 'facing', hint: 'e.g. East', suggestions: _facingSuggestions),
                input('Carpet (sq.ft)', 'carpet_area', numeric: true),
                input('Built-up (sq.ft)', 'builtup_area', numeric: true),
                input('Plot area', 'plot_area', hint: 'e.g. 3 katha'),
                input('Price (₹)', 'price', numeric: true, hint: 'e.g. 4500000'),
                MiniField(
                  label: 'Status',
                  child: AppSelect<String>(
                    value: _unitStatus,
                    items: const [('available', 'Available'), ('sold', 'Sold')],
                    onChanged: _savingUnit ? null : (v) => setState(() => _unitStatus = v ?? 'available'),
                  ),
                ),
              ]),
              const SizedBox(height: 12),
              FormError(_unitError),
              if (_unitError.isNotEmpty) const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  if (editing) ...[
                    Btn(
                      label: 'Cancel',
                      variant: BtnVariant.outline,
                      size: BtnSize.sm,
                      onPressed: _savingUnit ? null : _cancelUnitEdit,
                    ),
                    const SizedBox(width: 8),
                  ],
                  Btn(
                    label: editing ? 'Save unit' : 'Add unit',
                    icon: editing ? LucideIcons.check : LucideIcons.housePlus,
                    size: BtnSize.sm,
                    loading: _savingUnit,
                    onPressed: _savingUnit ? null : _submitUnit,
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        SoldSummary(total: cur.units.length, sold: soldCount, noun: (n) => n == 1 ? 'unit' : 'units'),
        const SizedBox(height: 8),
        if (sorted.isEmpty)
          CustomPaint(
            painter: _DashedRRect(color: c.border, radius: Radii.md),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
              child: Center(
                child: Text('No units yet. Add the first one above.',
                    textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
              ),
            ),
          )
        else
          Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.md),
              border: Border.all(color: c.border),
            ),
            child: Column(
              children: [
                for (final (i, u) in sorted.indexed) ...[
                  if (i > 0) Divider(height: 1, thickness: 1, color: c.border),
                  _unitRow(u),
                ],
              ],
            ),
          ),
      ],
    );
  }

  Widget _unitRow(ProjectUnit u) {
    final c = context.colors;
    String dash(Object? v) => v == null || '$v'.isEmpty ? '—' : '$v';
    final facts = [
      if (u.block.isNotEmpty) 'Block ${u.block}',
      'Floor ${dash(u.floor)}',
      if (u.type.isNotEmpty) u.type,
      if (u.facing.isNotEmpty) u.facing,
    ].join(' · ');
    final areas = [
      'Carpet ${dash(u.carpetArea)}',
      'Built-up ${dash(u.builtupArea)}',
      'Plot ${dash(u.plotArea)}',
    ].join(' · ');

    return Container(
      color: _editingUnitId == u.id ? c.primary.withValues(alpha: 0.05) : null,
      padding: const EdgeInsets.fromLTRB(12, 10, 4, 10),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(u.unitNo,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    ),
                    const SizedBox(width: 8),
                    Text(u.sold ? 'Sold' : 'Available',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: u.sold ? Tw.red600 : Tw.emerald600)),
                  ],
                ),
                const SizedBox(height: 2),
                Text(facts, style: TextStyle(fontSize: 12, color: c.foreground)),
                Text(areas, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                Text(formatPrice(u.price).isEmpty ? '—' : formatPrice(u.price),
                    style: TextStyle(fontSize: 12, color: c.mutedForeground)),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Edit unit ${unitLabel(u.block, u.unitNo)}',
            onPressed: _savingUnit ? null : () => _startUnitEdit(u.id),
            icon: Icon(LucideIcons.squarePen, size: 16, color: c.mutedForeground),
          ),
        ],
      ),
    );
  }
}

const _grayscale = <double>[
  0.2126, 0.7152, 0.0722, 0, 0, //
  0.2126, 0.7152, 0.0722, 0, 0, //
  0.2126, 0.7152, 0.0722, 0, 0, //
  0, 0, 0, 1, 0,
];

/// border-2 border-dashed.
class _DashedRRect extends CustomPainter {
  _DashedRRect({required this.color, required this.radius});
  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    final path = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(radius)));
    for (final m in path.computeMetrics()) {
      for (double d = 0; d < m.length; d += 10) {
        canvas.drawPath(m.extractPath(d, d + 6), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_DashedRRect old) => old.color != color;
}
