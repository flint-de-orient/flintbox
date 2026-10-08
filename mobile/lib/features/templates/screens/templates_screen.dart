import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/api/api_client.dart';
import '../../../core/socket/socket_service.dart';
import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../../auth/auth_controller.dart';
import '../data/template_models.dart';
import '../data/templates_api.dart';
import '../widgets/template_widgets.dart';
import '../widgets/whatsapp_preview.dart';

// pages/Templates.tsx. The desktop card grid becomes a single column of cards;
// the builder and the broadcast panel are full screens pushed over the shell,
// and the view / remove / "submitted" dialogs are bottom sheets.
class TemplatesScreen extends ConsumerStatefulWidget {
  const TemplatesScreen({super.key});

  @override
  ConsumerState<TemplatesScreen> createState() => _TemplatesScreenState();
}

class _TemplatesScreenState extends ConsumerState<TemplatesScreen> {
  String _query = '';
  void Function()? _offReviewed;

  @override
  void initState() {
    super.initState();
    // The platform panel emits this when it reviews a template; the server
    // comment says the client's template list refetches on it.
    _offReviewed = ref.read(socketProvider)?.on('template_reviewed', (_) {
      if (mounted) ref.read(templatesProvider.notifier).reload();
    });
  }

  @override
  void dispose() {
    _offReviewed?.call();
    super.dispose();
  }

  List<MessageTemplate> _filter(List<MessageTemplate> all) {
    final term = _query.trim().toLowerCase();
    if (term.isEmpty) return all;
    return all
        .where((t) => [t.name, t.body, t.headerText, t.footer].any((v) => v.toLowerCase().contains(term)))
        .toList();
  }

  Future<void> _openBuilder(MessageTemplate? template) async {
    final saved = await context.push<MessageTemplate>('/templates/builder', extra: template);
    if (saved == null || !mounted) return;
    ref.read(templatesProvider.notifier).upsert(saved);
    _showSaved(saved, edited: template != null);
  }

