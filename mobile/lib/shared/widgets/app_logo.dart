import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';

// components/Logo.tsx — "page" variant on light surfaces, "sidebar" on the dark sidebar.
enum LogoVariant { page, sidebar }

class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.variant = LogoVariant.sidebar});
  final LogoVariant variant;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final onPage = variant == LogoVariant.page;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(8), boxShadow: c.shadowGlow),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Image.asset('assets/images/logo.jpg', width: 36, height: 36, fit: BoxFit.cover),
          ),
        ),
        const SizedBox(width: 8),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'FlintBox',
              style: TextStyle(
                fontSize: 16,
                height: 1,
                fontWeight: FontWeight.w700,
                letterSpacing: -0.4,
                color: onPage ? c.foreground : c.sidebarForeground,
              ),
            ),
            const SizedBox(height: 3),
            Text(
              'OMNICHANNEL CRM',
              style: TextStyle(
                fontSize: 10,
                height: 1,
                fontWeight: FontWeight.w500,
                letterSpacing: 0.5,
                color: onPage ? c.mutedForeground : Colors.white.withValues(alpha: 0.45),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
