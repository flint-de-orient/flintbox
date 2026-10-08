import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../data/customers.dart';
import 'caps_label.dart';

// The Add and Edit dialogs of pages/RealEstateCustomers.tsx, as bottom sheets.
// Neither can be dismissed while a save is in flight, as on the web.

/// "Add a customer". Resolves to the saved customer, or null if cancelled.
Future<Customer?> showAddCustomerSheet(BuildContext context, CustomersApi api) => showAppSheet<Customer>(
      context,
      title: 'Add a customer',
      description: 'Someone who already buys from you — not a new lead.',
      builder: (_) => _CustomerForm(api: api),
    );

/// Edit a customer's details or append a note. Resolves to the saved customer.
Future<Customer?> showEditCustomerSheet(BuildContext context, CustomersApi api, Customer c, String author) =>
    showAppSheet<Customer>(
      context,
      title: c.customerName.isEmpty ? 'Customer' : c.customerName,
      description: '${c.customerId} · ${sourceLabel[c.source] ?? c.source}',
      builder: (_) => _CustomerForm(api: api, editing: c, author: author),
    );

class _CustomerForm extends StatefulWidget {
  const _CustomerForm({required this.api, this.editing, this.author = ''});
  final CustomersApi api;
  final Customer? editing;
  final String author;

  @override
  State<_CustomerForm> createState() => _CustomerFormState();
}

class _CustomerFormState extends State<_CustomerForm> {
  late final _name = TextEditingController(text: widget.editing?.customerName ?? '');
  late final _id = TextEditingController(text: widget.editing?.customerId ?? '');
  late final _email = TextEditingController(text: widget.editing?.email ?? '');
  late final _company = TextEditingController(text: widget.editing?.company ?? '');
  late final _note = TextEditingController(text: widget.editing?.note ?? '');
  final _newNote = TextEditingController();
  late String _channel = widget.editing?.channel ?? 'whatsapp';
  String _formError = '';
  bool _saving = false;

  bool get _isEdit => widget.editing != null;

  @override
  void dispose() {
    for (final t in [_name, _id, _email, _company, _note, _newNote]) {
      t.dispose();
    }
    super.dispose();
  }

  Future<void> _saveNew() async {
    setState(() => _formError = '');
    if (_id.text.trim().isEmpty) return setState(() => _formError = "The customer's number is required.");
    if (normaliseCustomerId(_id.text, _channel) == null) {
      return setState(() => _formError =
          _channel == 'email' ? 'That email address does not look right.' : 'That number does not look right.');
    }
    setState(() => _saving = true);
    try {
      final saved = await widget.api.create({
        'customer_name': _name.text,
        'customer_id': _id.text,
        'channel': _channel,
        'email': _email.text,
        'company': _company.text,
        'note': _note.text,
      });
      if (!mounted) return;
      showToast(context, '${saved.customerName.isNotEmpty ? saved.customerName : saved.customerId} added');
      Navigator.of(context).pop(saved);
    } catch (e) {
      if (mounted) setState(() => _formError = customerError(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _saveEdit() async {
    final editing = widget.editing!;
    setState(() {
      _formError = '';
      _saving = true;
    });
    try {
      final note = _newNote.text.trim();
      final saved = await widget.api.update(editing.id, {
        'customer_name': _name.text,
        'email': _email.text,
        'company': _company.text,
        'note': _note.text,
        if (note.isNotEmpty) 'addNote': {'text': note, 'author': widget.author, 'type': 'message'},
      });
      if (!mounted) return;
      showToast(context, 'Customer updated');
      Navigator.of(context).pop(saved);
    } catch (e) {
      if (mounted) setState(() => _formError = customerError(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _field(String label, TextEditingController ctl, {String? hint, bool autofocus = false, String? help}) =>
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CapsLabel(label, size: 10),
          const SizedBox(height: 4),
          TextField(
            controller: ctl,
            enabled: !_saving,
            autofocus: autofocus,
            style: const TextStyle(fontSize: 14),
            keyboardType: label.startsWith('WhatsApp')
                ? TextInputType.phone
                : (label.toLowerCase().startsWith('email') ? TextInputType.emailAddress : null),
            decoration: InputDecoration(hintText: hint),
          ),
          if (help != null) ...[
            const SizedBox(height: 4),
            Text(help, style: TextStyle(fontSize: 11, color: context.colors.mutedForeground)),
          ],
        ],
      );

  Widget _gap() => const SizedBox(height: 12);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final editing = widget.editing;

    return PopScope(
      canPop: !_saving,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (!_isEdit) ...[
              _field('Customer name', _name, hint: 'e.g. Rahul Sharma'),
              _gap(),
              const CapsLabel('Channel', size: 10),
              const SizedBox(height: 4),
              AppSelect<String>(
                value: _channel,
                items: [for (final ch in customerChannels) (ch, ch[0].toUpperCase() + ch.substring(1))],
                onChanged: _saving ? null : (v) => setState(() => _channel = v ?? 'whatsapp'),
              ),
              _gap(),
              _field(
                _channel == 'email' ? 'Email address *' : 'WhatsApp / phone number *',
                _id,
                hint: _channel == 'email' ? 'rahul@example.com' : '9876543210',
                autofocus: true,
                help: _channel == 'email' ? null : 'A 10-digit number gets +91 added automatically, so it matches your chats.',
              ),
              _gap(),
              _field('Email', _email, hint: 'optional'),
              _gap(),
              _field('Company', _company, hint: 'optional'),
              _gap(),
              _field('Note', _note, hint: 'e.g. Bought Flat A-402'),
            ] else ...[
              _field('Customer name', _name),
              _gap(),
              _field('Email', _email),
              _gap(),
              _field('Company', _company),
              _gap(),
              _field('Note', _note),
              if (editing!.notes.isNotEmpty) ...[
                _gap(),
                const CapsLabel('Timeline', size: 10),
                const SizedBox(height: 4),
                Container(
                  constraints: const BoxConstraints(maxHeight: 160),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(Radii.lg),
                    border: Border.all(color: c.border),
                  ),
                  child: ListView.separated(
                    shrinkWrap: true,
                    padding: const EdgeInsets.all(12),
                    itemCount: editing.notes.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, i) {
                      final n = editing.notes[editing.notes.length - 1 - i];
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(n.text, style: TextStyle(fontSize: 12, color: c.foreground)),
                          Text('${n.author.isNotEmpty ? '${n.author} · ' : ''}${formatRelative(n.at)}',
                              style: TextStyle(fontSize: 10, color: c.mutedForeground)),
                        ],
                      );
                    },
                  ),
                ),
              ],
              _gap(),
              _field('Add a note', _newNote, hint: 'e.g. Called about the second unit'),
            ],
            if (_formError.isNotEmpty) ...[_gap(), InlineError(_formError)],
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                Btn(
                  label: 'Cancel',
                  variant: BtnVariant.outline,
                  onPressed: _saving ? null : () => Navigator.of(context).pop(),
                ),
                const SizedBox(width: 8),
                Btn(
                  label: _saving ? 'Saving…' : (_isEdit ? 'Save changes' : 'Add customer'),
                  icon: _isEdit ? LucideIcons.check : LucideIcons.plus,
                  loading: _saving,
                  onPressed: _isEdit ? _saveEdit : _saveNew,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
