import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';

// .bg-aurora: radial-gradient(at 20% 0%, green, transparent 50%),
//             radial-gradient(at 80% 100%, blue, transparent 50%)
// over bg-background. The optional grid is .grid-pattern from the sign-in page.
class AuroraBackground extends StatelessWidget {
  const AuroraBackground({super.key, required this.child, this.grid = false});
  final Widget child;
  final bool grid;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return DecoratedBox(
      decoration: BoxDecoration(color: c.background),
      child: Stack(
        children: [
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(-0.6, -1),
                  radius: 1.1,
                  colors: [c.auroraGreen, c.auroraGreen.withValues(alpha: 0)],
                ),
              ),
            ),
          ),
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(0.6, 1),
                  radius: 1.1,
                  colors: [c.auroraBlue, c.auroraBlue.withValues(alpha: 0)],
                ),
              ),
            ),
          ),
          if (grid) const Positioned.fill(child: _GridPattern()),
          child,
        ],
      ),
    );
  }
}

class _GridPattern extends StatelessWidget {
  const _GridPattern();

  @override
  Widget build(BuildContext context) => IgnorePointer(
        // grid-pattern at opacity 0.3: rgba(6,33,39,0.06) * 0.3
        child: CustomPaint(painter: _GridPainter(const Color.fromRGBO(6, 33, 39, 0.018))),
      );
}

class _GridPainter extends CustomPainter {
  _GridPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..strokeWidth = 1;
    for (double x = 0; x <= size.width; x += 48) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), p);
    }
    for (double y = 0; y <= size.height; y += 48) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), p);
    }
  }

  @override
  bool shouldRepaint(_GridPainter old) => old.color != color;
}
