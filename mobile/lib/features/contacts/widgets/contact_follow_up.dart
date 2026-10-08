import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/follow_up.dart';
import 'notes_sheet.dart';

/// components/ContactFollowUp.tsx — compact follow-up control (status + notes)
/// for one contact, used in a chat header. Reads and writes the shared,
/// tenant-scoped /contact-status store, so it stays in step with Contacts.
///
/// Usage: `ContactFollowUp(channel: 'whatsapp', contactId: number, contactName: name)`.
class ContactFollowUp extends ConsumerStatefulWidget {
  const ContactFollowUp({super.key, required this.channel, required this.contactId, this.contactName = ''});
  final String channel;
  final String contactId;

  /// Stored alongside the status so call-back reminders can name the person.
  final String contactName;

  @override
  ConsumerState<ContactFollowUp> createState() => _ContactFollowUpState();
}

class _ContactFollowUpState extends ConsumerState<ContactFollowUp> {
  String _status = 'not_contacted';
  List<NoteEntry> _notes = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ContactFollowUp old) {
    super.didUpdateWidget(old);
    if (old.channel != widget.channel || old.contactId != widget.contactId) _load();
  }

  Future<void> _load() async {
    if (widget.contactId.isEmpty) return;
    try {
      final res = await ref.read(apiProvider).dio.get('/contact-status');
      if (res.data is! List || !mounted) return;
      final row = (res.data as List)
          .map((r) => Map<String, dynamic>.from(r as Map))
          .where((s) => s['channel'] == widget.channel && '${s['contactId']}' == widget.contactId)
          .firstOrNull;
      final fu = row == null ? const FollowUp() : followUpFromRow(row);
      setState(() {
        _status = fu.status;
        _notes = fu.notes;
      });
    } catch (_) {}
  }

  String get _userName {
    final n = ref.read(authProvider).session?.name ?? '';
    return n.isEmpty ? 'Admin' : n;
  }

  Future<void> _save({required String status, List<NoteEntry>? notes, required String failMsg}) async {
    try {
      await saveFollowUp(
        ref.read(apiProvider).dio,
        channel: widget.channel,
        contactId: widget.contactId,
        contactName: widget.contactName,
        status: status,
        notes: notes,
        contactedBy: _userName,
      );
    } catch (_) {
      if (mounted) showToast(context, failMsg, error: true);
    }
  }

  void _open() {
    showNotesSheet(
      context,
      status: _status,
      notes: _notes,
      userName: _userName,
      showStatus: true,
      onStatusChange: (s) {
        setState(() => _status = s);
        _save(status: s, failMsg: "Couldn't update status");
      },
      onPersist: (ns, s) {
        setState(() => _notes = ns);
        _save(status: s, notes: ns, failMsg: "Couldn't save note");
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Tooltip(
      message: 'Notes & status',
      child: InkResponse(
        onTap: _open,
        radius: 20,
        child: SizedBox(
          width: 36,
          height: 36,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Icon(LucideIcons.notebookPen, size: 21, color: c.mutedForeground),
              if (_notes.isNotEmpty)
                Positioned(
                  right: -2,
                  top: -2,
                  child: Container(
                    constraints: const BoxConstraints(minWidth: 14),
                    height: 14,
                    padding: const EdgeInsets.symmetric(horizontal: 3),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFF10B981),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: c.background),
                    ),
                    child: Text(
                      '${_notes.length}',
                      style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: Colors.white, height: 1),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
