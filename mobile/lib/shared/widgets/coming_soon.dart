import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_colors.dart';
import 'app_card.dart';

// Placeholder for a route whose screen has not been ported from the web yet.
class ComingSoon extends StatelessWidget {
  const ComingSoon({super.key, required this.webPage});
  final String webPage; // the pages/*.tsx file this will mirror

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: AppCard(
          elevated: false,
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(LucideIcons.hammer, size: 28, color: c.mutedForeground),
              const SizedBox(height: 12),
              Text('Not built yet', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 4),
              Text(
                'Will mirror $webPage',
                style: TextStyle(fontSize: 13, color: c.mutedForeground),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
