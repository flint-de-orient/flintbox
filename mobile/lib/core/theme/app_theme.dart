import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_colors.dart';

// Radii from tailwind.config.ts: sm 6, md 8, lg 12, xl/2xl 16.
class Radii {
  static const sm = 6.0;
  static const md = 8.0;
  static const lg = 12.0;
  static const xl = 16.0;
}

class AppTheme {
  static ThemeData light() => _build(AppColors.light, Brightness.light);
  static ThemeData dark() => _build(AppColors.dark, Brightness.dark);

  static ThemeData _build(AppColors c, Brightness brightness) {
    // Inter, same as the web's font-family.
    final base = GoogleFonts.interTextTheme(
      ThemeData(brightness: brightness).textTheme,
    ).apply(bodyColor: c.foreground, displayColor: c.foreground);

    // h1–h6 on the web: weight 700, letter-spacing -0.02em.
    TextStyle heading(TextStyle? s, double size) =>
        s!.copyWith(fontSize: size, fontWeight: FontWeight.w700, letterSpacing: -0.02 * size, height: 1.2);

    final text = base.copyWith(
      headlineMedium: heading(base.headlineMedium, 24), // text-2xl
      titleLarge: heading(base.titleLarge, 20),
      titleMedium: heading(base.titleMedium, 16),
      bodyMedium: base.bodyMedium!.copyWith(fontSize: 14, height: 1.6), // text-sm
      bodySmall: base.bodySmall!.copyWith(fontSize: 12, color: c.mutedForeground),
      labelLarge: base.labelLarge!.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    );

    final inputBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(Radii.md),
      borderSide: BorderSide(color: c.input),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      scaffoldBackgroundColor: c.background,
      colorScheme: ColorScheme(
        brightness: brightness,
        primary: c.primary,
        onPrimary: c.primaryForeground,
        secondary: c.secondary,
        onSecondary: c.secondaryForeground,
        error: c.destructive,
        onError: Colors.white,
        surface: c.card,
        onSurface: c.foreground,
        outline: c.border,
      ),
      textTheme: text,
      dividerColor: c.border,
      splashFactory: InkSparkle.splashFactory,
      inputDecorationTheme: InputDecorationTheme(
        isDense: true,
        filled: true,
        fillColor: c.background,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        hintStyle: TextStyle(color: c.mutedForeground, fontSize: 14),
        border: inputBorder,
        enabledBorder: inputBorder,
        focusedBorder: inputBorder.copyWith(borderSide: BorderSide(color: c.ring, width: 2)),
        errorBorder: inputBorder.copyWith(borderSide: BorderSide(color: c.destructive)),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: c.card,
        contentTextStyle: TextStyle(color: c.foreground, fontSize: 14),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Radii.md),
          side: BorderSide(color: c.border),
        ),
      ),
      extensions: [c],
    );
  }
}