  // Post-submit notice: every template is reviewed before it can be sent, and
  // an edit goes back through the same queue.
  void _showSaved(MessageTemplate t, {required bool edited}) {
    showAppSheet<void>(
      context,
      title: edited ? 'Changes sent for verification' : 'Template submitted',
      description: edited
          ? '${t.name} has been saved and sent to our team as a fresh verification request.'
          : '${t.name} has been saved and sent for review.',
      builder: (ctx) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Callout(
              edited
                  ? "An edited template is verified again from scratch: the request is now with the FlintBox team, who check it against Meta's guidelines and may ask you to change the wording, buttons or category. It usually takes a few minutes, but can take up to 24 hours."
                  : "The template text may need some changes to meet Meta's verification guidelines. Meta checks every WhatsApp template before it can be sent, so the wording, buttons or category may have to be adjusted before it is approved. Review usually takes a few minutes, but can take up to 24 hours.",
              icon: LucideIcons.circleAlert,
            ),
            const SizedBox(height: 16),
            Align(
              alignment: Alignment.centerRight,
              child: Btn(label: 'Got it', onPressed: () => Navigator.of(ctx).pop()),
            ),
          ],
        ),
      ),
    );
  }

  void _view(MessageTemplate t) {
    showAppSheet<void>(
      context,
      title: t.name,
      description: 'Created ${formatRelative(t.createdAt)} · updated ${formatRelative(t.updatedAt)}',
      builder: (ctx) => _TemplateDetails(
        template: t,
        onEdit: t.deleteRequested
            ? null
            : () {
                Navigator.of(ctx).pop();
                _openBuilder(t);
              },
      ),
    );
  }

  void _remove(MessageTemplate t) {
    showAppSheet<void>(
      context,
      title: 'Ask us to remove this template?',
      description:
          'Our team deletes ${t.name} from WhatsApp first, so it will stay here until that is done. Messages already sent are not affected.',
      builder: (_) => _RemoveSheet(template: t),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final async = ref.watch(templatesProvider);
    final notifier = ref.read(templatesProvider.notifier);

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openBuilder(null),
        backgroundColor: c.primary,
        foregroundColor: c.primaryForeground,
        icon: const Icon(LucideIcons.notebookPen, size: 18),
        label: const Text('Create template', style: TextStyle(fontWeight: FontWeight.w500)),
      ),
      body: AsyncBody<List<MessageTemplate>>(
        value: async,
        onRetry: () => ref.invalidate(templatesProvider),
        data: (templates) {
          final rows = _filter(templates);
          return PageBody(
            onRefresh: notifier.reload,
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
            children: [
              Text('WhatsApp message templates, built the way Meta expects them.',
                  style: TextStyle(fontSize: 13, color: c.mutedForeground)),
              const SizedBox(height: 12),
              SearchField(hint: 'Search templates…', onChanged: (v) => setState(() => _query = v)),
              const SizedBox(height: 12),
              if (rows.isEmpty)
                _EmptyTemplates(searching: templates.isNotEmpty, onCreate: () => _openBuilder(null))
              else
                for (final t in rows) ...[
                  _TemplateCard(
                    template: t,
                    onView: () => _view(t),
                    onEdit: () => _openBuilder(t),
                    onRemove: () => _remove(t),
                  ),
                  const SizedBox(height: 10),
                ],
              // Sending a verified template to several people at once.
              if (templates.isNotEmpty) ...[
                const SizedBox(height: 10),
                _BroadcastCard(templates: templates),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _EmptyTemplates extends StatelessWidget {
  const _EmptyTemplates({required this.searching, required this.onCreate});
  final bool searching;
  final VoidCallback onCreate;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    // rounded-xl border-dashed; Flutter has no dashed border, so a plain one.
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: Column(
        children: [
          Icon(LucideIcons.layoutTemplate, size: 32, color: c.mutedForeground.withValues(alpha: 0.5)),
          const SizedBox(height: 12),
          Text(searching ? 'No templates match your search' : 'No templates yet',
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
          if (!searching) ...[
            const SizedBox(height: 4),
            Text(
              'Build a message once, with an image and {{1}} placeholders for the details that change.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: c.mutedForeground),
            ),
            const SizedBox(height: 16),
            Btn(label: 'Create template', icon: LucideIcons.notebookPen, size: BtnSize.sm, onPressed: onCreate),
          ],
        ],
      ),
    );
  }
}

class _TemplateCard extends StatelessWidget {
  const _TemplateCard({required this.template, required this.onView, required this.onEdit, required this.onRemove});
  final MessageTemplate template;
  final VoidCallback onView, onEdit, onRemove;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = template;
    final dark = isDark(context);

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
        boxShadow: const [BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.04), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (t.headerFormat == 'IMAGE' && t.headerImage != null)
            SizedBox(
              height: 72,
              child: ColoredBox(
                color: c.muted,
                child: Image.network(fileUrl(t.headerImage!),
                    fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox.shrink()),
              ),
            ),
          InkWell(
            onTap: onView,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(t.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: mono(size: 13, weight: FontWeight.w600, color: c.foreground)),
                      ),
                      const SizedBox(width: 8),
                      TemplateStatusBadge(t.status, small: true),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text('${categoryLabel(t.category)} · ${t.language}'.toUpperCase(),
                      style: TextStyle(fontSize: 10, letterSpacing: 0.5, color: c.mutedForeground)),
                  if (t.headerFormat == 'TEXT' && t.headerText.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(renderWithSamples(t.headerText, t.headerSamples),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  ],
                  const SizedBox(height: 4),
                  Text(renderWithSamples(t.body, t.bodySamples),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 13, height: 1.4, color: c.mutedForeground)),
                  if (t.reviewNote.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Callout(
                      t.reviewNote,
                      tone: t.status == 'REJECTED' ? CalloutTone.red : CalloutTone.muted,
                      fontSize: 11,
                    ),
                  ],
                  const SizedBox(height: 8),
                  Text(
                    '${t.buttons.isNotEmpty ? '${t.buttons.length} button${t.buttons.length > 1 ? 's' : ''} · ' : ''}'
                    'Updated ${formatRelative(t.updatedAt)}',
                    style: TextStyle(fontSize: 11, color: c.mutedForeground),
                  ),
                ],
              ),
            ),
          ),
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
            child: Row(
              children: [
                Expanded(child: _CardAction(icon: LucideIcons.eye, label: 'View', onTap: onView)),
                // Editing re-opens verification, which the builder spells out.
                if (!t.deleteRequested) ...[
                  const SizedBox(width: 8),
                  Expanded(child: _CardAction(icon: LucideIcons.squarePen, label: 'Edit', onTap: onEdit)),
                ],
                const SizedBox(width: 8),
                if (t.deleteRequested)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Text('Removal requested',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w500,
                          color: dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309),
                        )),
                  )
                else
                  Tooltip(
                    message: 'Ask us to remove this template',
                    child: InkWell(
                      onTap: onRemove,
                      borderRadius: BorderRadius.circular(Radii.sm),
                      child: SizedBox(
                        width: 40,
                        height: 34,
                        child: Icon(LucideIcons.trash2, size: 15, color: c.mutedForeground),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CardAction extends StatelessWidget {
  const _CardAction({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.sm),
        child: Container(
          height: 34,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.sm),
            border: Border.all(color: c.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 14, color: c.foreground),
              const SizedBox(width: 6),
              Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
            ],
          ),
        ),
      ),
    );
  }
}

