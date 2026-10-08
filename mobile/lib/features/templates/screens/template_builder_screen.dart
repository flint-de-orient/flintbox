import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/api/api_client.dart';
import '../../../shared/ui/ui.dart';
import '../data/template_models.dart';
import '../data/templates_api.dart';
import '../widgets/template_widgets.dart';
import '../widgets/whatsapp_preview.dart';

// components/templates/TemplateBuilder.tsx as a full screen: the form, then
// the live preview under it (beside it on the web), and the dialog footer as a
// fixed bottom bar. Pops with the saved template.

const _headerOptions = [('NONE', 'None'), ('TEXT', 'Text'), ('IMAGE', 'Image')];

const _buttonOptions = [('QUICK_REPLY', 'Quick reply'), ('URL', 'Visit website'), ('PHONE_NUMBER', 'Call phone number')];

/// One editable button row; the id keeps its fields attached when a row above is removed.
class _DraftButton {
  _DraftButton(this.id, TemplateButton b)
      : type = b.type,
        text = TextEditingController(text: b.text),
        url = TextEditingController(text: b.url),
        phone = TextEditingController(text: b.phoneNumber);
  final int id;
  String type;
  final TextEditingController text, url, phone;

  TemplateButton get value => TemplateButton(type: type, text: text.text, url: url.text, phoneNumber: phone.text);

  void dispose() {
    text.dispose();
    url.dispose();
    phone.dispose();
  }
}

/// Lower-case, and anything outside a-z 0-9 _ becomes an underscore, as the
/// web's onChange does.
class _NameFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final text = newValue.text.toLowerCase().replaceAll(RegExp(r'[^a-z0-9_]'), '_');
    if (text.length == newValue.text.length) return newValue.copyWith(text: text);
    return TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
  }
}

class TemplateBuilderScreen extends ConsumerStatefulWidget {
  const TemplateBuilderScreen({super.key, this.template});
  /// null → create a new template.
  final MessageTemplate? template;

  @override
  ConsumerState<TemplateBuilderScreen> createState() => _TemplateBuilderScreenState();
}

class _TemplateBuilderScreenState extends ConsumerState<TemplateBuilderScreen> {
  late final MessageTemplate? _t = widget.template;

  late final _name = TextEditingController(text: _t?.name ?? '');
  late String _category = _t?.category ?? 'MARKETING';
  late String _language = _t?.language ?? 'en';

  late String _headerFormat = _t?.headerFormat ?? 'NONE';
  late final _headerText = TextEditingController(text: _t?.headerText ?? '');
  late final List<TextEditingController> _headerSamples =
      (_t?.headerSamples ?? const []).map((s) => TextEditingController(text: s)).toList();
  Uint8List? _imageBytes;
  String _imageName = '';
  String _imageMime = '';
  late TemplateFile? _storedImage = _t?.headerImage;

  late final _body = TextEditingController(text: _t?.body ?? '');
  final _bodyFocus = FocusNode();
  late final List<TextEditingController> _bodySamples =
      (_t?.bodySamples ?? const []).map((s) => TextEditingController(text: s)).toList();
  late final _footer = TextEditingController(text: _t?.footer ?? '');

  int _nextButtonId = 0;
  late final List<_DraftButton> _buttons = [for (final b in _t?.buttons ?? const <TemplateButton>[]) _newButton(b)];

  bool _saving = false;
  String _error = '';

  _DraftButton _newButton(TemplateButton b) => _DraftButton(_nextButtonId++, b);

  @override
  void dispose() {
    for (final c in [_name, _headerText, _body, _footer, ..._headerSamples, ..._bodySamples]) {
      c.dispose();
    }
    for (final b in _buttons) {
      b.dispose();
    }
    _bodyFocus.dispose();
    super.dispose();
  }

  int get _bodyVars => variableCount(_body.text);
  int get _headerVars => _headerFormat == 'TEXT' ? variableCount(_headerText.text) : 0;

