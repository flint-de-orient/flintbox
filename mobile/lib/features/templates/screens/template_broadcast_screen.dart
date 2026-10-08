import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/template_models.dart';
import '../data/templates_api.dart';
import '../widgets/template_widgets.dart';
import '../widgets/whatsapp_preview.dart';

// components/templates/TemplateBroadcast.tsx as a full screen: pick an approved
// template and the people who should get it, then confirm with the preview.
//
// Each send goes out through the tenant's own outbound webhook — the same one
// the inbox uses — so nothing here can post through another tenant's number.

// How many webhook calls are in flight at once. The n8n flow is sequential per
// number anyway; a small window keeps a long list moving without flooding it.
const _concurrency = 3;

class TemplateBroadcastScreen extends ConsumerStatefulWidget {
  const TemplateBroadcastScreen({super.key});

  @override
  ConsumerState<TemplateBroadcastScreen> createState() => _TemplateBroadcastScreenState();
}

class _TemplateBroadcastScreenState extends ConsumerState<TemplateBroadcastScreen> {
  String _templateId = '';
  String _query = '';
  final _picked = <String>{};
  /// Sent so far while a send runs; null when idle. The confirm sheet listens to it.
  final _progress = ValueNotifier<int?>(null);
  final _plain = Dio(BaseOptions(connectTimeout: const Duration(seconds: 15), receiveTimeout: const Duration(seconds: 30)));

  @override
  void dispose() {
    _progress.dispose();
    _plain.close();
    super.dispose();
  }

  bool get _sending => _progress.value != null;

  List<Recipient> _filter(List<Recipient> all) {
    final term = _query.trim().toLowerCase();
    if (term.isEmpty) return all;
    final d = digitsOnly(term);
    return all
        .where((r) => r.name.toLowerCase().contains(term) || r.number.contains(d.isNotEmpty ? d : term))
        .toList();
  }

  void _toggle(String number) => setState(() => _picked.contains(number) ? _picked.remove(number) : _picked.add(number));

  void _toggleAll(List<Recipient> shown, bool allShownPicked) => setState(() {
        for (final r in shown) {
          allShownPicked ? _picked.remove(r.number) : _picked.add(r.number);
        }
      });

  String _people(int n) => n == 1 ? 'person' : 'people';

  Future<void> _send(MessageTemplate template, String webhook, List<Recipient> all, BuildContext sheetCtx) async {
    final queue = all.where((r) => _picked.contains(r.number)).toList();
    _progress.value = 0;
    setState(() {});

    var ok = 0, failed = 0;
    Future<void> worker() async {
      while (queue.isNotEmpty) {
        final r = queue.removeAt(0);
        try {
          await sendTemplateTo(_plain, webhook, template, r);
          ok++;
        } catch (_) {
          failed++;
        }
        _progress.value = (_progress.value ?? 0) + 1;
      }
    }

    await Future.wait(List.generate(queue.length < _concurrency ? queue.length : _concurrency, (_) => worker()));

    _progress.value = null;
    if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
    if (!mounted) return;
    if (failed == 0) {
      showToast(context, 'Sent to $ok ${_people(ok)}');
    } else if (ok == 0) {
      showToast(context, 'Could not send — check the WhatsApp connection and try again', error: true);
    } else {
      showWarningToast(context, 'Sent to $ok, $failed failed');
    }
    setState(_picked.clear);
  }

