import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import 'platform_widgets.dart';

// The two dialogs of pages/AdminClients.tsx, as bottom sheets.

Future<void> showAddClientSheet(BuildContext context) =>
    showAppSheet(context, title: 'Add a client', builder: (_) => const _AddClientForm());

Future<void> showEditClientSheet(BuildContext context, Client client) =>
    showAppSheet(context, title: client.name, builder: (_) => _EditClientForm(client: client));

// A scrolling form with its footer pinned under it.
class _SheetForm extends StatelessWidget {
  const _SheetForm({required this.saving, required this.fields, required this.actions});
  final bool saving;
  final List<Widget> fields;
  final Widget actions;

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: !saving, // the web ignores close while a save is in flight
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: fields),
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(20, 0, 20, 16 + MediaQuery.of(context).padding.bottom),
              child: actions,
            ),
          ],
        ),
      );
}

const _gap = SizedBox(height: 16);

// ── Add client ───────────────────────────────────────────────────────────────

class _AddClientForm extends ConsumerStatefulWidget {
  const _AddClientForm();

  @override
  ConsumerState<_AddClientForm> createState() => _AddClientFormState();
}

class _AddClientFormState extends ConsumerState<_AddClientForm> {
  final _name = TextEditingController();
  final _description = TextEditingController();
  final _webhook = TextEditingController();
  final _slug = TextEditingController();
  final _tenantId = TextEditingController(text: newObjectId());
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _slugTouched = false;
  String _category = 'doctor';
  String _formError = '';
  bool _saving = false;

