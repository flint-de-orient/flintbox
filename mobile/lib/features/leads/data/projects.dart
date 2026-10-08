import 'dart:io';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/config/env.dart';

// lib/projects.ts — real-estate projects a client adds from the Listings page
// (backend: /projects, stored in the `projects` collection with units embedded).

class ProjectFile {
  ProjectFile.fromJson(Map<String, dynamic> j)
      : url = '${j['url'] ?? ''}',
        name = '${j['name'] ?? ''}',
        mime = '${j['mime'] ?? ''}',
        size = (j['size'] as num?)?.toInt() ?? 0;

  final String url; // https://<r2-domain>/projects/... , or /uploads/projects/... on disk
  final String name; // original filename
  final String mime;
  final int size; // bytes

  static ProjectFile? maybe(dynamic v) => v is Map<String, dynamic> ? ProjectFile.fromJson(v) : null;
}

enum UnitStatus { available, sold }

class ProjectUnit {
  ProjectUnit.fromJson(Map<String, dynamic> j)
      : id = '${j['_id'] ?? ''}',
        unitNo = '${j['unit_no'] ?? ''}',
        block = '${j['block'] ?? ''}',
        floor = (j['floor'] as num?)?.toInt(),
        type = '${j['type'] ?? ''}',
        carpetArea = j['carpet_area'] as num?,
        builtupArea = j['builtup_area'] as num?,
        plotArea = '${j['plot_area'] ?? ''}',
        facing = '${j['facing'] ?? ''}',
        price = j['price'] as num?,
        status = j['status'] == 'sold' ? UnitStatus.sold : UnitStatus.available;

  final String id, unitNo, block, type, plotArea, facing;
  final int? floor;
  final num? carpetArea, builtupArea, price; // sq.ft, sq.ft, ₹
  final UnitStatus status;

  bool get sold => status == UnitStatus.sold;
}

class Project {
  Project.fromJson(Map<String, dynamic> j)
      : id = '${j['_id'] ?? ''}',
        projectId = '${j['project_id'] ?? ''}',
        name = '${j['name'] ?? ''}',
        reraNumber = '${j['rera_number'] ?? ''}',
        images = [
          for (final i in (j['images'] as List? ?? const []))
            if (i is Map<String, dynamic>) ProjectFile.fromJson(i)
        ],
        floorPlan = ProjectFile.maybe(j['floor_plan']),
        structuralDesign = ProjectFile.maybe(j['structural_design']),
        brochure = ProjectFile.maybe(j['brochure']),
        units = [
          for (final u in (j['units'] as List? ?? const []))
            if (u is Map<String, dynamic>) ProjectUnit.fromJson(u)
        ];

  final String id;
  final String projectId; // "PRJ-7K3F9Q2M"
  final String name, reraNumber;
  final List<ProjectFile> images;
  final ProjectFile? floorPlan, structuralDesign, brochure;
  final List<ProjectUnit> units;

  ProjectFile? doc(DocField f) => switch (f) {
        DocField.floorPlan => floorPlan,
        DocField.structuralDesign => structuralDesign,
        DocField.brochure => brochure,
      };

  /// Copy with one unit's status changed (optimistic update on the Listings table).
  Project withUnitStatus(String unitId, UnitStatus s) {
    final j = toJsonShallow();
    j['units'] = [
      for (final u in units)
        {..._unitJson(u), if (u.id == unitId) 'status': s.name},
    ];
    return Project.fromJson(j);
  }

  Map<String, dynamic> toJsonShallow() => {
        '_id': id,
        'project_id': projectId,
        'name': name,
        'rera_number': reraNumber,
        'images': [for (final i in images) _fileJson(i)],
        'floor_plan': floorPlan == null ? null : _fileJson(floorPlan!),
        'structural_design': structuralDesign == null ? null : _fileJson(structuralDesign!),
        'brochure': brochure == null ? null : _fileJson(brochure!),
        'units': [for (final u in units) _unitJson(u)],
      };

  static Map<String, dynamic> _fileJson(ProjectFile f) => {'url': f.url, 'name': f.name, 'mime': f.mime, 'size': f.size};
  static Map<String, dynamic> _unitJson(ProjectUnit u) => {
        '_id': u.id,
        'unit_no': u.unitNo,
        'block': u.block,
        'floor': u.floor,
        'type': u.type,
        'carpet_area': u.carpetArea,
        'builtup_area': u.builtupArea,
        'plot_area': u.plotArea,
        'facing': u.facing,
        'price': u.price,
        'status': u.status.name,
      };
}

