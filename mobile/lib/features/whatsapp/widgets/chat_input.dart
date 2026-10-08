import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import 'message_bubble.dart';

const maxFileSize = 5 * 1024 * 1024; // 5MB

/// A picked attachment. [type] is "image" or "document" — it is what the web
/// sends as `fileType` to the webhook.
class SelectedFile {
  const SelectedFile({required this.name, required this.path, required this.size, required this.type});
  final String name, path, type;
  final int size;
}

/// ChatInput: attachment menu, file preview strip, rounded text box and the
/// emerald send button.
class ChatInput extends StatefulWidget {
  const ChatInput({
    super.key,
    required this.controller,
    required this.onSend,
    required this.selectedFile,
    required this.onFileChanged,
  });

  final TextEditingController controller;
  final VoidCallback onSend;
  final SelectedFile? selectedFile;
  final ValueChanged<SelectedFile?> onFileChanged;

  @override
  State<ChatInput> createState() => _ChatInputState();
}

class _ChatInputState extends State<ChatInput> {
  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onText);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onText);
    super.dispose();
  }

  void _onText() => setState(() {});

  Future<void> _pick(String type) async {
    final res = await FilePicker.pickFiles(
      type: type == 'image' ? FileType.image : FileType.custom,
      allowedExtensions: type == 'image' ? null : const ['pdf', 'doc', 'docx', 'txt'],
    );
    final f = res?.files.firstOrNull;
    if (f == null || f.path == null || !mounted) return;
    if (f.size > maxFileSize) {
      showToast(context, 'File too large. Max size is 5MB.', error: true);
      return;
    }
    widget.onFileChanged(SelectedFile(name: f.name, path: f.path!, size: f.size, type: type));
  }

  Future<void> _openMenu(BuildContext anchor) async {
    final wa = WaColors.of(anchor);
    final box = anchor.findRenderObject() as RenderBox;
    final overlay = Overlay.of(anchor).context.findRenderObject() as RenderBox;
    final topLeft = box.localToGlobal(Offset.zero, ancestor: overlay);
    final type = await showMenu<String>(
      context: anchor,
      // Opens upward from the paperclip, as the web's bottom-14 popover.
      position: RelativeRect.fromLTRB(topLeft.dx, topLeft.dy - 120, overlay.size.width - topLeft.dx, topLeft.dy),
      color: wa.field,
      elevation: 8,
      constraints: const BoxConstraints(minWidth: 160),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.xl), // rounded-xl
        side: BorderSide(color: wa.composerBorder),
      ),
      items: const [
        PopupMenuItem(
          value: 'image',
          child: _MenuItem(icon: LucideIcons.image, label: 'Image', bg: Color(0xFFF3E8FF), fg: Color(0xFF9333EA)),
        ),
        PopupMenuItem(
          value: 'document',
          child: _MenuItem(icon: LucideIcons.fileText, label: 'Document', bg: Color(0xFFDBEAFE), fg: Color(0xFF2563EB)),
        ),
      ],
    );
    if (type != null) await _pick(type);
  }

  @override
  Widget build(BuildContext context) {
    final wa = WaColors.of(context);
    final file = widget.selectedFile;
    final canSend = widget.controller.text.trim().isNotEmpty || file != null;

    return Container(
      color: wa.composer,
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (file != null) _FilePreview(file: file, onRemove: () => widget.onFileChanged(null)),
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 8, 12, 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Builder(
                    builder:
                        (anchor) => IconButton(
                          onPressed: () => _openMenu(anchor),
                          icon: Icon(LucideIcons.paperclip, size: 20, color: wa.icon),
                          tooltip: 'Attach',
                        ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 44),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      decoration: BoxDecoration(
                        color: wa.field,
                        borderRadius: BorderRadius.circular(24),
                        boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
                      ),
                      alignment: Alignment.centerLeft,
                      child: TextField(
                        controller: widget.controller,
                        minLines: 1,
                        maxLines: 5, // max-h-32
                        textCapitalization: TextCapitalization.sentences,
                        keyboardType: TextInputType.multiline,
                        style: TextStyle(fontSize: 14, height: 1.5, color: wa.text),
                        cursorColor: Brand.secondary,
                        decoration: InputDecoration(
                          isDense: true,
                          filled: false,
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          contentPadding: const EdgeInsets.symmetric(vertical: 10),
                          hintText: file != null ? 'Add a caption…' : 'Type a message',
                          hintStyle: TextStyle(fontSize: 14, color: wa.hint),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Opacity(
                    opacity: canSend ? 1 : 0.5,
                    child: Material(
                      color: Brand.secondary,
                      shape: const CircleBorder(),
                      elevation: 3,
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: canSend ? widget.onSend : null,
                        child: const SizedBox(
                          width: 44,
                          height: 44,
                          child: Icon(LucideIcons.send, size: 20, color: Colors.white),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MenuItem extends StatelessWidget {
  const _MenuItem({required this.icon, required this.label, required this.bg, required this.fg});
  final IconData icon;
  final String label;
  final Color bg, fg;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
        child: Icon(icon, size: 16, color: fg),
      ),
      const SizedBox(width: 12),
      Text(label, style: const TextStyle(fontSize: 14, color: Color(0xFF374151))),
    ],
  );
}

class _FilePreview extends StatelessWidget {
  const _FilePreview({required this.file, required this.onRemove});
  final SelectedFile file;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final wa = WaColors.of(context);
    return Container(
      decoration: BoxDecoration(color: wa.composer, border: Border(top: BorderSide(color: wa.composerBorder))),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child:
                file.type == 'image'
                    ? Image.file(File(file.path), width: 56, height: 56, fit: BoxFit.cover)
                    : Container(
                      width: 56,
                      height: 56,
                      color: const Color(0xFFDBEAFE),
                      child: const Icon(LucideIcons.fileText, size: 28, color: Color(0xFF2563EB)),
                    ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  file.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: wa.text),
                ),
                Text(
                  '${(file.size / 1024).toStringAsFixed(1)} KB · ${file.type}',
                  style: TextStyle(fontSize: 12, color: wa.time),
                ),
              ],
            ),
          ),
          GestureDetector(
            onTap: onRemove,
            child: Container(
              width: 28,
              height: 28,
              decoration: const BoxDecoration(color: Color(0xFFE5E7EB), shape: BoxShape.circle),
              child: const Icon(LucideIcons.x, size: 16, color: WaColors.gray600),
            ),
          ),
        ],
      ),
    );
  }
}