  @override
  void dispose() {
    for (final c in [_name, _description, _webhook, _slug, _tenantId, _email, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  // Rewrites a field's text and keeps the caret at the end.
  void _set(TextEditingController c, String v) {
    if (c.text == v) return;
    c.value = TextEditingValue(text: v, selection: TextSelection.collapsed(offset: v.length));
  }

  // The slug follows the name until it is edited by hand, then it stays put.
  void _onName(String name) {
    if (!_slugTouched) _set(_slug, slugify(name));
  }

  Future<void> _create() async {
    setState(() => _formError = '');
    final name = _name.text.trim(), email = _email.text.trim();
    String? err;
    if (name.isEmpty) {
      err = 'Client name is required.';
    } else if (_slug.text.length < 3) {
      err = 'Slug must be at least 3 characters.';
    } else if (email.isEmpty) {
      err = 'Admin email is required.';
    } else if (_password.text.length < 6) {
      err = 'Password must be at least 6 characters.';
    }
    if (err != null) return setState(() => _formError = err!);

    setState(() => _saving = true);
    try {
      await ref.read(clientsProvider.notifier).create({
        'name': name,
        'description': _description.text.trim(),
        'waWebhookUrl': _webhook.text.trim(),
        'slug': _slug.text,
        'tenantId': _tenantId.text,
        'category': _category,
        'email': email,
        'password': _password.text,
      });
      if (!mounted) return;
      showToast(context, '$name can now log in with $email');
      setState(() => _saving = false);
      Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _formError = '$e');
    } finally {
      if (mounted && _saving) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return _SheetForm(
      saving: _saving,
      fields: [
        SmallField(
          label: 'Client name',
          child: PlainInput(controller: _name, hint: 'e.g. City Clinic', autofocus: true, onChanged: _onName),
        ),
        _gap,
        ValueListenableBuilder(
          valueListenable: _description,
          builder: (_, v, __) => SmallField(
            label: 'Business description — what they do, in their own words',
            hint: 'Optional · ${500 - v.text.length} characters left',
            child: PlainInput(
              controller: _description,
              hint: 'e.g. A 6-doctor family clinic in Salt Lake taking walk-ins and scheduled consultations.',
              maxLines: 6,
              minLines: 3,
              maxLength: 500,
            ),
          ),
        ),
        _gap,
        SmallField(
          label: 'WhatsApp send webhook — their own n8n flow',
          hint: 'Optional · this is what lets them send templates and replies. Until it is set, sending is '
              "off for this client — nothing goes out through another client's number.",
          child: PlainInput(
            controller: _webhook,
            hint: 'https://n8n.example.com/webhook/their-flow',
            keyboardType: TextInputType.url,
          ),
        ),
        _gap,
        SmallField(
          label: 'Category — decides which interface they get',
          child: Column(
            children: [
              for (final (value, label, ui, _) in clientCategories) ...[
                _CategoryOption(
                  label: label,
                  ui: ui,
                  selected: _category == value,
                  onTap: () => setState(() => _category = value),
                ),
                const SizedBox(height: 8),
              ],
            ],
          ),
        ),
        const SizedBox(height: 8),
        SmallField(
          label: 'Admin email — their login',
          child: PlainInput(controller: _email, hint: 'admin@cityclinic.com', keyboardType: TextInputType.emailAddress),
        ),
        _gap,
        SmallField(
          label: 'Password',
          child: PlainInput(controller: _password, hint: 'At least 6 characters'),
        ),
        _gap,
        SmallField(
          label: 'Tenant slug',
          child: PlainInput(
            controller: _slug,
            mono: true,
            onChanged: (v) {
              _slugTouched = true;
              _set(_slug, slugify(v));
            },
          ),
        ),
        _gap,
        SmallField(
          label: 'Tenant id',
          child: PlainInput(
            controller: _tenantId,
            mono: true,
            fontSize: 12,
            onChanged: (v) => _set(_tenantId, v.trim()),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'Both are auto-filled and can be overwritten now, but neither can be changed later — '
          'the slug ends up in booking links and inbound webhook routing.',
          style: TextStyle(fontSize: 11, color: c.mutedForeground),
        ),
        if (_formError.isNotEmpty) ...[_gap, FormErrorLine(_formError)],
      ],
      actions: SheetActions(children: [
        Btn(label: 'Cancel', variant: BtnVariant.outline, expand: true, onPressed: _saving ? null : () => Navigator.of(context).pop()),
        Btn(
          label: _saving ? 'Creating…' : 'Create client',
          icon: LucideIcons.plus,
          expand: true,
          onPressed: _saving ? null : _create,
        ),
      ]),
    );
  }
}

class _CategoryOption extends StatelessWidget {
  const _CategoryOption({required this.label, required this.ui, required this.selected, required this.onTap});
  final String label, ui;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: selected ? Brand.secondary.withValues(alpha: 0.08) : Colors.transparent,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: selected ? Brand.secondary : c.border),
          ),
          child: Row(
            children: [
              Expanded(child: Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600))),
              const SizedBox(width: 8),
              Text(ui, style: TextStyle(fontSize: 11, color: c.mutedForeground)),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Rename / webhook / reset password ────────────────────────────────────────

class _EditClientForm extends ConsumerStatefulWidget {
  const _EditClientForm({required this.client});
  final Client client;

  @override
  ConsumerState<_EditClientForm> createState() => _EditClientFormState();
}

class _EditClientFormState extends ConsumerState<_EditClientForm> {
  late final _name = TextEditingController(text: widget.client.name);
  late final _webhook = TextEditingController(text: widget.client.waWebhookUrl);
  final _password = TextEditingController();
  late bool _scoring = widget.client.leadScoringEnabled;
  // The platform tenant is not one of the products, so it starts on a sellable one.
  late String _category = widget.client.category == 'platform' ? 'realestate' : widget.client.category;
  String _formError = '';
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _webhook.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final editing = widget.client;
    setState(() => _formError = '');
    // Only what changed is sent, as the web does.
    final body = <String, dynamic>{};
    final name = _name.text.trim(), webhook = _webhook.text.trim();
    if (name.isNotEmpty && name != editing.name) body['name'] = name;
    if (webhook != editing.waWebhookUrl) body['waWebhookUrl'] = webhook;
    if (_scoring != editing.leadScoringEnabled) body['leadScoringEnabled'] = _scoring;
    if (_category != editing.category) body['category'] = _category;
    if (_password.text.isNotEmpty) {
      if (_password.text.length < 6) return setState(() => _formError = 'Password must be at least 6 characters.');
      body['password'] = _password.text;
    }
    if (body.isEmpty) return Navigator.of(context).pop();

    setState(() => _saving = true);
    try {
      await ref.read(clientsProvider.notifier).updateClient(editing.id, body);
      if (!mounted) return;
      showToast(
        context,
        body.containsKey('category')
            ? 'Moved to ${categoryFullLabel(_category)}'
            : body.containsKey('password')
                ? 'Password reset'
                : body.containsKey('leadScoringEnabled')
                    ? 'Lead scoring ${_scoring ? 'switched on' : 'switched off'}'
                    : body.containsKey('waWebhookUrl')
                        ? 'WhatsApp sending updated'
                        : 'Client renamed',
      );
      setState(() => _saving = false);
      Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _formError = '$e');
    } finally {
      if (mounted && _saving) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cl = widget.client;
    final moved = _category != cl.category;
    final linkMoves = bookingUrl(cl.slug, _category) != bookingUrl(cl.slug, cl.category);

    return _SheetForm(
      saving: _saving,
      fields: [
        // The slug and the login, so it is clear which account is being edited.
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(999)),
              child: Text(cl.slug,
                  style: TextStyle(
                      fontSize: 11, fontWeight: FontWeight.w600, fontFamily: 'monospace', color: c.mutedForeground)),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(cl.adminEmail.isEmpty ? 'No admin user' : cl.adminEmail,
                  overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
            ),
          ],
        ),
        _gap,
        SmallField(label: 'Client name', child: PlainInput(controller: _name)),
        _gap,

        // ── Which product they are on ──
        SmallField(
          label: 'Category — which interface they get',
          child: Column(
            children: [
              for (final (value, _, _, note) in clientCategories) ...[
                _CategoryChoice(
                  label: categoryFullLabel(value),
                  note: note,
                  selected: _category == value,
                  current: cl.category == value,
                  onTap: _saving ? null : () => setState(() => _category = value),
                ),
                const SizedBox(height: 6),
              ],
            ],
          ),
        ),
        if (moved) ...[
          const SizedBox(height: 4),
          _AmberNote(
            'Their screens change the next time the app comes back to the foreground. The slug stays as it is, so '
            'inbound messages keep arriving'
            '${linkMoves ? ' — but their public booking link moves to ${bookingUrl(cl.slug, _category)}.' : ', and their booking link is unchanged.'}',
          ),
        ],
        _gap,

        // ── Sending ──
        SmallField(
          label: 'WhatsApp send webhook',
          hint: cl.waWebhookFromEnv
              ? 'The .env entry wins over anything typed here.'
              : 'Empty turns sending off for this client.',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (cl.waWebhookFromEnv) ...[
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(
                    color: c.muted,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: c.border),
                  ),
                  child: Text('Set in the server .env',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.mutedForeground)),
                ),
                const SizedBox(height: 6),
              ],
              PlainInput(
                controller: _webhook,
                hint: 'https://n8n.example.com/webhook/their-flow',
                keyboardType: TextInputType.url,
              ),
            ],
          ),
        ),
        _gap,

        // ── Lead scoring ──
        _ScoringCard(on: _scoring, onChanged: _saving ? null : (v) => setState(() => _scoring = v)),
        _gap,

        // ── Access ──
        SmallField(
          label: 'New password for ${cl.adminEmail.isEmpty ? 'the admin' : cl.adminEmail}',
          child: PlainInput(controller: _password, hint: 'Leave blank to keep the current one'),
        ),
        if (_formError.isNotEmpty) ...[_gap, FormErrorLine(_formError)],
      ],
      actions: SheetActions(children: [
        Btn(
          label: 'Cancel',
          variant: BtnVariant.outline,
          expand: true,
          onPressed: _saving ? null : () => Navigator.of(context).pop(),
        ),
        Btn(label: _saving ? 'Saving…' : 'Save changes', expand: true, onPressed: _saving ? null : _save),
      ]),
    );
  }
}

