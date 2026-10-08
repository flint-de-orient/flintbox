import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../core/theme/app_colors.dart';

const _markAsset = AssetImage('assets/images/logo_mark.png');
// Same size as the native splash mark (448px @4x), so the hand-off is invisible.
const _markHeight = 112.0;
const _markWidth = _markHeight * 0.8673;
// The FB mark is a pointy-top hexagon; the traced outline echoes it at 1.5x.
const _hexHeight = _markHeight * 1.5;
const _textGap = 22.0;
// Moves the mark up so mark + wordmark sit centred together.
const _lift = 36.0;

/// Brand intro shown over the app at launch. It starts exactly where the
/// native splash (flutter_native_splash in pubspec.yaml) ends, holds until
/// [ready] (the saved session has been read), then fades into [child].
class SplashGate extends StatefulWidget {
  const SplashGate({super.key, required this.ready, required this.child});
  final bool ready;
  final Widget? child;

  @override
  State<SplashGate> createState() => _SplashGateState();
}

class _SplashGateState extends State<SplashGate> with TickerProviderStateMixin {
  late final _intro = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500))
    ..addStatusListener((s) {
      if (s == AnimationStatus.completed) setState(_maybeExit);
    });
  late final _exit = AnimationController(vsync: this, duration: const Duration(milliseconds: 420));
  bool _done = false;
  bool _started = false;

  @override
  void initState() {
    super.initState();
    // Keep the native splash up until the mark is decoded, so it never blinks.
    WidgetsBinding.instance.deferFirstFrame();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    precacheImage(_markAsset, context).whenComplete(() {
      WidgetsBinding.instance.allowFirstFrame();
      if (!mounted) return;
      if (MediaQuery.disableAnimationsOf(context)) {
        _intro.value = 1;
      } else {
        _intro.forward();
      }
    });
  }

  @override
  void didUpdateWidget(SplashGate old) {
    super.didUpdateWidget(old);
    if (widget.ready && !old.ready) _maybeExit();
  }

  void _maybeExit() {
    if (!widget.ready || !_intro.isCompleted || _exit.isAnimating || _exit.isCompleted) return;
    _exit.forward().whenComplete(() {
      if (mounted) setState(() => _done = true);
    });
  }

  @override
  void dispose() {
    _intro.dispose();
    _exit.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // The app mounts underneath once the session is known, so it is already
    // laid out when the splash fades away.
    return Stack(
      fit: StackFit.expand,
      children: [
        if (widget.ready && widget.child != null) widget.child!,
        if (!_done)
          AbsorbPointer(
            key: const ValueKey('splash'),
            child: _SplashView(
              intro: _intro,
              exit: _exit,
              waiting: _intro.isCompleted && !widget.ready,
            ),
          ),
      ],
    );
  }
}

class _SplashView extends StatelessWidget {
  const _SplashView({required this.intro, required this.exit, required this.waiting});
  final AnimationController intro, exit;
  final bool waiting;

