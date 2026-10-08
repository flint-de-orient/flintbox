import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../features/auth/auth_controller.dart';
import 'api/api_client.dart';
import 'storage/session_storage.dart';

final sessionStorageProvider = Provider((_) => SessionStorage());

final apiProvider = Provider<ApiClient>((ref) {
  return ApiClient(
    token: () => ref.read(authProvider).session?.token,
    tenantId: () => ref.read(authProvider).session?.tenantId,
    onUnauthorized: () => ref.read(authProvider.notifier).logout(),
  );
});

// Light by default, like the web's ThemeProvider defaultTheme="light".
// Remembered across launches, as next-themes does with localStorage.
class ThemeModeController extends Notifier<ThemeMode> {
  static const _key = 'themeMode';

  @override
  ThemeMode build() {
    SharedPreferences.getInstance().then((p) {
      if (p.getString(_key) == 'dark') state = ThemeMode.dark;
    });
    return ThemeMode.light;
  }

  Future<void> toggle() async {
    state = state == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    final p = await SharedPreferences.getInstance();
    await p.setString(_key, state == ThemeMode.dark ? 'dark' : 'light');
  }
}

final themeModeProvider = NotifierProvider<ThemeModeController, ThemeMode>(ThemeModeController.new);