// Form state for one unit. Everything is a string while typing; the server
// parses numbers (commas allowed) and turns "" into null.
const unitFields = [
  'unit_no', 'block', 'floor', 'type', 'carpet_area',
  'builtup_area', 'plot_area', 'facing', 'price', 'status',
];

Map<String, String> emptyUnitDraft() => {for (final f in unitFields) f: f == 'status' ? 'available' : ''};

String _s(Object? v) => v == null ? '' : _num(v);
String _num(Object v) => v is double && v == v.roundToDouble() ? v.toInt().toString() : '$v';

Map<String, String> draftFromUnit(ProjectUnit u) => {
      'unit_no': u.unitNo,
      'block': u.block,
      'floor': _s(u.floor),
      'type': u.type,
      'carpet_area': _s(u.carpetArea),
      'builtup_area': _s(u.builtupArea),
      'plot_area': u.plotArea,
      'facing': u.facing,
      'price': _s(u.price),
      'status': u.status.name,
    };

// ── Files ────────────────────────────────────────────────────────────────────
// Mirrors the server's rules (services/projectFiles.js) so a bad file is
// rejected before it is uploaded. The server still checks everything.

const maxImages = 3;
const _mb = 1024 * 1024;
const _imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const _docTypes = [..._imageTypes, 'application/pdf'];

enum DocField {
  floorPlan('floor_plan', 'Floor plan'),
  structuralDesign('structural_design', 'Structural design'),
  brochure('brochure', 'Brochure');

  const DocField(this.key, this.label);
  final String key, label;
}

// Caps are per file type, matching the server: PDFs 50 MB, images 20 MB.
const _maxPdfBytes = 50 * _mb;
const _maxImageBytes = 20 * _mb;
int _maxBytesFor(String type) => type == 'application/pdf' ? _maxPdfBytes : _maxImageBytes;

/// The picker reports no mime type, so it is derived from the extension — the
/// server re-checks both the declared type and the file's first bytes.
String mimeOf(String name) {
  final ext = name.contains('.') ? name.split('.').last.toLowerCase() : '';
  return switch (ext) {
    'jpg' || 'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'pdf' => 'application/pdf',
    _ => '',
  };
}

/// Extensions the picker offers for a field (the web's `accept`).
List<String> extensionsFor({required bool images}) =>
    images ? const ['jpg', 'jpeg', 'png', 'webp'] : const ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

String fileHint({required bool images}) => images
    ? 'JPG, PNG or WebP · max ${_maxImageBytes ~/ _mb} MB'
    : 'PDF up to ${_maxPdfBytes ~/ _mb} MB · JPG, PNG or WebP up to ${_maxImageBytes ~/ _mb} MB';

/// Why this file can't be used, or null if it's fine. [label] is "Project image", "Floor plan"…
String? checkFile(PlatformFile file, {required bool images, required String label}) {
  final type = mimeOf(file.name);
  final types = images ? _imageTypes : _docTypes;
  if (!types.contains(type)) {
    return '${file.name}: ${label.toLowerCase()} must be ${images ? 'a JPG, PNG or WebP image' : 'a PDF, JPG, PNG or WebP'}';
  }
  final maxBytes = _maxBytesFor(type);
  if (file.size > maxBytes) return '${file.name} is over ${maxBytes ~/ _mb} MB';
  if (file.size == 0) return '${file.name} is empty';
  return null;
}

/// A picked file as a multipart part, with its real content type — multer
/// rejects the default application/octet-stream.
Future<MultipartFile> multipartOf(PlatformFile f) async {
  final type = DioMediaType.parse(mimeOf(f.name));
  if (f.path != null) return MultipartFile.fromFile(f.path!, filename: f.name, contentType: type);
  return MultipartFile.fromBytes(f.bytes ?? const [], filename: f.name, contentType: type);
}

/// Local preview of a picked image.
File? localFileOf(PlatformFile f) => f.path == null ? null : File(f.path!);

// R2 stores an absolute https url; disk storage stores a server path that is
// served by the backend's /uploads static route.
String fileUrl(ProjectFile f) => f.url.startsWith('http') ? f.url : '${Env.apiBaseUrl}${f.url}';

