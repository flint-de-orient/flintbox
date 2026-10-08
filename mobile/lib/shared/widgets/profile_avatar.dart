import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_colors.dart';

/// components/Avatar.tsx — the profile photo stored on the user record
/// (User.avatarUrl), which Settings saves as a data: URL. Image.network cannot
/// open those, so they are decoded here; the shared UserAvatar only handles
/// http images.
/// The stored photo as something that can be drawn, or null when there is
/// none. Settings saves it as a data: URL, which Image.network cannot open.
ImageProvider? decodeAvatar(String src) {
  if (src.startsWith('data:')) {
    try {
      return MemoryImage(UriData.parse(src).contentAsBytes());
    } catch (_) {
      return null;
    }
  }
  return src.isEmpty ? null : NetworkImage(src);
}

class ProfileAvatar extends StatelessWidget {
  const ProfileAvatar({super.key, this.src = '', this.size = 40});
  final String src;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final image = decodeAvatar(src);
    final fallback = Center(child: Icon(LucideIcons.user, size: size * 0.52, color: c.mutedForeground));
    return Container(
      width: size,
      height: size,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(shape: BoxShape.circle, color: c.muted, border: Border.all(color: c.border)),
      child: image == null
          ? fallback
          : Image(image: image, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: (_, __, ___) => fallback),
    );
  }
}