/// A category in the edit sheet: a radio dot, the label, what it gives them,
/// and a "Current" badge on the one they are on now.
class _CategoryChoice extends StatelessWidget {
  const _CategoryChoice({
    required this.label,
    required this.note,
    required this.selected,
    required this.current,
    required this.onTap,
  });
  final String label, note;
  final bool selected, current;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: selected ? c.primary.withValues(alpha: 0.05) : Colors.transparent,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: selected ? c.primary : c.border),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                margin: const EdgeInsets.only(top: 2),
                width: 16,
                height: 16,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: selected ? c.primary : null,
                  border: Border.all(color: selected ? c.primary : c.border),
                ),
                child: selected ? Icon(LucideIcons.check, size: 11, color: c.primaryForeground) : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 1),
                    Text(note, style: TextStyle(fontSize: 11, height: 1.3, color: c.mutedForeground)),
                  ],
                ),
              ),
              if (current) ...[
                const SizedBox(width: 8),
                Container(
                  margin: const EdgeInsets.only(top: 2),
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(999)),
                  child: Text('Current',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.mutedForeground)),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// The amber warning the web shows once a category has been changed.
class _AmberNote extends StatelessWidget {
  const _AmberNote(this.text);
  final String text;

  @override
  Widget build(BuildContext context) {
    final dark = isDark(context);
    final fg = dark ? Tw.amber200 : Tw.amber900;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: dark ? Tw.amber950.withValues(alpha: 0.3) : Tw.amber50,
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: dark ? Tw.amber900 : Tw.amber200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: Icon(LucideIcons.circleAlert, size: 14, color: fg),
          ),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(fontSize: 11, height: 1.5, color: fg))),
        ],
      ),
    );
  }
}

/// "Read their chats and score their leads", with the On/Off pill.
class _ScoringCard extends StatelessWidget {
  const _ScoringCard({required this.on, required this.onChanged});
  final bool on;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = isDark(context);
    return Material(
      color: on ? c.primary.withValues(alpha: 0.05) : Colors.transparent,
      borderRadius: BorderRadius.circular(Radii.lg),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: onChanged == null ? null : () => onChanged!(!on),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: on ? c.primary.withValues(alpha: 0.4) : c.border),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Flexible(
                          child: Text('Read their chats and score their leads',
                              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: on ? (dark ? Tw.emerald950.withValues(alpha: 0.4) : Tw.emerald50) : c.muted,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                                color: on ? (dark ? Tw.emerald950 : const Color(0xFFA7F3D0)) : c.border),
                          ),
                          child: Text(on ? 'On' : 'Off',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: on ? (dark ? Brand.emerald400 : Tw.emerald700) : c.mutedForeground,
                              )),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'The scheme reads property enquiries. Off for anyone else — no scores, and no model '
                      'calls to pay for.',
                      style: TextStyle(fontSize: 11, height: 1.5, color: c.mutedForeground),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              AppSwitch(value: on, onChanged: onChanged),
            ],
          ),
        ),
      ),
    );
  }
}