String formatBytes(int n) {
  if (n < 1024) return '$n B';
  if (n < _mb) return '${(n / 1024).round()} KB';
  return '${(n / _mb).toStringAsFixed(1)} MB';
}

final _inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);
String formatPrice(num? n) => n == null ? '' : _inr.format(n);

String unitLabel(String block, String unitNo) => block.isNotEmpty ? '$block / $unitNo' : unitNo;

// Block → floor → unit no, with numbers compared as numbers ("2" before "10").
final _chunk = RegExp(r'\d+|\D+');
int natural(String a, String b) {
  final xa = _chunk.allMatches(a.toLowerCase()).map((m) => m[0]!).toList();
  final xb = _chunk.allMatches(b.toLowerCase()).map((m) => m[0]!).toList();
  for (var i = 0; i < xa.length && i < xb.length; i++) {
    final na = int.tryParse(xa[i]), nb = int.tryParse(xb[i]);
    final c = (na != null && nb != null) ? na.compareTo(nb) : xa[i].compareTo(xb[i]);
    if (c != 0) return c;
  }
  return xa.length.compareTo(xb.length);
}

int compareUnits(ProjectUnit a, ProjectUnit b) {
  final byBlock = natural(a.block, b.block);
  if (byBlock != 0) return byBlock;
  final byFloor = (a.floor ?? -1 << 31).compareTo(b.floor ?? -1 << 31);
  if (byFloor != 0) return byFloor;
  return natural(a.unitNo, b.unitNo);
}

// ── API ──────────────────────────────────────────────────────────────────────

class ApiError implements Exception {
  ApiError(this.message, this.status);
  final String message;
  final int? status;
  @override
  String toString() => message;
}

/// body.error, or "Request failed (status)" — as projects.ts `call` does.
ApiError apiErrorOf(Object e) {
  if (e is DioException) {
    final res = e.response;
    if (res == null) return ApiError('Could not reach server', null);
    final data = res.data;
    if (data is Map && data['error'] is String) return ApiError(data['error'] as String, res.statusCode);
    return ApiError('Request failed (${res.statusCode})', res.statusCode);
  }
  return ApiError('Something went wrong', null);
}

class ProjectsApi {
  ProjectsApi(this.dio);
  final Dio dio;

  Future<T> _call<T>(Future<Response> Function() req, T Function(dynamic) pick) async {
    try {
      return pick((await req()).data);
    } catch (e) {
      throw apiErrorOf(e);
    }
  }

  Project _one(dynamic b) => Project.fromJson((b as Map<String, dynamic>)['project'] as Map<String, dynamic>);

  Future<List<Project>> list() => _call(
        () => dio.get('/projects'),
        (b) => [
          for (final p in ((b as Map)['projects'] as List? ?? const []))
            if (p is Map<String, dynamic>) Project.fromJson(p)
        ],
      );

  // FormData: name, rera_number, images (×3), floor_plan, structural_design, brochure.
  Future<Project> create(FormData form) => _call(() => dio.post('/projects', data: form), _one);

  // FormData: any of the above, plus `remove` = JSON array of file urls to drop.
  Future<Project> update(String projectId, FormData form) =>
      _call(() => dio.patch('/projects/$projectId', data: form), _one);

  Future<Project> addUnit(String projectId, Map<String, String> unit) =>
      _call(() => dio.post('/projects/$projectId/units', data: {'unit': unit}), _one);

  Future<Project> updateUnit(String projectId, String unitId, Map<String, String> changes) =>
      _call(() => dio.patch('/projects/$projectId/units/$unitId', data: changes), _one);
}

/// The client's own projects, shared by the Listings screen and the project
/// editor (the web passes `onSaved` down instead). The Listings screen loads it.
class ProjectsStore extends AutoDisposeNotifier<List<Project>> {
  @override
  List<Project> build() => const [];

  void setAll(List<Project> list) => state = list;

  void upsert(Project p) => state = state.any((x) => x.projectId == p.projectId)
      ? [for (final x in state) x.projectId == p.projectId ? p : x]
      : [p, ...state];
}

final projectsStoreProvider = NotifierProvider.autoDispose<ProjectsStore, List<Project>>(ProjectsStore.new);
