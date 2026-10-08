import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

// components/icons/AiSparkleIcon.tsx — a large four-pointed star with a smaller
// one beside it, filled with a pink → blue → violet → amber gradient. Filled, so
// it does not follow the text colour; "off" greys it out with a grayscale filter.
const _svg = '''
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
  <defs>
    <linearGradient id="g" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E0567A"/>
      <stop offset="45%" stop-color="#3B82F6"/>
      <stop offset="75%" stop-color="#8B5CF6"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
  </defs>
  <path d="M10 1.2c.95 4.15 4.4 7.6 8.55 8.55-4.15.95-7.6 4.4-8.55 8.55-.95-4.15-4.4-7.6-8.55-8.55 4.15-.95 7.6-4.4 8.55-8.55Z" fill="url(#g)"/>
  <path d="M18.4 14.5c.45 1.95 1.9 3.4 3.85 3.85-1.95.45-3.4 1.9-3.85 3.85-.45-1.95-1.9-3.4-3.85-3.85 1.95-.45 3.4-1.9 3.85-3.85Z" fill="url(#g)"/>
</svg>
''';

// Luminance-weighted greyscale, as CSS `grayscale(1)`.
const _grayscale = ColorFilter.matrix([
  0.2126, 0.7152, 0.0722, 0, 0,
  0.2126, 0.7152, 0.0722, 0, 0,
  0.2126, 0.7152, 0.0722, 0, 0,
  0, 0, 0, 1, 0,
]);

class AiSparkleIcon extends StatelessWidget {
  const AiSparkleIcon({super.key, this.size = 24, this.on = true});
  final double size;
  final bool on;

  @override
  Widget build(BuildContext context) {
    final icon = SvgPicture.string(_svg, width: size, height: size);
    if (on) return icon;
    // opacity-45 grayscale
    return Opacity(opacity: 0.45, child: ColorFiltered(colorFilter: _grayscale, child: icon));
  }
}