/// Read-only look at everything a template holds, with the WhatsApp preview.
class _TemplateDetails extends StatelessWidget {
  const _TemplateDetails({required this.template, required this.onEdit});
  final MessageTemplate template;
  final VoidCallback? onEdit;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = template;

    Widget row(String label, Widget value) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 84, child: Text(label, style: TextStyle(fontSize: 13, color: c.mutedForeground))),
              Expanded(child: DefaultTextStyle.merge(style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500), child: value)),
            ],
          ),
        );

    final Widget header = switch (t.headerFormat) {
      'TEXT' => Text('Text — ${t.headerText}'),
      'IMAGE' => t.headerImage == null
          ? const Text('Image')
          : GestureDetector(
              onTap: () => launchUrl(Uri.parse(fileUrl(t.headerImage!)), mode: LaunchMode.externalApplication),
              child: Text(t.headerImage!.name.isNotEmpty ? t.headerImage!.name : 'Open image',
                  style: TextStyle(color: c.primary, decoration: TextDecoration.underline)),
            ),
      _ => const Text('None'),
    };

    final samples = <String>[
      if (t.headerFormat == 'TEXT')
        for (var i = 0; i < t.headerSamples.length; i++) 'Header {{${i + 1}}} = ${t.headerSamples[i]}',
      for (var i = 0; i < t.bodySamples.length; i++) '{{${i + 1}}} = ${t.bodySamples[i]}',
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TemplateStatusBadge(t.status),
          const SizedBox(height: 12),
          row('Category', Text(categoryLabel(t.category))),
          row('Language', Text(t.language)),
          row('Header', header),
          row('Footer', Text(t.footer.isNotEmpty ? t.footer : '—')),
          const SizedBox(height: 8),
          const CapsLabel('Body as written'),
          const SizedBox(height: 6),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: c.muted.withValues(alpha: 0.3),
              borderRadius: BorderRadius.circular(Radii.md),
              border: Border.all(color: c.border),
            ),
            child: SelectableText(t.body, style: const TextStyle(fontSize: 13, height: 1.5)),
          ),
          if (samples.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 16,
              runSpacing: 4,
              children: [
                for (final s in samples) Text(s, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
              ],
            ),
          ],
          if (t.buttons.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final b in t.buttons)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(Radii.sm),
                      border: Border.all(color: c.border),
                    ),
                    child: Text.rich(TextSpan(
                      style: const TextStyle(fontSize: 12),
                      children: [
                        TextSpan(text: b.text),
                        TextSpan(
                          text: ' · ${b.type == 'URL' ? b.url : b.type == 'PHONE_NUMBER' ? b.phoneNumber : 'quick reply'}',
                          style: TextStyle(color: c.mutedForeground),
                        ),
                      ],
                    )),
                  ),
              ],
            ),
          ],
          if (t.reviewNote.isNotEmpty) ...[
            const SizedBox(height: 10),
            Callout(t.reviewNote, tone: t.status == 'REJECTED' ? CalloutTone.red : CalloutTone.muted),
          ],
          if (t.deleteRequested) ...[
            const SizedBox(height: 10),
            const Callout(
                'You asked us to remove this template. It stays here until our team has taken it off WhatsApp.'),
          ],
          const SizedBox(height: 16),
          const CapsLabel('As the customer sees it'),
          const SizedBox(height: 6),
          WhatsAppPreview.of(t),
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              if (onEdit != null) ...[
                Btn(label: 'Edit', icon: LucideIcons.squarePen, variant: BtnVariant.outline, onPressed: onEdit),
                const SizedBox(width: 8),
              ],
              Btn(label: 'Close', onPressed: () => Navigator.of(context).pop()),
            ],
          ),
        ],
      ),
    );
  }
}

