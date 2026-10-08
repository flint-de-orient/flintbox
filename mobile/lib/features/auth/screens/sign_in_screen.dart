import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/app_card.dart';
import '../../../shared/widgets/aurora_background.dart';
import '../login_role.dart';

// pages/SignIn.tsx — pick Admin or Employee, then the per-role login screen.
class SignInScreen extends StatelessWidget {
  const SignInScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    return Scaffold(
      body: AuroraBackground(
        grid: true,
        child: SafeArea(
          child: Stack(
            children: [
              Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32), // px-3 py-8
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 448),
                    child: Column(
                      children: [
                        Container(
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(16),
                            boxShadow: c.shadowLg,
                          ),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(16),
                            child: Image.asset('assets/images/logo.jpg', width: 48, height: 48, fit: BoxFit.cover),
                          ),
                        ),
                        const SizedBox(height: 16), // gap-2
                        Text('Welcome back', style: t.headlineMedium),
                        const SizedBox(height: 6),
                        Text(
                          "Choose how you'd like to sign in",
                          style: TextStyle(fontSize: 14, color: c.mutedForeground),
                        ),
                        const SizedBox(height: 20),
                        AppCard(
                          padding: const EdgeInsets.all(10),
                          child: Column(
                            children: [
                              for (final role in LoginRole.values) ...[
                                _RoleTile(role: role),
                                if (role != LoginRole.values.last) const SizedBox(height: 16), // gap-2
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(LucideIcons.lock, size: 14, color: c.mutedForeground),
                            const SizedBox(width: 6),
                            Text(
                              'Secured with encrypted, tenant-isolated access',
                              style: TextStyle(fontSize: 12, color: c.mutedForeground),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RoleTile extends StatelessWidget {
  const _RoleTile({required this.role});
  final LoginRole role;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final ui = role.ui;
    return Material(
      color: c.background,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => context.push('/login/${role.path}'),
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: c.border),
          ),
          child: Row(
            children: [
              RoleBadge(role: role, size: 40, radius: 12),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(ui.tileTitle, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: c.foreground)),
                    const SizedBox(height: 2),
                    Text(ui.tileBlurb, style: TextStyle(fontSize: 12, height: 1.375, color: c.mutedForeground)),
                  ],
                ),
              ),
              Icon(LucideIcons.arrowRight, size: 16, color: c.mutedForeground),
            ],
          ),
        ),
      ),
    );
  }
}
