import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../data/customers.dart';
import '../data/spreadsheet.dart';
import 'caps_label.dart';

// components/customers/ImportCustomersDialog.tsx as a bottom sheet. The file is
// read on the phone; only the rows travel to the server.

const _previewRows = 6;

/// [onImported] runs after a successful import so the list can reload.
Future<void> showImportCustomersSheet(BuildContext context, CustomersApi api, {required VoidCallback onImported}) =>
    showAppSheet<void>(
      context,
      title: 'Import customers from a file',
      description: 'Excel (.xlsx, .xls) or CSV. Columns read: $importColumns. Only the number is required.',
      builder: (_) => _ImportBody(api: api, onImported: onImported),
    );

class _ImportBody extends StatefulWidget {
  const _ImportBody({required this.api, required this.onImported});
  final CustomersApi api;
  final VoidCallback onImported;

  @override
  State<_ImportBody> createState() => _ImportBodyState();
}

class _ImportBodyState extends State<_ImportBody> {
  String? _fileName;
  ParseResult? _parsed;
  ImportResult? _result;
  bool _busy = false;
  String _error = '';

  Future<void> _pickFile() async {
    final picked = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['xlsx', 'xls', 'csv'],
      withData: true,
    );
    final f = picked?.files.firstOrNull;
    if (f == null || !mounted) return;
    setState(() {
      _error = '';
      _result = null;
      _fileName = f.name;
      _busy = true;
    });
    try {
      final Uint8List bytes = f.bytes ?? await File(f.path!).readAsBytes();
      final out = parseSpreadsheet(bytes, f.name);
      if (out.rows.isEmpty) throw SpreadsheetError('No rows found below the heading row');
      setState(() => _parsed = out);
    } catch (e) {
      setState(() {
        _parsed = null;
        _error = e is SpreadsheetError ? e.message : 'Could not read that file';
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // What the server will accept, worked out here so the client sees it first.
  List<ParsedRow> get _readable =>
      _parsed?.rows.where((r) => normaliseCustomerId(r.customerId, 'whatsapp') != null).toList() ?? const [];

  Future<void> _runImport() async {
    final parsed = _parsed;
    if (parsed == null) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      final out = await widget.api.import(parsed.rows.map((r) => r.toJson()).toList());
      if (!mounted) return;
      setState(() => _result = out);
      if (out.added > 0) {
        showToast(context, '${out.added} customer${out.added == 1 ? '' : 's'} imported');
        widget.onImported();
      } else {
        showToast(context, 'Nothing new was imported');
      }
    } catch (e) {
      if (mounted) setState(() => _error = e is Exception ? customerError(e) : 'Import failed');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _template() async {
    try {
      await shareImportTemplate();
    } catch (_) {
      if (mounted) showToast(context, 'Could not build the template', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_busy,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: _result != null ? _resultView(_result!) : _pickView(),
      ),
    );
  }

  Widget _resultView(ImportResult r) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(
            color: dark ? const Color(0x4D022C22) : const Color(0xFFECFDF5),
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: dark ? const Color(0xFF064E3B) : const Color(0xFFA7F3D0)),
          ),
          child: Row(children: [
            const Icon(LucideIcons.circleCheck, size: 16, color: Brand.emerald600),
            const SizedBox(width: 8),
            Expanded(
              child: Text.rich(TextSpan(style: const TextStyle(fontSize: 14), children: [
                TextSpan(text: '${r.added}', style: const TextStyle(fontWeight: FontWeight.w600)),
                TextSpan(text: ' of ${r.total} rows imported'),
              ])),
            ),
          ]),
        ),
        const SizedBox(height: 16),
        if (r.alreadyExisted > 0)
          _line('${r.alreadyExisted} were already in your customer list — left untouched.', c.mutedForeground),
        if (r.duplicateInFile > 0)
          _line('${r.duplicateInFile} appeared more than once in the file — saved only once.', c.mutedForeground),
        if (r.invalid.isNotEmpty)
          _line('${r.invalid.length} could not be read — listed below.', const Color(0xFFDC2626)),
        if (r.invalid.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            constraints: const BoxConstraints(maxHeight: 192),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.lg),
              border: Border.all(color: c.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  color: c.secondary.withValues(alpha: 0.5),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  child: const Row(children: [
                    SizedBox(width: 56, child: CapsLabel('Row', size: 10)),
                    Expanded(child: CapsLabel('Problem', size: 10)),
                  ]),
                ),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: r.invalid.length,
                    separatorBuilder: (_, __) => Divider(height: 1, color: c.border),
                    itemBuilder: (_, i) => Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        SizedBox(
                          width: 56,
                          child: Text('${r.invalid[i].row}',
                              style: const TextStyle(fontSize: 12, fontFamily: 'monospace')),
                        ),
                        Expanded(child: Text(r.invalid[i].reason, style: const TextStyle(fontSize: 12))),
                      ]),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        Align(
          alignment: Alignment.centerRight,
          child: Btn(label: 'Done', onPressed: () => Navigator.of(context).pop()),
        ),
      ],
    );
  }

  Widget _line(String text, Color color) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Text(text, style: TextStyle(fontSize: 14, color: color)),
      );

  Widget _pickView() {
    final c = context.colors;
    final parsed = _parsed;
    final readable = _readable;
    final unreadable = parsed == null ? 0 : parsed.rows.length - readable.length;
    final dark = Theme.of(context).brightness == Brightness.dark;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Btn(
              label: _fileName != null ? 'Choose another file' : 'Choose file',
              icon: LucideIcons.fileUp,
              variant: BtnVariant.outline,
              onPressed: _busy ? null : _pickFile,
            ),
            Btn(
              label: 'Download a sample file',
              icon: LucideIcons.fileSpreadsheet,
              variant: BtnVariant.link,
              onPressed: _template,
            ),
          ],
        ),
        if (_fileName != null) ...[
          const SizedBox(height: 8),
          Row(children: [
            Icon(LucideIcons.fileSpreadsheet, size: 14, color: c.mutedForeground),
            const SizedBox(width: 6),
            Expanded(
              child: Text(_fileName!,
                  overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            ),
          ]),
        ],
        if (_busy && parsed == null) ...[
          const SizedBox(height: 16),
          Row(children: [
            SizedBox(
                width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: c.mutedForeground)),
            const SizedBox(width: 8),
            Text('Reading the file…', style: TextStyle(fontSize: 14, color: c.mutedForeground)),
          ]),
        ],
        if (_error.isNotEmpty) ...[const SizedBox(height: 16), InlineError(_error, size: 14)],
        if (parsed != null) ...[
          const SizedBox(height: 16),
          if (parsed.missingNumberColumn)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: dark ? const Color(0x4D450A0A) : const Color(0xFFFEF2F2),
                borderRadius: BorderRadius.circular(Radii.lg),
                border: Border.all(color: dark ? const Color(0xFF7F1D1D) : const Color(0xFFFECACA)),
              ),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(LucideIcons.circleAlert,
                    size: 16, color: dark ? const Color(0xFFF87171) : const Color(0xFFB91C1C)),
                const SizedBox(width: 6),
                Expanded(
                  child: Text.rich(
                    TextSpan(
                      style: TextStyle(fontSize: 14, color: dark ? const Color(0xFFF87171) : const Color(0xFFB91C1C)),
                      children: const [
                        TextSpan(text: 'No phone-number column found. Name one of your columns '),
                        TextSpan(text: 'Number', style: TextStyle(fontWeight: FontWeight.w700)),
                        TextSpan(text: ', '),
                        TextSpan(text: 'Phone', style: TextStyle(fontWeight: FontWeight.w700)),
                        TextSpan(text: ', '),
                        TextSpan(text: 'Mobile', style: TextStyle(fontWeight: FontWeight.w700)),
                        TextSpan(text: ' or '),
                        TextSpan(text: 'WhatsApp', style: TextStyle(fontWeight: FontWeight.w700)),
                        TextSpan(text: ' and try again.'),
                      ],
                    ),
                  ),
                ),
              ]),
            )
          else ...[
            Text.rich(TextSpan(style: const TextStyle(fontSize: 14), children: [
              TextSpan(text: '${readable.length}', style: const TextStyle(fontWeight: FontWeight.w600)),
              TextSpan(text: ' row${readable.length == 1 ? '' : 's'} ready to import'),
              if (unreadable > 0)
                TextSpan(
                  text: ' · $unreadable without a usable number will be skipped',
                  style: const TextStyle(color: Color(0xFFDC2626)),
                ),
            ])),
            const SizedBox(height: 4),
            Text.rich(TextSpan(style: TextStyle(fontSize: 12, color: c.mutedForeground), children: [
              const TextSpan(text: 'Using your columns: '),
              for (var i = 0; i < parsed.mapping.length; i++) ...[
                if (i > 0) const TextSpan(text: ' · '),
                TextSpan(
                  text: parsed.mapping[i].$2,
                  style: TextStyle(fontWeight: FontWeight.w500, color: c.foreground),
                ),
                TextSpan(text: ' → ${parsed.mapping[i].$1.replaceFirst('customer_', '')}'),
              ],
            ])),
          ],
          const SizedBox(height: 12),
          _preview(parsed),
          if (parsed.rows.length > _previewRows) ...[
            const SizedBox(height: 6),
            Text('Showing the first $_previewRows of ${parsed.rows.length} rows.',
                style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          ],
        ],
        const SizedBox(height: 20),
        Row(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Btn(label: 'Cancel', variant: BtnVariant.outline, onPressed: _busy ? null : () => Navigator.of(context).pop()),
            const SizedBox(width: 8),
            Btn(
              label: _busy ? 'Importing…' : 'Import ${readable.isEmpty ? '' : readable.length}'.trim(),
              icon: LucideIcons.fileUp,
              loading: _busy && parsed != null,
              onPressed: (_busy || parsed == null || parsed.missingNumberColumn || readable.isEmpty) ? null : _runImport,
            ),
          ],
        ),
      ],
    );
  }

  // The preview table, scrolled sideways on a phone rather than squeezed.
  Widget _preview(ParseResult parsed) {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    const widths = [40.0, 120.0, 120.0, 150.0, 120.0, 160.0];
    const heads = ['Row', 'Name', 'Number', 'Email', 'Company', 'Note'];

    Widget cell(int i, String text, {Color? color, bool mono = false}) => SizedBox(
          width: widths[i],
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            child: Text(text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 12, color: color, fontFamily: mono ? 'monospace' : null)),
          ),
        );

    return Container(
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.lg), border: Border.all(color: c.border)),
      clipBehavior: Clip.antiAlias,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              color: c.secondary.withValues(alpha: 0.5),
              child: Row(children: [
                for (var i = 0; i < heads.length; i++)
                  SizedBox(
                    width: widths[i],
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      child: CapsLabel(heads[i], size: 10),
                    ),
                  ),
              ]),
            ),
            for (final r in parsed.rows.take(_previewRows))
              () {
                final ok = normaliseCustomerId(r.customerId, 'whatsapp') != null;
                const red = Color(0xFFDC2626);
                return Container(
                  decoration: BoxDecoration(
                    color: ok ? null : (dark ? const Color(0x33450A0A) : const Color(0x99FEF2F2)),
                    border: Border(top: BorderSide(color: c.border)),
                  ),
                  child: Row(children: [
                    cell(0, '${r.row}', color: c.mutedForeground, mono: true),
                    cell(1, r.customerName.isEmpty ? '—' : r.customerName),
                    cell(2, r.customerId.isEmpty ? 'missing' : r.customerId, color: ok ? null : red),
                    cell(3, r.email.isEmpty ? '—' : r.email, color: c.mutedForeground),
                    cell(4, r.company.isEmpty ? '—' : r.company, color: c.mutedForeground),
                    cell(5, r.note.isEmpty ? '—' : r.note, color: c.mutedForeground),
                  ]),
                );
              }(),
          ],
        ),
      ),
    );
  }
}
