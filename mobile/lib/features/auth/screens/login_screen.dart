import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_card.dart';
import '../../../shared/widgets/app_logo.dart';
import '../../../shared/widgets/app_text_field.dart';
import '../../../shared/widgets/aurora_background.dart';
import '../../../shared/widgets/toast.dart';
import '../auth_controller.dart';
import '../login_role.dart';

// pages/Login.tsx. With no role it is the neutral "Sign in to FlintBox" page.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.role});
  final LoginRole? role;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() => _loading = true);
    try {
      await ref.read(authProvider.notifier).login(
            email: _email.text.trim(),
            password: _password.text,
            role: widget.role?.apiValue,
          );
      if (!mounted) return;
      showToast(context, 'Welcome back!');
      // The router redirect sends Admins to /dashboard and employees to /inbox.
    } catch (e) {
      if (mounted) showToast(context, '$e', error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String? _required(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final t = Theme.of(context).textTheme;
    final role = widget.role;
    final ui = role?.ui;

    return Scaffold(
      body: AuroraBackground(
        child: SafeArea(
          child: Stack(
            children: [
              Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 48), // py-12; px narrowed so the role title fits a phone
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 512),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const AppLogo(variant: LogoVariant.page),
                        const SizedBox(height: 40),
                        AppCard(
                          padding: const EdgeInsets.all(32), // p-8
                          child: Form(
                            key: _form,
                            child: AutofillGroup(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (ui != null)
                                    Row(
                                      children: [
                                        RoleBadge(role: role!, radius: 16),
                                        const SizedBox(width: 16),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(ui.title, style: t.headlineMedium),
                                              const SizedBox(height: 2),
                                              Text(ui.blurb, style: TextStyle(fontSize: 14, color: c.mutedForeground)),
                                            ],
                                          ),
                                        ),
                                      ],
                                    )
                                  else ...[
                                    Text('Sign in to FlintBox', style: t.headlineMedium),
                                    const SizedBox(height: 6),
                                    Text(
                                      'Manage every lead from one beautiful inbox.',
                                      style: TextStyle(fontSize: 14, color: c.mutedForeground),
                                    ),
                                  ],
                                  const SizedBox(height: 48), // mt-6
                                  AppTextField(
                                    label: 'Email',
                                    hint: 'you@company.com',
                                    controller: _email,
                                    keyboardType: TextInputType.emailAddress,
                                    textInputAction: TextInputAction.next,
                                    autofillHints: const [AutofillHints.email],
                                    validator: _required,
                                  ),
                                  const SizedBox(height: 32), // space-y-4
                                  AppTextField(
                                    label: 'Password',
                                    hint: '••••••••',
                                    controller: _password,
                                    obscure: true,
                                    textInputAction: TextInputAction.done,
                                    autofillHints: const [AutofillHints.password],
                                    onSubmitted: (_) => _submit(),
                                    validator: _required,
                                  ),
                                  const SizedBox(height: 32),
                                  AppButton(
                                    label: 'Sign in',
                                    loadingLabel: 'Signing in…',
                                    loading: _loading,
                                    onPressed: _submit,
                                  ),
                                  if (ui != null) ...[
                                    const SizedBox(height: 20),
                                    InkWell(
                                      onTap: () => context.canPop() ? context.pop() : context.go('/signin'),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(LucideIcons.arrowLeft, size: 14, color: c.mutedForeground),
                                          const SizedBox(width: 6),
                                          Text(
                                            'Choose a different login',
                                            style: TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w500,
                                              color: c.mutedForeground,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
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