  // Live warnings, the same rules Meta applies on submission.
  String? get _bodyWarning => checkTemplateText(_body.text, 'Message body', allowStartEnd: false);
  String? get _headerWarning => _headerFormat == 'TEXT' ? checkTemplateText(_headerText.text, 'Header') : null;

  ImageProvider? get _previewImage => _imageBytes != null
      ? MemoryImage(_imageBytes!)
      : (_storedImage != null ? NetworkImage(fileUrl(_storedImage!)) : null);

  /// Sample controllers grow as variables are added and never shrink, so a
  /// value typed for {{3}} survives deleting and re-adding it (the web keeps
  /// the whole array too).
  List<TextEditingController> _samplesFor(List<TextEditingController> list, int count) {
    while (list.length < count) {
      list.add(TextEditingController());
    }
    return list;
  }

  List<String> _values(List<TextEditingController> list) => list.map((c) => c.text).toList();

  /// Insert the next free variable where the cursor sits.
  void _addVariable() {
    final token = '{{${_bodyVars + 1}}}';
    final text = _body.text;
    final sel = _body.selection;
    final start = sel.isValid ? sel.start : text.length;
    final end = sel.isValid ? sel.end : text.length;
    _body.value = TextEditingValue(
      text: text.replaceRange(start, end, token),
      selection: TextSelection.collapsed(offset: start + token.length),
    );
    _bodyFocus.requestFocus();
    setState(() {});
  }