  // Last look before it goes out to everyone.
  void _confirm(MessageTemplate template, String webhook, List<Recipient> all) {
    final count = _picked.length;
    showAppSheet<void>(
      context,
      title: 'Send to $count ${_people(count)}?',
      description: '${template.name} goes out on WhatsApp straight away. It cannot be unsent.',
      builder: (ctx) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            WhatsAppPreview.of(template),
            const SizedBox(height: 16),
            ValueListenableBuilder<int?>(
              valueListenable: _progress,
              builder: (_, sent, __) => Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  Btn(
                    label: 'Cancel',
                    variant: BtnVariant.outline,
                    onPressed: sent != null ? null : () => Navigator.of(ctx).pop(),
                  ),
                  const SizedBox(width: 8),
                  Btn(
                    label: sent != null ? 'Sending $sent/$count' : 'Send now',
                    icon: LucideIcons.send,
                    loading: sent != null,
                    onPressed: () => _send(template, webhook, all, ctx),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final templatesAsync = ref.watch(templatesProvider);
    final templates = templatesAsync.valueOrNull ?? const <MessageTemplate>[];
    final approved = templates.where((t) => t.status == 'APPROVED').toList();
    // Keep a template selected as the list changes (a new approval, a removal).
    final template = approved.where((t) => t.id == _templateId).firstOrNull ?? approved.firstOrNull;
    // Read from the server, so a webhook set after login enables sending.
    final webhook =
        ref.watch(whatsappWebhookProvider).valueOrNull ?? sessionWebhook(ref.watch(authProvider).session);
    final recipientsAsync = ref.watch(recipientsProvider);
    final recipients = recipientsAsync.valueOrNull ?? const <Recipient>[];
    final rows = _filter(recipients);
    final allShownPicked = rows.isNotEmpty && rows.every((r) => _picked.contains(r.number));

    // A client may reuse a name, so a repeated one carries the day it was
    // written — otherwise the list would offer the same word twice.
    String labelFor(MessageTemplate t) {
      if (approved.where((x) => x.name == t.name).length <= 1) return t.name;
      final d = DateTime.tryParse(t.createdAt)?.toLocal();
      return d == null ? t.name : '${t.name} · ${DateFormat('d MMM').format(d)}';
    }

    final n = _picked.length;
    final canSend = template != null && n > 0 && webhook.isNotEmpty && !_sending;

    Widget body;
    if (templatesAsync.isLoading && !templatesAsync.hasValue) {
      body = const LoadingState();
    } else if (approved.isEmpty) {
      body = const Padding(
        padding: EdgeInsets.all(16),
        child: Callout('A template can be sent once it has been verified. Yours is still being reviewed.',
            icon: LucideIcons.circleAlert),
      );
    } else {
      body = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (webhook.isEmpty) ...[
                  const Callout('WhatsApp sending is not set up for this account yet.', icon: LucideIcons.circleAlert),
                  const SizedBox(height: 12),
                ],
                const CapsLabel('Template'),
                const SizedBox(height: 6),
                AppSelect<String>(
                  value: template?.id,
                  items: [for (final t in approved) (t.id, labelFor(t))],
                  onChanged: _sending ? null : (v) => setState(() => _templateId = v ?? _templateId),
                ),
              ],
            ),
          ),
          // ── Recipients ──
          Container(
            padding: const EdgeInsets.fromLTRB(8, 4, 16, 8),
            decoration: BoxDecoration(
              border: Border(top: BorderSide(color: c.border), bottom: BorderSide(color: c.border)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Checkbox(
                      value: allShownPicked,
                      activeColor: c.primary,
                      checkColor: c.primaryForeground,
                      onChanged: rows.isEmpty ? null : (_) => _toggleAll(rows, allShownPicked),
                    ),
                    GestureDetector(
                      onTap: rows.isEmpty ? null : () => _toggleAll(rows, allShownPicked),
                      child: const Text('Select all', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                    ),
                    const Spacer(),
                    Text('$n of ${recipients.length} selected',
                        style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                  ],
                ),
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: SearchField(hint: 'Search name or number…', onChanged: (v) => setState(() => _query = v)),
                ),
              ],
            ),
          ),
          Expanded(
            child: recipientsAsync.isLoading && !recipientsAsync.hasValue
                ? const LoadingState()
                : rows.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.all(32),
                        child: Text(
                          recipients.isEmpty ? 'No customers or WhatsApp contacts yet.' : 'Nobody matches that search.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 13, color: c.mutedForeground),
                        ),
                      )
                    : RefreshIndicator(
                        color: Brand.secondary,
                        onRefresh: () => ref.refresh(recipientsProvider.future),
                        child: ListView.separated(
                          physics: const AlwaysScrollableScrollPhysics(),
                          itemCount: rows.length,
                          separatorBuilder: (_, __) => Divider(height: 1, color: c.border.withValues(alpha: 0.6)),
                          itemBuilder: (_, i) => _RecipientRow(
                            recipient: rows[i],
                            picked: _picked.contains(rows[i].number),
                            onTap: () => _toggle(rows[i].number),
                          ),
                        ),
                      ),
          ),
        ],
      );
    }

    return Scaffold(
      backgroundColor: c.card,
      appBar: const FullScreenHeader(
        title: 'Send a template',
        subtitle:
            'Pick an approved template and the people who should get it — your customers and everyone you have a WhatsApp chat with.',
      ),
      body: body,
      bottomNavigationBar: approved.isEmpty
          ? null
          : BottomBar(
              children: [
                Expanded(
                  child: Btn(
                    label: 'Send to ${n == 0 ? '…' : n} ${_people(n)}',
                    icon: LucideIcons.send,
                    expand: true,
                    onPressed: canSend ? () => _confirm(template, webhook, recipients) : null,
                  ),
                ),
              ],
            ),
    );
  }
}

class _RecipientRow extends StatelessWidget {
  const _RecipientRow({required this.recipient, required this.picked, required this.onTap});
  final Recipient recipient;
  final bool picked;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final r = recipient;
    final customer = r.source == 'customer';
    final dark = isDark(context);
    final (Color bg, Color fg, Color border) = customer
        ? (dark
            ? (const Color(0xFF022C22).withValues(alpha: 0.4), const Color(0xFF6EE7B7), const Color(0xFF064E3B))
            : (const Color(0xFFECFDF5), const Color(0xFF047857), const Color(0xFFA7F3D0)))
        : (c.muted.withValues(alpha: 0.4), c.mutedForeground, c.border);

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(8, 6, 16, 6),
        child: Row(
          children: [
            Checkbox(
              value: picked,
              activeColor: c.primary,
              checkColor: c.primaryForeground,
              onChanged: (_) => onTap(),
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    r.name.isNotEmpty ? r.name : 'No name',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: r.name.isNotEmpty ? c.foreground : c.mutedForeground,
                    ),
                  ),
                  Text(r.number, style: mono(size: 11, color: c.mutedForeground)),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Container(
              width: 72,
              padding: const EdgeInsets.symmetric(vertical: 2),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: bg,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: border),
              ),
              child: Text(customer ? 'Customer' : 'Contact',
                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: fg)),
            ),
          ],
        ),
      ),
    );
  }
}
