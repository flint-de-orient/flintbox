import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

// The web drops agent replies into the page with DOMPurify + dangerouslySetInnerHTML.
// There is no HTML engine in this app, so this renders the subset the backend's
// email template (chatController.renderEmailTemplate) and typical replies use:
// paragraphs/line breaks, table cells as blocks, bold/italic, images, and links
// (an <a> with an inline background, like "Visit our Website", becomes a pill).
// Scripts, styles and everything else are ignored.
class EmailHtml extends StatelessWidget {
  const EmailHtml(this.html, {super.key});
  final String html;

  // The email card is bg-white in both themes, so the text colours are fixed.
  static const _text = Color(0xFF333333);
  static const _link = Color(0xFF2563EB);

  @override
  Widget build(BuildContext context) {
    final blocks = _parse(html);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final b in blocks)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 3),
            child: switch (b) {
              _ImageBlock() => Align(
                  alignment: b.center ? Alignment.center : Alignment.centerLeft,
                  child: Image.network(
                    b.src,
                    width: b.width,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                  ),
                ),
              _TextBlock() => Text.rich(
                  TextSpan(children: _spans(b)),
                  textAlign: b.center ? TextAlign.center : TextAlign.start,
                  style: TextStyle(
                    fontSize: b.heading ? 17 : 14,
                    fontWeight: b.heading ? FontWeight.w700 : FontWeight.w400,
                    height: 1.5,
                    color: _text,
                  ),
                ),
            },
          ),
      ],
    );
  }

  List<InlineSpan> _spans(_TextBlock b) {
    final out = <InlineSpan>[];
    var i = 0;
    while (i < b.runs.length) {
      final r = b.runs[i];
      if (r.link == null) {
        out.add(TextSpan(
          text: r.text,
          style: TextStyle(
            fontWeight: r.bold ? FontWeight.w700 : null,
            fontStyle: r.italic ? FontStyle.italic : null,
          ),
        ));
        i++;
        continue;
      }
      // Gather the whole link into one tappable piece.
      final link = r.link!;
      final buf = StringBuffer();
      while (i < b.runs.length && identical(b.runs[i].link, link)) {
        buf.write(b.runs[i].text);
        i++;
      }
      final label = buf.toString().trim();
      if (label.isEmpty) continue;
      void open() {
        final uri = Uri.tryParse(link.href);
        if (uri != null) launchUrl(uri, mode: LaunchMode.externalApplication);
      }

      out.add(WidgetSpan(
        alignment: PlaceholderAlignment.middle,
        child: GestureDetector(
          onTap: open,
          child: link.bg != null
              ? Container(
                  margin: const EdgeInsets.symmetric(vertical: 4),
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                  decoration: BoxDecoration(color: link.bg, borderRadius: BorderRadius.circular(20)),
                  child: Text(label, style: TextStyle(fontSize: 14, color: link.fg ?? Colors.black)),
                )
              : Text(label,
                  style: TextStyle(
                    fontSize: 14,
                    color: link.fg ?? _link,
                    decoration: TextDecoration.underline,
                    decorationColor: link.fg ?? _link,
                  )),
        ),
      ));
    }
    return out;
  }
}

// ── Parsing ────────────────────────────────────────────────────────────────

sealed class _Block {}

class _TextBlock extends _Block {
  _TextBlock(this.runs, {required this.center, required this.heading});
  final List<_Run> runs;
  final bool center, heading;
}

class _ImageBlock extends _Block {
  _ImageBlock(this.src, {this.width, required this.center});
  final String src;
  final double? width;
  final bool center;
}

class _Link {
  _Link(this.href, this.bg, this.fg);
  final String href;
  final Color? bg, fg;
}

class _Run {
  _Run(this.text, {required this.bold, required this.italic, this.link});
  final String text;
  final bool bold, italic;
  final _Link? link;
}

class _Open {
  _Open(this.tag, {required this.center});
  final String tag;
  final bool center;
}

