import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/time.dart';
import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import '../widgets/platform_widgets.dart';
import '../widgets/whatsapp_preview.dart';
import 'admin_templates_screen.dart';

// One request of pages/AdminTemplates.tsx opened out: details, the review
// actions, and the message as the customer will see it.
class TemplateRequestScreen extends ConsumerStatefulWidget {
  const TemplateRequestScreen({super.key, required this.templateId});
  final String templateId;

  @override
  ConsumerState<TemplateRequestScreen> createState() => _TemplateRequestScreenState();
}

class _TemplateRequestScreenState extends ConsumerState<TemplateRequestScreen> {
  bool _busy = false;

  Future<void> _setStatus(AdminTemplate t, String status) async {
    setState(() => _busy = true);
    await reviewWithToast(context, ref, t, status);
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _keep(AdminTemplate t) async {
    setState(() => _busy = true);
    try {
      await ref.read(templateQueueProvider.notifier).settleDeletion(t, false);
      if (mounted) showToast(context, '"${t.name}" kept — the request is closed');
    } catch (e) {
      if (mounted) showToast(context, '$e', error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmDelete(AdminTemplate t) async {
    final deleted = await showAppSheet<bool>(
      context,
      title: 'Delete this template for good?',
      description: '${t.name} is removed from FlintBox for ${t.clientName} and cannot be brought back.',
      builder: (_) => _DeleteSheet(t: t),
    );
    // It is gone from the queue, so there is nothing left to show here.
    if (deleted == true && mounted) Navigator.of(context).maybePop();
  }

  void _reject(AdminTemplate t) => showAppSheet(
        context,
        title: 'Send back for changes',
        description: '${t.name} — ${t.clientName} will see your note in their Template panel.',
        builder: (_) => _RejectSheet(t: t),
      );

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(templateQueueProvider);
    final t = value.valueOrNull?.templates.where((x) => x.id == widget.templateId).firstOrNull;

    if (t == null) {
      return DetailScaffold(
        title: 'Template',
        body: value.isLoading
            ? const LoadingState()
            : value.hasError
                ? ErrorState(error: '${value.error}', onRetry: () => ref.read(templateQueueProvider.notifier).reload())
                : const EmptyState(icon: LucideIcons.clock, title: 'Nothing matches this view'),
      );
    }

    final c = context.colors;
    final dark = isDark(context);
    final category = templateCategoryLabels[t.category] ?? '';

    return DetailScaffold(
      title: t.name,
      mono: true,
      body: PageBody(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        onRefresh: () => ref.read(templateQueueProvider.notifier).reload(),
        children: [
          // Client + status, the parts of the one-line row that the header doesn't carry.
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Row(mainAxisSize: MainAxisSize.min, children: [
                Icon(LucideIcons.building2, size: 13, color: c.mutedForeground),
                const SizedBox(width: 6),
                Text(t.clientName, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
              ]),
              StatusBadge(status: t.status),
              if (t.deleteRequested) const RemovalBadge(),
              Text(formatRelative(t.updatedAt), style: TextStyle(fontSize: 11, color: c.mutedForeground)),
            ],
          ),
          const SizedBox(height: 16),

          if (t.deleteRequested) ...[
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: dark ? Tw.amber950.withValues(alpha: 0.3) : Tw.amber50,
                borderRadius: BorderRadius.circular(Radii.lg),
                border: Border.all(color: dark ? Tw.amber900 : Tw.amber200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(LucideIcons.circleAlert, size: 15, color: dark ? Tw.amber200 : Tw.amber900),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          '${t.clientName} asked us to remove this template'
                          '${t.deleteRequestedAt != null ? ' ${formatRelative(t.deleteRequestedAt)}' : ''}. Delete it on '
                          'Meta first, then confirm here.',
                          style: TextStyle(fontSize: 11, color: dark ? Tw.amber200 : Tw.amber900),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    TintButton(
                      label: 'Delete for good',
                      icon: LucideIcons.trash2,
                      bg: Tw.red600,
                      fg: Colors.white,
                      height: 28,
                      fontSize: 11,
                      radius: Radii.md,
                      onPressed: _busy ? null : () => _confirmDelete(t),
                    ),
                    TintButton(
                      label: 'Keep it',
                      icon: LucideIcons.undo2,
                      fg: dark ? Tw.amber200 : Tw.amber900,
                      border: dark ? Tw.amber800 : Tw.amber300,
                      height: 28,
                      fontSize: 11,
                      radius: Radii.md,
                      onPressed: _busy ? null : () => _keep(t),
                    ),
                  ]),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],

          _Dl(label: 'Category', child: Text(category, style: _ddStyle)),
          _Dl(label: 'Language', child: Text(t.language, style: _ddStyle)),
          _Dl(label: 'Header', child: _HeaderValue(t: t)),
          _Dl(label: 'Footer', child: Text(t.footer.isEmpty ? '—' : t.footer, style: _ddStyle)),
          const SizedBox(height: 8),

          const UpperLabel('Body as written'),
          const SizedBox(height: 4),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: c.muted.withValues(alpha: 0.3),
              borderRadius: BorderRadius.circular(Radii.lg),
              border: Border.all(color: c.border),
            ),
            child: Text(t.body, style: const TextStyle(fontSize: 12)),
          ),

          if (t.bodySamples.isNotEmpty || t.headerSamples.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 16,
              runSpacing: 4,
              children: [
                if (t.headerFormat == 'TEXT')
                  for (var i = 0; i < t.headerSamples.length; i++)
                    _Sample(prefix: 'Header {{${i + 1}}} = ', value: t.headerSamples[i]),
                for (var i = 0; i < t.bodySamples.length; i++) _Sample(prefix: '{{${i + 1}}} = ', value: t.bodySamples[i]),
              ],
            ),
          ],

          if (t.buttons.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final b in t.buttons)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(Radii.md),
                      border: Border.all(color: c.border),
                    ),
                    child: Text.rich(
                      TextSpan(text: b.text, children: [
                        TextSpan(
                          text: ' · ${b.type == 'URL' ? b.url : b.type == 'PHONE_NUMBER' ? b.phoneNumber : 'quick reply'}',
                          style: TextStyle(color: c.mutedForeground),
                        ),
                      ]),
                      style: const TextStyle(fontSize: 11),
                    ),
                  ),
              ],
            ),
          ],

          if (t.reviewNote.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: c.muted.withValues(alpha: 0.4),
                borderRadius: BorderRadius.circular(Radii.md),
                border: Border.all(color: c.border),
              ),
              child: Text('Your note to the client: ${t.reviewNote}',
                  style: TextStyle(fontSize: 11, color: c.mutedForeground)),
            ),
          ],

          // Review actions
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              TintButton(
                label: 'Mark in progress',
                icon: LucideIcons.play,
                loading: _busy,
                fg: c.foreground,
                border: c.border,
                onPressed: _busy || t.status == 'IN_PROGRESS' ? null : () => _setStatus(t, 'IN_PROGRESS'),
              ),
              TintButton(
                label: 'Approve',
                icon: LucideIcons.check,
                bg: c.primary,
                fg: c.primaryForeground,
                onPressed: _busy || t.status == 'APPROVED' ? null : () => _setStatus(t, 'APPROVED'),
              ),
              TintButton(
                label: 'Needs changes',
                icon: LucideIcons.x,
                fg: Tw.red600,
                border: dark ? Tw.red900 : Tw.red200,
                onPressed: _busy ? null : () => _reject(t),
              ),
            ],
          ),

          // What the customer will see
          const SizedBox(height: 24),
          const UpperLabel('As the customer sees it'),
          const SizedBox(height: 4),
          WhatsAppPreview(t: t),
          const SizedBox(height: 4),
          Text(
            '${renderWithSamples(t.body, t.bodySamples).length} characters',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 10, color: c.mutedForeground),
          ),
          if (t.headerFormat == 'IMAGE' && t.headerImage != null) ...[
            const SizedBox(height: 8),
            _DownloadImageButton(image: t.headerImage!),
          ],
        ],
      ),
    );
  }
}

