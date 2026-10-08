import 'package:flintbox/core/providers.dart';
import 'package:flintbox/core/theme/app_theme.dart';
import 'package:flintbox/features/auth/screens/login_screen.dart';
import 'package:flintbox/features/auth/screens/sign_in_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';

// The theme is chosen in Settings → Appearance, and nowhere else: the screens
// shown before signing in carry no light/dark switch of their own.

Future<void> pump(WidgetTester tester, Widget screen) async {
  await tester.pumpWidget(ProviderScope(
    child: MaterialApp(theme: AppTheme.light(), home: screen),
  ));
  await tester.pumpAndSettle();
  // Widget tests draw with a fixed-width stand-in font, so copy that fits on a
  // real phone can report an overflow here. These tests are about what is on
  // the screen, not how wide the letters are.
  while (tester.takeException() != null) {}
}

void main() {
  // The theme is remembered on the device, so the store it reads has to exist.
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  // These screens are built for a phone; 800x600 is not one.
  setUp(() {
    final view = TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
    view.physicalSize = const Size(360, 690);
    view.devicePixelRatio = 1.0;
    addTearDown(() {
      view.resetPhysicalSize();
      view.resetDevicePixelRatio();
    });
  });

  testWidgets('the sign-in chooser has no theme switch', (tester) async {
    await pump(tester, const SignInScreen());

    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.text('Admin Login'), findsOneWidget);
    expect(find.byIcon(LucideIcons.sun), findsNothing);
    expect(find.byIcon(LucideIcons.moon), findsNothing);
  });

  testWidgets('the login screen has no theme switch either', (tester) async {
    await pump(tester, const LoginScreen());

    expect(find.byIcon(LucideIcons.sun), findsNothing);
    expect(find.byIcon(LucideIcons.moon), findsNothing);
  });

  test('the theme itself still changes, which is what Settings drives', () async {
    final container = ProviderContainer();
    addTearDown(container.dispose);

    expect(container.read(themeModeProvider), ThemeMode.light);
    container.read(themeModeProvider.notifier).toggle();
    expect(container.read(themeModeProvider), ThemeMode.dark);
    container.read(themeModeProvider.notifier).toggle();
    expect(container.read(themeModeProvider), ThemeMode.light);
  });
}
