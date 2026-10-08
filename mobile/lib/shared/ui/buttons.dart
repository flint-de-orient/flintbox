import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_theme.dart';

// components/ui/button.tsx variants and sizes.
enum BtnVariant { primary, destructive, outline, secondary, ghost, link, brand, emerald }

enum BtnSize { md, sm, lg, icon }

class Btn extends StatefulWidget {
  const Btn({
    super.key,
    this.label,
    this.icon,
    this.onPressed,
    this.variant = BtnVariant.primary,
    this.size = BtnSize.md,
    this.loading = false,
    this.expand = false,
    this.tooltip,
  });

  /// Icon-only button.
  const Btn.icon({
    super.key,
    required IconData this.icon,
    this.onPressed,
    this.variant = BtnVariant.ghost,
    this.tooltip,
  })  : label = null,
        size = BtnSize.icon,
        loading = false,
        expand = false;

  final String? label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final BtnVariant variant;
  final BtnSize size;
  final bool loading;
  final bool expand;
  final String? tooltip;

  @override
  State<Btn> createState() => _BtnState();
}

class _BtnState extends State<Btn> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final enabled = widget.onPressed != null && !widget.loading;

    final (Color bg, Color fg, Color? border, Color pressedBg) = switch (widget.variant) {
      BtnVariant.primary => (c.primary, c.primaryForeground, null, c.primary.withValues(alpha: 0.9)),
      // Pages that hard-code style={{ backgroundColor: "#062127" }}.
      BtnVariant.brand => (Brand.primary, Colors.white, null, Brand.primary600),
      // Pages that hard-code #10B981.
      BtnVariant.emerald => (Brand.secondary, Colors.white, null, Brand.emerald600),
      BtnVariant.destructive => (c.destructive, Colors.white, null, c.destructive.withValues(alpha: 0.9)),
      BtnVariant.outline => (c.background, c.foreground, c.input, c.accent),
      BtnVariant.secondary => (c.secondary, c.secondaryForeground, null, c.secondary.withValues(alpha: 0.8)),
      BtnVariant.ghost => (Colors.transparent, c.foreground, null, c.accent),
      BtnVariant.link => (Colors.transparent, c.primary, null, Colors.transparent),
    };

    final height = switch (widget.size) {
      BtnSize.md => 40.0,
      BtnSize.sm => 36.0,
      BtnSize.lg => 44.0,
      BtnSize.icon => 40.0,
    };
    final hPad = switch (widget.size) {
      BtnSize.md => 16.0,
      BtnSize.sm => 12.0,
      BtnSize.lg => 32.0,
      BtnSize.icon => 0.0,
    };

    final fgNow = widget.variant == BtnVariant.ghost && _pressed ? c.accentForeground : fg;
    final children = <Widget>[
      if (widget.loading)
        SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: fgNow))
      else if (widget.icon != null)
        Icon(widget.icon, size: 16, color: fgNow),
      if (widget.label != null) ...[
        if (widget.icon != null || widget.loading) const SizedBox(width: 8),
        Flexible(
          child: Text(
            widget.label!,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: fgNow,
              decoration: widget.variant == BtnVariant.link && _pressed ? TextDecoration.underline : null,
            ),
          ),
        ),
      ],
    ];

    Widget btn = GestureDetector(
      onTapDown: enabled ? (_) => setState(() => _pressed = true) : null,
      onTapUp: enabled ? (_) => setState(() => _pressed = false) : null,
      onTapCancel: () => setState(() => _pressed = false),
      onTap: enabled ? widget.onPressed : null,
      child: Opacity(
        opacity: enabled || widget.loading ? 1 : 0.5,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          height: height,
          width: widget.size == BtnSize.icon ? height : (widget.expand ? double.infinity : null),
          padding: EdgeInsets.symmetric(horizontal: hPad),
          decoration: BoxDecoration(
            color: _pressed ? pressedBg : bg,
            borderRadius: BorderRadius.circular(Radii.md),
            border: border != null ? Border.all(color: border) : null,
          ),
          child: Row(
            mainAxisSize: widget.expand ? MainAxisSize.max : MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: children,
          ),
        ),
      ),
    );
    if (widget.tooltip != null) btn = Tooltip(message: widget.tooltip!, child: btn);
    return btn;
  }
}