const _ddStyle = TextStyle(fontSize: 12, fontWeight: FontWeight.w500);

/// Saves a template's header image so it can be uploaded to Meta with the
/// template. On a phone that means opening it, where it can be saved — the
/// web's own fallback when storage refuses a cross-origin read.
Future<void> openHeaderImage(BuildContext context, TemplateFile image) async {
  final ok = await launchUrl(Uri.parse(image.fullUrl), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) showToast(context, 'Something went wrong', error: true);
}

/// Moves a template through review and toasts the outcome, as the web's setStatus.
/// Returns true on success, false on failure, null when the screen went away.
Future<bool?> reviewWithToast(BuildContext context, WidgetRef ref, AdminTemplate t, String status,
    [String note = '', ValueChanged<String>? onError]) async {
  try {
    await ref.read(templateQueueProvider.notifier).review(t, status, note);
    if (!context.mounted) return null;
    showToast(
      context,
      status == 'IN_PROGRESS'
          ? '"${t.name}" marked in progress'
          : status == 'APPROVED'
              ? '"${t.name}" approved'
              : '"${t.name}" sent back to ${t.clientName}',
    );
    return true;
  } catch (e) {
    if (!context.mounted) return null;
    showToast(context, '$e', error: true);
    onError?.call('$e');
    return false;
  }
}