  @override
  Widget build(BuildContext context) {
    Animation<double> phase(double begin, double end, [Curve curve = Curves.easeOutCubic]) =>
        CurvedAnimation(parent: intro, curve: Interval(begin, end, curve: curve));

    final trace = phase(0.0, 0.5, Curves.easeInOutCubic);
    final glow = phase(0.1, 0.65, Curves.easeOut);
    final lift = phase(0.35, 0.75);
    final title = phase(0.45, 0.8);
    final caption = phase(0.55, 0.9, Curves.easeOut);
    final settle = phase(0.6, 1.0, Curves.easeInOut);
    final out = CurvedAnimation(parent: exit, curve: Curves.easeInCubic);

    final titleStyle = GoogleFonts.inter(
      fontSize: 28,
      height: 1.1,
      fontWeight: FontWeight.w700,
      letterSpacing: -0.7,
      color: Colors.white,
      decoration: TextDecoration.none,
    );
    final captionStyle = GoogleFonts.inter(
      fontSize: 11,
      height: 1,
      fontWeight: FontWeight.w500,
      letterSpacing: 2.4,
      color: Colors.white.withValues(alpha: 0.5),
      decoration: TextDecoration.none,
    );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: Brand.primary,
      ),
      child: AnimatedBuilder(
        animation: Listenable.merge([intro, exit]),
        builder: (context, _) {
          final up = _lift * lift.value;
          return Opacity(
            opacity: 1 - out.value,
            child: ColoredBox(
              color: Brand.primary,
              child: LayoutBuilder(builder: (context, box) {
                final mid = box.maxHeight / 2;
                // A frame can be laid out with no height at all — on a restart,
                // or while the window is being resized. Dividing by that gives
                // NaN, which the painter rejects outright with an exception.
                final glowCenterY = mid > 0 ? -up / mid : 0.0;
                return Stack(
                  children: [
                    // One soft emerald light behind the mark, as on the web's aurora.
                    Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: RadialGradient(
                            center: Alignment(0, glowCenterY),
                            radius: 0.75,
                            colors: [
                              Brand.secondary.withValues(alpha: 0.16 * glow.value),
                              Brand.secondary.withValues(alpha: 0),
                            ],
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      top: mid - _hexHeight / 2 - up,
                      left: 0,
                      right: 0,
                      height: _hexHeight,
                      child: Transform.scale(
                        scale: 1 + 0.06 * out.value,
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            CustomPaint(
                              size: const Size(_hexHeight * 0.866, _hexHeight),
                              painter: _HexTrace(
                                progress: trace.value,
                                opacity: 1 - 0.7 * settle.value,
                              ),
                            ),
                            const Image(
                              image: _markAsset,
                              width: _markWidth,
                              height: _markHeight,
                              gaplessPlayback: true,
                            ),
                          ],
                        ),
                      ),
                    ),
                    Positioned(
                      top: mid + _hexHeight / 2 + _textGap - up,
                      left: 24,
                      right: 24,
                      child: Column(
                        children: [
                          Opacity(
                            opacity: title.value,
                            child: Transform.translate(
                              offset: Offset(0, 10 * (1 - title.value)),
                              child: Text('FlintBox', style: titleStyle),
                            ),
                          ),
                          const SizedBox(height: 10),
                          Opacity(
                            opacity: caption.value,
                            child: Text('OMNICHANNEL CRM', style: captionStyle),
                          ),
                        ],
                      ),
                    ),
                    // Only appears if the session read outlasts the intro.
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 72 + MediaQuery.paddingOf(context).bottom,
                      child: Center(
                        child: AnimatedOpacity(
                          opacity: waiting ? 1 : 0,
                          duration: const Duration(milliseconds: 250),
                          child: SizedBox(
                            width: 40,
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(1),
                              child: LinearProgressIndicator(
                                minHeight: 2,
                                color: Brand.secondary,
                                backgroundColor: Colors.white.withValues(alpha: 0.1),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                );
              }),
            ),
          );
        },
      ),
    );
  }
}

/// Draws a pointy-top hexagon outline from the top vertex, clockwise, up to
/// [progress], with a small bright tip while it is still drawing.
class _HexTrace extends CustomPainter {
  _HexTrace({required this.progress, required this.opacity});
  final double progress, opacity;

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0) return;
    final c = size.center(Offset.zero);
    final r = size.height / 2;
    final w = r * 0.866;
    final path = Path()
      ..moveTo(c.dx, c.dy - r)
      ..lineTo(c.dx + w, c.dy - r / 2)
      ..lineTo(c.dx + w, c.dy + r / 2)
      ..lineTo(c.dx, c.dy + r)
      ..lineTo(c.dx - w, c.dy + r / 2)
      ..lineTo(c.dx - w, c.dy - r / 2)
      ..close();

    final metric = path.computeMetrics().first;
    final len = metric.length * progress;
    canvas.drawPath(
      metric.extractPath(0, len),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round
        ..color = Brand.secondary.withValues(alpha: opacity),
    );

    if (progress < 1) {
      final tip = metric.getTangentForOffset(len)?.position;
      if (tip != null) {
        canvas.drawCircle(tip, 6, Paint()..color = Brand.emerald400.withValues(alpha: 0.25));
        canvas.drawCircle(tip, 2.5, Paint()..color = Brand.emerald400);
      }
    }
  }

  @override
  bool shouldRepaint(_HexTrace old) => old.progress != progress || old.opacity != opacity;
}