const _blockTags = {
  'p', 'div', 'br', 'tr', 'td', 'th', 'table', 'tbody', 'thead', 'li', 'ul', 'ol', 'hr', //
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'header', 'footer',
};
const _voidTags = {'br', 'img', 'hr', 'meta', 'link', 'input', 'col', 'wbr'};
const _headings = {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'};

final _tokenRe = RegExp(r'<!--[\s\S]*?-->|<(/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)');
final _attrRe = RegExp(r'''([a-zA-Z_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))''');

Map<String, String> _attrs(String s) => {
      for (final m in _attrRe.allMatches(s)) m[1]!.toLowerCase(): m[2] ?? m[3] ?? m[4] ?? '',
    };

String? _styleProp(String style, String prop) {
  final m = RegExp('(?:^|;)\\s*$prop\\s*:\\s*([^;]+)', caseSensitive: false).firstMatch(style);
  return m?[1]?.trim();
}

Color? _color(String? v) {
  if (v == null) return null;
  final m = RegExp(r'#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b').firstMatch(v);
  if (m == null) return null;
  var hex = m[1]!;
  if (hex.length == 3) hex = hex.split('').map((h) => '$h$h').join();
  return Color(int.parse('FF$hex', radix: 16));
}

String _decode(String s) => s
    .replaceAllMapped(RegExp(r'&#(\d+);'), (m) => String.fromCharCode(int.parse(m[1]!)))
    .replaceAllMapped(RegExp(r'&#x([0-9a-fA-F]+);'), (m) => String.fromCharCode(int.parse(m[1]!, radix: 16)))
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');

List<_Block> _parse(String raw) {
  final html = raw
      .replaceAll(RegExp(r'<(script|style|head|title)[^>]*>[\s\S]*?</\1>', caseSensitive: false), '')
      .replaceAll(RegExp(r'<!DOCTYPE[^>]*>', caseSensitive: false), '');

  final blocks = <_Block>[];
  final stack = <_Open>[];
  var runs = <_Run>[];
  var bold = 0, italic = 0;
  final links = <_Link>[];

  bool centered() => stack.any((o) => o.center);
  bool inHeading() => stack.any((o) => _headings.contains(o.tag));

  void flush() {
    // Trim the block's outer whitespace.
    while (runs.isNotEmpty && runs.first.text.trim().isEmpty && runs.first.link == null) {
      runs.removeAt(0);
    }
    if (runs.isNotEmpty) {
      final f = runs.first;
      runs[0] = _Run(f.text.trimLeft(), bold: f.bold, italic: f.italic, link: f.link);
      final l = runs.last;
      runs[runs.length - 1] = _Run(l.text.trimRight(), bold: l.bold, italic: l.italic, link: l.link);
    }
    if (runs.any((r) => r.text.trim().isNotEmpty)) {
      blocks.add(_TextBlock(runs, center: centered(), heading: inHeading()));
    }
    runs = <_Run>[];
  }

  for (final m in _tokenRe.allMatches(html)) {
    final text = m[4];
    if (text != null) {
      final t = _decode(text).replaceAll(RegExp(r'\s+'), ' ');
      if (t.isEmpty) continue;
      runs.add(_Run(t, bold: bold > 0 || inHeading(), italic: italic > 0, link: links.isEmpty ? null : links.last));
      continue;
    }
    final tagName = m[2];
    if (tagName == null) continue; // comment
    final closing = m[1] == '/';
    final tag = tagName.toLowerCase();
    final a = closing ? const <String, String>{} : _attrs(m[3] ?? '');
    final style = a['style'] ?? '';

    if (_blockTags.contains(tag)) flush();

    if (closing) {
      final i = stack.lastIndexWhere((o) => o.tag == tag);
      if (i >= 0) stack.removeRange(i, stack.length);
      if (tag == 'b' || tag == 'strong') bold = bold > 0 ? bold - 1 : 0;
      if (tag == 'i' || tag == 'em') italic = italic > 0 ? italic - 1 : 0;
      if (tag == 'a' && links.isNotEmpty) links.removeLast();
      continue;
    }

    if (tag == 'img') {
      final src = a['src'] ?? '';
      if (src.isNotEmpty) {
        flush();
        final margin = _styleProp(style, 'margin') ?? '';
        blocks.add(_ImageBlock(
          src,
          width: double.tryParse(a['width'] ?? ''),
          center: centered() || margin.contains('auto'),
        ));
      }
      continue;
    }
    if (_voidTags.contains(tag)) continue;

    final align = (_styleProp(style, 'text-align') ?? a['align'] ?? '').toLowerCase();
    stack.add(_Open(tag, center: align == 'center'));
    if (tag == 'b' || tag == 'strong') bold++;
    if (tag == 'i' || tag == 'em') italic++;
    if (tag == 'a') {
      final bg = _color(_styleProp(style, 'background-color') ?? _styleProp(style, 'background'));
      links.add(_Link(a['href'] ?? '', bg, _color(_styleProp(style, 'color'))));
    }
  }
  flush();
  return blocks;
}