// <dl> row: w-20 muted term, then the value.
class _Dl extends StatelessWidget {
  const _Dl({required this.label, required this.child});
  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 80,
              child: Text(label, style: TextStyle(fontSize: 12, color: context.colors.mutedForeground)),
            ),
            const SizedBox(width: 8),
            Expanded(child: child),
          ],
        ),
      );
}

class _HeaderValue extends StatelessWidget {
  const _HeaderValue({required this.t});
  final AdminTemplate t;

  @override
  Widget build(BuildContext context) {
    switch (t.headerFormat) {
      case 'TEXT':
        return Text('Text — ${t.headerText}', style: _ddStyle);
      case 'IMAGE':
        final image = t.headerImage;
        if (image == null) return const Text('Image', style: _ddStyle);
        final c = context.colors;
        return GestureDetector(
          onTap: () => openHeaderImage(context, image),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(LucideIcons.download, size: 12, color: c.primary),
              ),
              const SizedBox(width: 4),
              Expanded(
                child: Text(image.name.isEmpty ? 'Download image' : image.name,
                    style: _ddStyle.copyWith(color: c.primary)),
              ),
            ],
          ),
        );
      default:
        return const Text('None', style: _ddStyle);
    }
  }
}

class _Sample extends StatelessWidget {
  const _Sample({required this.prefix, required this.value});
  final String prefix, value;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Text.rich(
      TextSpan(text: prefix, children: [TextSpan(text: value, style: TextStyle(color: c.foreground))]),
      style: TextStyle(fontSize: 11, color: c.mutedForeground),
    );
  }
}

class _DownloadImageButton extends StatelessWidget {
  const _DownloadImageButton({required this.image});
  final TemplateFile image;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.lg),
        onTap: () => openHeaderImage(context, image),
        child: Container(
          height: 32,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.lg),
            border: Border.all(color: c.border),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(LucideIcons.download, size: 13, color: c.foreground),
              const SizedBox(width: 6),
              const Text('Download image', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500)),
              const SizedBox(width: 4),
              Text('(${fileSize(image.size)})', style: TextStyle(fontSize: 11, color: c.mutedForeground)),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Send back with a reason ──────────────────────────────────────────────────

class _RejectSheet extends ConsumerStatefulWidget {
  const _RejectSheet({required this.t});
  final AdminTemplate t;

  @override
  ConsumerState<_RejectSheet> createState() => _RejectSheetState();
}