  Future<void> _pickImage() async {
    final res = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['jpg', 'jpeg', 'png'],
      withData: true,
    );
    final f = res?.files.firstOrNull;
    if (f == null || !mounted) return;
    final ext = (f.extension ?? '').toLowerCase();
    final mime = ext == 'png' ? 'image/png' : (ext == 'jpg' || ext == 'jpeg' ? 'image/jpeg' : '');
    if (mime.isEmpty || f.bytes == null) return showToast(context, 'The header image must be a JPG or PNG', error: true);
    if (f.size > Limits.imageBytes) return showToast(context, 'The header image must be 5 MB or smaller', error: true);
    setState(() {
      _imageBytes = f.bytes;
      _imageName = f.name;
      _imageMime = mime;
    });
  }

  String? _validate() {
    final clean = _name.text.trim().toLowerCase();
    if (clean.isEmpty) return 'The template needs a name.';
    if (!nameRe.hasMatch(clean)) return 'The name can only use lowercase letters, numbers and underscores.';
    if (_body.text.trim().isEmpty) return 'The message body cannot be empty.';
    if (_bodyWarning != null) return _bodyWarning;
    if (_headerWarning != null) return _headerWarning;
    if (_headerFormat == 'TEXT' && _headerText.text.trim().isEmpty) return 'The header text cannot be empty.';
    if (_headerFormat == 'TEXT' && _headerVars > 1) return 'A text header can hold only one variable, {{1}}.';
    if (_headerFormat == 'IMAGE' && _imageBytes == null && _storedImage == null) return 'Upload an image for the header.';
    final body = _samplesFor(_bodySamples, _bodyVars);
    for (var i = 0; i < _bodyVars; i++) {
      if (body[i].text.trim().isEmpty) return 'Add an example value for {{${i + 1}}} in the body.';
    }
    final header = _samplesFor(_headerSamples, _headerVars);
    for (var i = 0; i < _headerVars; i++) {
      if (header[i].text.trim().isEmpty) return 'Add an example value for {{${i + 1}}} in the header.';
    }
    for (var i = 0; i < _buttons.length; i++) {
      final b = _buttons[i].value;
      if (b.text.trim().isEmpty) return 'Button ${i + 1} needs a label.';
      if (b.type == 'URL' && !RegExp(r'^https?://\S+$', caseSensitive: false).hasMatch(b.url.trim())) {
        return 'Button ${i + 1}: enter a full link starting with http:// or https://';
      }
      if (b.type == 'PHONE_NUMBER' && !RegExp(r'^\+?\d{8,15}$').hasMatch(b.phoneNumber.replaceAll(RegExp(r'[\s-]'), ''))) {
        return 'Button ${i + 1}: enter a valid phone number.';
      }
    }
    return null;
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    final problem = _validate();
    setState(() => _error = problem ?? '');
    if (problem != null) return;

    // Same multipart fields as the web's FormData.
    final form = FormData();
    void field(String k, String v) => form.fields.add(MapEntry(k, v));
    field('name', _name.text.trim().toLowerCase());
    field('category', _category);
    field('language', _language);
    field('header_format', _headerFormat);
    if (_headerFormat == 'TEXT') field('header_text', _headerText.text.trim());
    field('body', _body.text.trim());
    field('footer', _footer.text.trim());
    field('buttons', jsonEncode([for (final b in _buttons) b.value.toJson()]));
    field('body_samples', jsonEncode(_values(_bodySamples).take(_bodyVars).toList()));
    field('header_samples', jsonEncode(_values(_headerSamples).take(_headerVars).toList()));
    // Only sent for an image header: the server keeps any file it receives.
    if (_imageBytes != null && _headerFormat == 'IMAGE') {
      form.files.add(MapEntry(
        'header_image',
        MultipartFile.fromBytes(_imageBytes!,
            filename: _imageName, contentType: DioMediaType('image', _imageMime == 'image/png' ? 'png' : 'jpeg')),
      ));
    }

    setState(() => _saving = true);
    try {
      final api = ref.read(templatesApiProvider);
      final existing = _t;
      final saved = existing != null ? await api.update(existing.id, form) : await api.create(form);
      if (!mounted) return;
      showToast(context, existing != null ? 'Template saved' : 'Template "${saved.name}" created');
      Navigator.of(context).pop(saved);
    } catch (e) {
      if (mounted) setState(() => _error = ApiClient.messageOf(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  // ── UI pieces ──

  Widget _input(
    TextEditingController controller, {
    String? hint,
    int? maxLength,
    TextStyle? style,
    List<TextInputFormatter>? formatters,
    int minLines = 1,
    int maxLines = 1,
    FocusNode? focusNode,
    TextInputType? keyboardType,
    bool dense = false,
  }) =>
      TextField(
        controller: controller,
        focusNode: focusNode,
        enabled: !_saving,
        minLines: minLines,
        maxLines: maxLines,
        keyboardType: keyboardType ?? (maxLines > 1 ? TextInputType.multiline : null),
        inputFormatters: [
          if (maxLength != null) LengthLimitingTextInputFormatter(maxLength),
          ...?formatters,
        ],
        style: style ?? const TextStyle(fontSize: 14),
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(
          hintText: hint,
          contentPadding: dense ? const EdgeInsets.symmetric(horizontal: 10, vertical: 9) : null,
        ),
      );

  Widget _hint(String text) => Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Text(text, style: TextStyle(fontSize: 11, color: context.colors.mutedForeground)),
      );

  Widget _box({required Widget child}) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(Radii.md),
          border: Border.all(color: context.colors.border),
        ),
        child: child,
      );

  Widget _sampleInputs(int count, List<TextEditingController> list, String what) {
    if (count == 0) return const SizedBox.shrink();
    final c = context.colors;
    final ctls = _samplesFor(list, count);
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: c.muted.withValues(alpha: 0.3),
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Example values — WhatsApp shows these in the preview, and Meta asks for them on submission.',
              style: TextStyle(fontSize: 12, color: c.mutedForeground)),
          for (var i = 0; i < count; i++) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                SizedBox(width: 44, child: Text('{{${i + 1}}}', style: mono(size: 12, color: c.mutedForeground))),
                Expanded(
                  child: Semantics(
                    label: 'Example value for $what variable ${i + 1}',
                    child: _input(ctls[i], hint: i == 0 ? 'e.g. Rahul' : 'example', dense: true),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = _t;
    final editing = t != null;
    final bodyWarning = _bodyWarning;
    final image = _previewImage;

    return PopScope(
      canPop: !_saving,
      child: Scaffold(
        backgroundColor: c.card,
        appBar: FullScreenHeader(
          title: t != null ? 'Edit ${t.name}' : 'New message template',
          subtitle: "Built the way Meta's template manager expects, so it can be submitted for approval as-is.",
          onBack: _saving ? () {} : null,
        ),
        body: GestureDetector(
          onTap: () => FocusScope.of(context).unfocus(),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            children: [
              // An edit is a fresh submission, so say so before they change anything.
              if (editing) ...[
                const Callout(
                  'Saving sends this template to the FlintBox team for verification again, and it goes back to waiting until that is done — usually a few minutes, but it can take up to 24 hours. The template stays usable in its current form in the meantime.',
                  icon: LucideIcons.circleAlert,
                  fontSize: 12,
                ),
                const SizedBox(height: 16),
              ],

              const CapsLabel('Name *'),
              const SizedBox(height: 6),
              _input(
                _name,
                hint: 'site_visit_reminder',
                maxLength: Limits.name,
                style: mono(size: 14, color: c.foreground),
                formatters: [_NameFormatter()],
              ),
              const SizedBox(height: 14),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const CapsLabel('Category'),
                        const SizedBox(height: 6),
                        AppSelect<String>(
                          value: _category,
                          items: [for (final o in categories) (o.value, o.label)],
                          onChanged: _saving ? null : (v) => setState(() => _category = v ?? _category),
                        ),
                        _hint(categories.firstWhere((o) => o.value == _category).hint),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const CapsLabel('Language'),
                        const SizedBox(height: 6),
                        AppSelect<String>(
                          value: _language,
                          items: languages,
                          onChanged: _saving ? null : (v) => setState(() => _language = v ?? _language),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // Header
              _box(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Expanded(child: CapsLabel('Header · optional')),
                        for (final (value, label) in _headerOptions)
                          Padding(
                            padding: const EdgeInsets.only(left: 4),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(Radii.sm),
                              onTap: _saving ? null : () => setState(() => _headerFormat = value),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(
                                  color: _headerFormat == value ? c.primary.withValues(alpha: 0.1) : null,
                                  borderRadius: BorderRadius.circular(Radii.sm),
                                ),
                                child: Text(label,
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w500,
                                      color: _headerFormat == value ? c.primary : c.mutedForeground,
                                    )),
                              ),
                            ),
                          ),
                      ],
                    ),
                    if (_headerFormat == 'TEXT') ...[
                      const SizedBox(height: 10),
                      _input(_headerText, hint: 'e.g. Your site visit is confirmed', maxLength: Limits.headerText),
                      _hint('${Limits.headerText - _headerText.text.length} characters left · one variable allowed'),
                      _sampleInputs(_headerVars, _headerSamples, 'header'),
                    ],
                    if (_headerFormat == 'IMAGE') ...[
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 12,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Btn(
                            label: image != null ? 'Choose another image' : 'Upload image',
                            icon: LucideIcons.fileUp,
                            variant: BtnVariant.outline,
                            size: BtnSize.sm,
                            onPressed: _saving ? null : _pickImage,
                          ),
                          if (image != null) ...[
                            Container(
                              width: 64,
                              height: 44,
                              clipBehavior: Clip.antiAlias,
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(Radii.sm),
                                border: Border.all(color: c.border),
                              ),
                              child: Image(image: image, fit: BoxFit.cover),
                            ),
                            InkWell(
                              onTap: _saving
                                  ? null
                                  : () => setState(() {
                                        _imageBytes = null;
                                        _storedImage = null;
                                      }),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(LucideIcons.x, size: 14, color: c.mutedForeground),
                                  const SizedBox(width: 4),
                                  Text('Remove', style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                      _hint('JPG or PNG · max 5 MB'),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Body
              Row(
                children: [
                  const Expanded(child: CapsLabel('Message body *')),
                  _MiniButton(
                    icon: LucideIcons.plus,
                    label: 'Add variable {{${_bodyVars + 1}}}',
                    onTap: _saving ? null : _addVariable,
                  ),
                ],
              ),
              const SizedBox(height: 6),
              _input(
                _body,
                focusNode: _bodyFocus,
                hint: 'Hi {{1}}, your site visit at {{2}} is confirmed. See you soon!',
                maxLength: Limits.body,
                minLines: 5,
                maxLines: 12,
              ),
              _hint('${Limits.body - _body.text.length} characters left · use {{1}}, {{2}} for details that change'),
              if (bodyWarning != null)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: InlineError(bodyWarning, color: const Color(0xFFD97706)),
                ),
              _sampleInputs(_bodyVars, _bodySamples, 'body'),
              const SizedBox(height: 16),

              // Footer
              const CapsLabel('Footer · optional'),
              const SizedBox(height: 6),
              _input(_footer, hint: 'e.g. Reply STOP to opt out', maxLength: Limits.footer),
              _hint('${Limits.footer - _footer.text.length} characters left'),
              const SizedBox(height: 16),

              // Buttons
              _box(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Expanded(child: CapsLabel('Buttons · optional')),
                        _MiniButton(
                          icon: LucideIcons.plus,
                          label: 'Add button',
                          onTap: _saving || _buttons.length >= Limits.buttons
                              ? null
                              : () => setState(() => _buttons.add(_newButton(const TemplateButton(type: 'QUICK_REPLY')))),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (_buttons.isEmpty)
                      Text('Up to ${Limits.buttons}: quick replies, a link, or a call button.',
                          style: TextStyle(fontSize: 12, color: c.mutedForeground))
                    else
                      for (var i = 0; i < _buttons.length; i++) _buttonRow(i),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              // Live preview
              const CapsLabel('Preview'),
              const SizedBox(height: 6),
              WhatsAppPreview(
                headerFormat: _headerFormat,
                headerText: _headerText.text,
                headerSamples: _values(_headerSamples),
                headerImage: image,
                body: _body.text,
                bodySamples: _values(_bodySamples),
                footer: _footer.text,
                buttons: [for (final b in _buttons) b.value],
              ),
            ],
          ),
        ),
        bottomNavigationBar: BottomBar(
          top: _error.isEmpty ? null : InlineError(_error),
          children: [
            Btn(
              label: 'Cancel',
              variant: BtnVariant.outline,
              onPressed: _saving ? null : () => Navigator.of(context).pop(),
            ),
            const SizedBox(width: 8),
            Btn(
              label: _saving ? 'Saving…' : (editing ? 'Save template' : 'Create template'),
              icon: LucideIcons.check,
              loading: _saving,
              onPressed: _save,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buttonRow(int i) {
    final c = context.colors;
    final b = _buttons[i];
    return Container(
      key: ValueKey(b.id),
      margin: EdgeInsets.only(top: i == 0 ? 0 : 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: c.muted.withValues(alpha: 0.3),
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: AppSelect<String>(
                  dense: true,
                  value: b.type,
                  items: _buttonOptions,
                  onChanged: _saving ? null : (v) => setState(() => b.type = v ?? b.type),
                ),
              ),
              const SizedBox(width: 4),
              IconButton(
                tooltip: 'Remove button ${i + 1}',
                icon: Icon(LucideIcons.trash2, size: 15, color: c.mutedForeground),
                onPressed: _saving
                    ? null
                    : () => setState(() {
                          _buttons.removeAt(i).dispose();
                        }),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _input(b.text, hint: 'Button label', maxLength: Limits.buttonText, dense: true),
          if (b.type == 'URL') ...[
            const SizedBox(height: 8),
            _input(b.url, hint: 'https://example.com', keyboardType: TextInputType.url, dense: true),
          ],
          if (b.type == 'PHONE_NUMBER') ...[
            const SizedBox(height: 8),
            _input(b.phone, hint: '+91 98765 43210', keyboardType: TextInputType.phone, dense: true),
          ],
        ],
      ),
    );
  }
}

/// The small bordered "Add variable" / "Add button" buttons.
class _MiniButton extends StatelessWidget {
  const _MiniButton({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Opacity(
      opacity: onTap == null ? 0.5 : 1,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(Radii.sm),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.sm),
              border: Border.all(color: c.border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, size: 12, color: c.foreground),
                const SizedBox(width: 4),
                Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
