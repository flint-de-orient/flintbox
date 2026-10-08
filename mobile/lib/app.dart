import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/providers.dart';
import 'core/router/app_router.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_controller.dart';
import 'features/push/push_service.dart';
import 'shared/widgets/splash_gate.dart';

class FlintBoxApp extends ConsumerWidget {
  const FlintBoxApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final restoring = ref.watch(authProvider.select((a) => a.restoring));
    // Starts push: registers the phone once signed in, routes notification taps.
    ref.watch(pushProvider);
    return MaterialApp.router(
      title: 'FlintBox',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: ref.watch(themeModeProvider),
      routerConfig: ref.watch(routerProvider),
      // Brand splash while the saved session is read, so the router never
      // flashes sign-in for an already signed-in user.
      builder: (context, child) => SplashGate(ready: !restoring, child: child),
    );
  }
}