class _RejectSheetState extends ConsumerState<_RejectSheet> {
  late final _note = TextEditingController(text: widget.t.reviewNote);
  bool _busy = false;
  // A toast would sit behind the sheet, so a failure is also shown in it.
  String _error = '';

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _error = '';
    });
    final ok = await reviewWithToast(
        context, ref, widget.t, 'REJECTED', _note.text.trim(), (m) => setState(() => _error = m));
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok == true) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: !_busy,
        child: Padding(
          padding: EdgeInsets.fromLTRB(20, 8, 20, 16 + MediaQuery.of(context).padding.bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              PlainInput(
                controller: _note,
                autofocus: true,
                minLines: 4,
                maxLines: 8,
                maxLength: 500,
                hint: 'e.g. Meta rejects promotional wording in a Utility template — change the category or soften the offer line.',
              ),
              if (_error.isNotEmpty) ...[const SizedBox(height: 12), FormErrorLine(_error)],
              const SizedBox(height: 16),
              ValueListenableBuilder(
                valueListenable: _note,
                builder: (_, v, __) => SheetActions(children: [
                  Btn(
                    label: 'Cancel',
                    variant: BtnVariant.outline,
                    expand: true,
                    onPressed: _busy ? null : () => Navigator.of(context).pop(),
                  ),
                  TintButton(
                    label: 'Send back',
                    icon: LucideIcons.x,
                    loading: _busy,
                    bg: Tw.red600,
                    fg: Colors.white,
                    height: 40,
                    fontSize: 14,
                    expand: true,
                    onPressed: _busy || v.text.trim().isEmpty ? null : _send,
                  ),
                ]),
              ),
            ],
          ),
        ),
      );
}

// ── Confirm a removal — this one cannot be undone ────────────────────────────

class _DeleteSheet extends ConsumerStatefulWidget {
  const _DeleteSheet({required this.t});
  final AdminTemplate t;

  @override
  ConsumerState<_DeleteSheet> createState() => _DeleteSheetState();
}

class _DeleteSheetState extends ConsumerState<_DeleteSheet> {
  bool _busy = false;
  String _error = ''; // also shown here: a toast would sit behind the sheet

  Future<void> _delete() async {
    final t = widget.t;
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      final deleted = await ref.read(templateQueueProvider.notifier).settleDeletion(t, true);
      if (!mounted) return;
      showToast(context, deleted ? '"${t.name}" deleted for ${t.clientName}' : '"${t.name}" kept — the request is closed');
      setState(() => _busy = false);
      Navigator.of(context).pop(deleted);
    } catch (e) {
      if (!mounted) return;
      showToast(context, '$e', error: true);
      setState(() {
        _busy = false;
        _error = '$e';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final dark = isDark(context);
    final fg = dark ? Tw.amber200 : Tw.amber900;
    return PopScope(
      canPop: !_busy,
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 8, 20, 16 + MediaQuery.of(context).padding.bottom),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: dark ? Tw.amber950.withValues(alpha: 0.3) : Tw.amber50,
                borderRadius: BorderRadius.circular(Radii.lg),
                border: Border.all(color: dark ? Tw.amber900 : Tw.amber200),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(LucideIcons.circleAlert, size: 16, color: fg),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      "Delete it in Meta's template manager first — this only clears our side.",
                      style: TextStyle(fontSize: 12, height: 1.6, color: fg),
                    ),
                  ),
                ],
              ),
            ),
            if (_error.isNotEmpty) ...[const SizedBox(height: 12), FormErrorLine(_error)],
            const SizedBox(height: 16),
            SheetActions(children: [
              Btn(
                label: 'Cancel',
                variant: BtnVariant.outline,
                expand: true,
                onPressed: _busy ? null : () => Navigator.of(context).pop(),
              ),
              TintButton(
                label: 'Delete it',
                icon: LucideIcons.trash2,
                loading: _busy,
                bg: Tw.red600,
                fg: Colors.white,
                height: 40,
                fontSize: 14,
                expand: true,
                onPressed: _busy ? null : _delete,
              ),
            ]),
          ],
        ),
      ),
    );
  }
}
