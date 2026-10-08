import 'package:flutter/material.dart';

// Mirrors the semantic tokens in message-unity/src/index.css (:root and .dark).
// Values are written as HSL exactly as the CSS has them, so a token changed on
// the web can be copied here one-for-one.
Color _hsl(double h, double s, double l, [double a = 1]) =>
    HSLColor.fromAHSL(a, h, s / 100, l / 100).toColor();

// Brand palette — same in both modes.
class Brand {
  static const primary = Color(0xFF062127); // deep dark teal
  static const primary500 = Color(0xFF0D6270); // mid teal
  static const primary600 = Color(0xFF094E59);
  static const secondary = Color(0xFF10B981); // emerald
  static const tertiary = Color(0xFF3B82F6); // blue
  static const neutral = Color(0xFFF8FAFC);

  static const slate800 = Color(0xFF1E293B);
  static const slate950 = Color(0xFF020617);
  static const emerald400 = Color(0xFF34D399);
  static const emerald600 = Color(0xFF059669);

  // --gradient-primary
  static const gradientPrimary = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primary, primary500],
  );
}

@immutable
class AppColors extends ThemeExtension<AppColors> {
  const AppColors({
    required this.background,
    required this.foreground,
    required this.card,
    required this.cardForeground,
    required this.primary,
    required this.primaryForeground,
    required this.secondary,
    required this.secondaryForeground,
    required this.muted,
    required this.mutedForeground,
    required this.accent,
    required this.accentForeground,
    required this.destructive,
    required this.success,
    required this.warning,
    required this.border,
    required this.input,
    required this.ring,
    required this.whatsapp,
    required this.facebook,
    required this.instagram,
    required this.email,
    required this.sidebar,
    required this.sidebarForeground,
    required this.sidebarPrimary,
    required this.sidebarAccent,
    required this.sidebarAccentForeground,
    required this.sidebarBorder,
    required this.auroraGreen,
    required this.auroraBlue,
    required this.shadowLg,
    required this.shadowGlow,
  });

  final Color background, foreground, card, cardForeground;
  final Color primary, primaryForeground, secondary, secondaryForeground;
  final Color muted, mutedForeground, accent, accentForeground;
  final Color destructive, success, warning;
  final Color border, input, ring;
  final Color whatsapp, facebook, instagram, email;
  final Color sidebar, sidebarForeground, sidebarPrimary, sidebarAccent;
  final Color sidebarAccentForeground, sidebarBorder;
  // --gradient-aurora stops
  final Color auroraGreen, auroraBlue;
  // --shadow-lg / --shadow-glow
  final List<BoxShadow> shadowLg, shadowGlow;

  static final light = AppColors(
    background: _hsl(210, 40, 98),
    foreground: _hsl(196, 73, 9),
    card: _hsl(0, 0, 100),
    cardForeground: _hsl(196, 73, 9),
    primary: _hsl(196, 73, 9),
    primaryForeground: _hsl(0, 0, 100),
    secondary: _hsl(152, 84, 39),
    secondaryForeground: _hsl(0, 0, 100),
    muted: _hsl(210, 20, 95),
    mutedForeground: _hsl(215, 16, 47),
    accent: _hsl(152, 84, 95),
    accentForeground: _hsl(152, 84, 25),
    destructive: _hsl(0, 84, 60),
    success: _hsl(152, 84, 39),
    warning: _hsl(38, 95, 55),
    border: _hsl(214, 32, 91),
    input: _hsl(214, 32, 91),
    ring: _hsl(152, 84, 39),
    whatsapp: _hsl(142, 70, 45),
    facebook: _hsl(217, 89, 56),
    instagram: _hsl(320, 75, 56),
    email: _hsl(25, 95, 58),
    sidebar: _hsl(196, 73, 9),
    sidebarForeground: _hsl(210, 40, 90),
    sidebarPrimary: _hsl(152, 84, 39),
    sidebarAccent: _hsl(196, 60, 14),
    sidebarAccentForeground: _hsl(210, 40, 95),
    sidebarBorder: _hsl(196, 50, 16),
    auroraGreen: const Color.fromRGBO(16, 185, 129, 0.10),
    auroraBlue: const Color.fromRGBO(59, 130, 246, 0.08),
    shadowLg: const [
      BoxShadow(color: Color.fromRGBO(6, 33, 39, 0.08), blurRadius: 24, offset: Offset(0, 8)),
    ],
    shadowGlow: const [
      BoxShadow(color: Color.fromRGBO(16, 185, 129, 0.25), blurRadius: 20, offset: Offset(0, 4)),
    ],
  );

  static final dark = AppColors(
    background: _hsl(196, 73, 5),
    foreground: _hsl(210, 40, 96),
    card: _hsl(196, 60, 8),
    cardForeground: _hsl(210, 40, 96),
    primary: _hsl(152, 84, 39),
    primaryForeground: _hsl(196, 73, 5),
    secondary: _hsl(196, 60, 14),
    secondaryForeground: _hsl(210, 40, 96),
    muted: _hsl(196, 50, 12),
    mutedForeground: _hsl(215, 16, 60),
    accent: _hsl(196, 50, 16),
    accentForeground: _hsl(152, 84, 70),
    destructive: _hsl(0, 70, 55),
    success: _hsl(152, 70, 50),
    warning: _hsl(38, 95, 60),
    border: _hsl(196, 40, 18),
    input: _hsl(196, 40, 18),
    ring: _hsl(152, 84, 39),
    whatsapp: _hsl(142, 65, 50),
    facebook: _hsl(217, 89, 65),
    instagram: _hsl(320, 75, 65),
    email: _hsl(25, 95, 62),
    sidebar: _hsl(196, 73, 4),
    sidebarForeground: _hsl(210, 30, 80),
    sidebarPrimary: _hsl(152, 84, 39),
    sidebarAccent: _hsl(196, 60, 10),
    sidebarAccentForeground: _hsl(210, 40, 95),
    sidebarBorder: _hsl(196, 50, 12),
    auroraGreen: const Color.fromRGBO(16, 185, 129, 0.15),
    auroraBlue: const Color.fromRGBO(59, 130, 246, 0.12),
    shadowLg: const [
      BoxShadow(color: Color.fromRGBO(0, 0, 0, 0.5), blurRadius: 24, offset: Offset(0, 8)),
    ],
    shadowGlow: const [
      BoxShadow(color: Color.fromRGBO(16, 185, 129, 0.35), blurRadius: 20, offset: Offset(0, 4)),
    ],
  );

  @override
  AppColors copyWith() => this;

  // Theme switches are instant on the web too (no colour tween), so no lerp.
  @override
  AppColors lerp(ThemeExtension<AppColors>? other, double t) =>
      (t < 0.5 || other is! AppColors) ? this : other;
}

extension AppColorsX on BuildContext {
  AppColors get colors => Theme.of(this).extension<AppColors>()!;
}