class _RemoveSheet extends ConsumerStatefulWidget {
  const _RemoveSheet({required this.template});
  final MessageTemplate template;

  @override
  ConsumerState<_RemoveSheet> createState() => _RemoveSheetState();
}

class _RemoveSheetState extends ConsumerState<_RemoveSheet> {
  bool _busy = false;

  Future<void> _confirm() async {
    setState(() => _busy = true);
    try {
      final updated = await ref.read(templatesApiProvider).requestDeletion(widget.template.id);
      ref.read(templatesProvider.notifier).upsert(updated);
      if (!mounted) return;
      showToast(context, 'We will remove "${widget.template.name}" from WhatsApp');
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      showToast(context, ApiClient.messageOf(e), error: true);
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Btn(label: 'No', variant: BtnVariant.outline, onPressed: _busy ? null : () => Navigator.of(context).pop()),
            const SizedBox(width: 8),
            // bg-red-600 on the web, not the destructive token.
            _RedButton(label: 'Yes, remove it', loading: _busy, onPressed: _confirm),
          ],
        ),
      );
}

class _RedButton extends StatelessWidget {
  const _RedButton({required this.label, required this.loading, required this.onPressed});
  final String label;
  final bool loading;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Material(
        color: const Color(0xFFDC2626).withValues(alpha: loading ? 0.6 : 1),
        borderRadius: BorderRadius.circular(Radii.md),
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.md),
          onTap: loading ? null : onPressed,
          child: Container(
            height: 40,
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                loading
                    ? const SizedBox(
                        width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(LucideIcons.trash2, size: 15, color: Colors.white),
                const SizedBox(width: 8),
                Text(label, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: Colors.white)),
              ],
            ),
          ),
        ),
      );
}

/// The top of TemplateBroadcast.tsx; the picker itself is a full screen.
class _BroadcastCard extends ConsumerWidget {
  const _BroadcastCard({required this.templates});
  final List<MessageTemplate> templates;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final approved = templates.where((t) => t.status == 'APPROVED').toList();
    final webhook =
        ref.watch(whatsappWebhookProvider).valueOrNull ?? sessionWebhook(ref.watch(authProvider).session);

    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.users, size: 17, color: c.foreground),
              const SizedBox(width: 6),
              const Text('Send a template', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Pick an approved template and the people who should get it — your customers and everyone you have a WhatsApp chat with.',
            style: TextStyle(fontSize: 12, color: c.mutedForeground),
          ),
          const SizedBox(height: 12),
          if (approved.isEmpty)
            const Callout('A template can be sent once it has been verified. Yours is still being reviewed.',
                icon: LucideIcons.circleAlert)
          else ...[
            if (webhook.isEmpty) ...[
              const Callout('WhatsApp sending is not set up for this account yet.', icon: LucideIcons.circleAlert),
              const SizedBox(height: 12),
            ],
            Btn(
              label: 'Send a template',
              icon: LucideIcons.send,
              expand: true,
              onPressed: () => context.push('/templates/broadcast'),
            ),
          ],
        ],
      ),
    );
  }
}
