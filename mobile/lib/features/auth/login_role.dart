import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_colors.dart';

// ROLE_UI in pages/Login.tsx plus the tile copy in pages/SignIn.tsx.
enum LoginRole {
  admin('admin', 'Admin'),
  employee('employee', 'employee');

  const LoginRole(this.path, this.apiValue);
  final String path; // /login/<path>
  final String apiValue; // what the backend expects in `role`

  static LoginRole? fromPath(String? p) =>
      LoginRole.values.where((r) => r.path == p).firstOrNull;

  RoleUi get ui => switch (this) {
        LoginRole.admin => const RoleUi(
            title: 'Admin sign in',
            blurb: 'Full access to all leads, contacts and settings.',
            tileTitle: 'Admin Login',
            tileBlurb: 'Full access to all leads, contacts and settings.',
            icon: LucideIcons.shieldCheck,
            gradient: [Brand.slate800, Brand.slate950],
          ),
        LoginRole.employee => const RoleUi(
            title: 'Employee sign in',
            blurb: 'Access your assigned conversations and leads.',
            tileTitle: 'Employee Login',
            tileBlurb: 'Access only your assigned conversations and leads.',
            icon: LucideIcons.circleUser,
            gradient: [Brand.emerald400, Brand.emerald600],
          ),
      };
}

class RoleUi {
  const RoleUi({
    required this.title,
    required this.blurb,
    required this.tileTitle,
    required this.tileBlurb,
    required this.icon,
    required this.gradient,
  });
  final String title, blurb, tileTitle, tileBlurb;
  final IconData icon;
  final List<Color> gradient;
}

// The gradient icon square (bg-gradient-to-br … text-white shadow-sm).
class RoleBadge extends StatelessWidget {
  const RoleBadge({super.key, required this.role, this.size = 40, this.radius = 12});
  final LoginRole role;
  final double size, radius;

  @override
  Widget build(BuildContext context) {
    final ui = role.ui;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: ui.gradient),
        boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
      ),
      child: Icon(ui.icon, size: 20, color: Colors.white),
    );
  }
}
