import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../shared/ui/ui.dart';
import '../../shared/widgets/profile_avatar.dart';
import '../auth/auth_controller.dart';
import 'settings_api.dart';

// pages/Settings.tsx: Profile, Channel integrations, Employee Accounts (Admin
// only), Appearance and Notifications, top to bottom as on the web. Log out
// sits in the profile card there too, behind the same confirmation.

const _notifications = [
  ('n1', 'Email me when a new lead arrives', true),
  ('n2', 'Desktop push for assigned conversations', true),
  ('n3', 'Weekly performance digest', false),
];

const _channels = [
  (Channel.whatsapp, 'WhatsApp'),
  (Channel.facebook, 'Facebook'),
  (Channel.instagram, 'Instagram'),
  (Channel.email, 'Email'),
];

final _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  final _profileForm = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  String _role = 'Admin';
  String _avatarUrl = '';
  bool _saving = false;

  final _empForm = GlobalKey<FormState>();
  final _empName = TextEditingController();
  final _empEmail = TextEditingController();
  final _empPass = TextEditingController();
  bool _empSaving = false;

  // Local only on the web as well — these switches are not wired to the server.
  final _connected = {Channel.whatsapp: true, Channel.facebook: true, Channel.instagram: false, Channel.email: true};
  final _notifs = {for (final n in _notifications) n.$1: n.$3};

  @override
  void initState() {
    super.initState();
    // Fill the form once the profile arrives (and again after a pull-to-refresh).
    ref.listenManual<AsyncValue<Profile>>(profileProvider, (_, next) {
      next.whenOrNull(
        data: (p) => setState(() {
          _name.text = p.name;
          _email.text = p.email;
          _role = p.role;
          _avatarUrl = p.avatarUrl;
        }),
        // After the frame: this can fire from initState, before inherited widgets are readable.
        error: (_, __) => WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) showToast(context, 'Failed to load profile', error: true);
        }),
      );
    }, fireImmediately: true);
  }

  @override
  void dispose() {
    for (final c in [_name, _email, _empName, _empEmail, _empPass]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _required(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;
  String? _emailField(String? v) =>
      _required(v) ?? (_emailRe.hasMatch(v!.trim()) ? null : 'Enter a valid email address');

  /// Tapping the photo offers the three things that can be done with it.
  /// Nothing here saves on its own: like the rest of the form, a change takes
  /// effect on "Save changes".
  void _photoMenu() {
    final has = _avatarUrl.isNotEmpty;
    showAppSheet<void>(
      context,
      title: 'Profile photo',
      description: has ? null : 'No photo yet',
      builder: (ctx) {
        final c = ctx.colors;
        Widget option({
          required IconData icon,
          required String label,
          required VoidCallback onTap,
          Color? color,
        }) =>
            InkWell(
              onTap: () {
                Navigator.of(ctx).pop();
                onTap();
              },
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
                child: Row(
                  children: [
                    Icon(icon, size: 20, color: color ?? c.foreground),
                    const SizedBox(width: 14),
                    Text(label,
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: color ?? c.foreground)),
                  ],
                ),
              ),
            );

        return Padding(
          padding: EdgeInsets.only(bottom: 12 + MediaQuery.of(ctx).padding.bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (has) option(icon: LucideIcons.eye, label: 'View photo', onTap: _viewPhoto),
              option(icon: LucideIcons.camera, label: has ? 'Change photo' : 'Add photo', onTap: _pickPhoto),
              if (has)
                option(
                  icon: LucideIcons.trash2,
                  label: 'Remove photo',
                  color: const Color(0xFFDC2626),
                  onTap: _removePhoto,
                ),
            ],
          ),
        );
      },
    );
  }

  /// The photo at full size: pinch to zoom, tap anywhere to close.
  void _viewPhoto() {
    final image = decodeAvatar(_avatarUrl);
    if (image == null) return;
    showDialog<void>(
      context: context,
      barrierColor: Colors.black87,
      builder: (ctx) => GestureDetector(
        onTap: () => Navigator.of(ctx).pop(),
        child: Stack(
          children: [
            Center(
              child: InteractiveViewer(
                maxScale: 4,
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Image(image: image, fit: BoxFit.contain),
                ),
              ),
            ),
            Positioned(
              top: MediaQuery.of(ctx).padding.top + 8,
              right: 8,
              child: IconButton(
                tooltip: 'Close',
                icon: const Icon(LucideIcons.x, color: Colors.white),
                onPressed: () => Navigator.of(ctx).pop(),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _removePhoto() {
    setState(() => _avatarUrl = '');
    showToast(context, 'Photo removed — tap “Save changes” to confirm');
  }

  Future<void> _pickPhoto() async {
    final res = await FilePicker.pickFiles(type: FileType.image, withData: true);
    final f = res?.files.firstOrNull;
    if (f == null || !mounted) return;
    if (f.bytes == null) return showToast(context, 'Please choose an image file', error: true);
    if (f.size > 5 * 1024 * 1024) return showToast(context, 'Image too large (max 5MB)', error: true);
    try {
      final url = await avatarDataUrl(f.bytes!);
      if (!mounted) return;
      setState(() => _avatarUrl = url);
      showToast(context, 'Photo selected — click “Save changes” to update');
    } catch (_) {
      // Not decodable as an image (the web's "not image/*" case lands here too).
      if (mounted) showToast(context, "Couldn't process that image", error: true);
    }
  }

  Future<void> _saveProfile() async {
    if (!_profileForm.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    try {
      await ref.read(settingsApiProvider).saveProfile(name: _name.text, email: _email.text, avatarUrl: _avatarUrl);
      // PUT /profile writes the tenant's Admin record whoever is signed in, so
      // only an Admin's own session reflects the change.
      if (ref.read(authProvider).session?.isAdmin ?? false) {
        await ref.read(authProvider.notifier).updateProfile(
              name: _name.text.trim(),
              email: _email.text.trim(),
              avatarUrl: _avatarUrl,
            );
      }
      if (mounted) showToast(context, 'Profile updated successfully');
    } catch (e) {
      if (!mounted) return;
      final msg = e is StateError
          ? e.message
          : ApiClient.messageOf(e, offline: 'Failed to save profile', failed: 'Failed to update profile');
      showToast(context, msg, error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _confirmLogout() {
    showAppSheet<void>(
      context,
      title: 'Are you sure you want to log out?',
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Btn(label: 'No', variant: BtnVariant.outline, onPressed: () => Navigator.of(ctx).pop()),
            const SizedBox(width: 8),
            Btn(
              label: 'Yes, log out',
              variant: BtnVariant.brand,
              onPressed: () {
                Navigator.of(ctx).pop();
                // The router sends a signed-out session to /signin.
                ref.read(authProvider.notifier).logout();
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _addEmployee() async {
    if (!_empForm.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() => _empSaving = true);
    try {
      final emp = await ref
          .read(settingsApiProvider)
          .createEmployee(name: _empName.text, email: _empEmail.text, password: _empPass.text);
      ref.read(employeesProvider.notifier).add(emp);
      _empName.clear();
      _empEmail.clear();
      _empPass.clear();
      if (mounted) showToast(context, 'Employee created');
    } catch (e) {
      if (mounted) {
        showToast(context, ApiClient.messageOf(e, offline: 'Failed to create employee', failed: 'Failed'), error: true);
      }
    } finally {
      if (mounted) setState(() => _empSaving = false);
    }
  }

  Future<void> _removeEmployee(Employee emp) async {
    try {
      await ref.read(settingsApiProvider).deleteEmployee(emp.id);
    } on DioException catch (e) {
      // The web ignores the response status and drops the row once the server
      // has answered; only a request that never arrived leaves it in place.
      if (e.response == null) {
        if (mounted) showToast(context, ApiClient.messageOf(e), error: true);
        return;
      }
    }
    ref.read(employeesProvider.notifier).remove(emp.id);
    if (mounted) showToast(context, 'Employee removed');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final isAdmin = ref.watch(authProvider).session?.isAdmin ?? false;

    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      child: PageBody(
        onRefresh: () async {
          ref.invalidate(profileProvider);
          ref.invalidate(employeesProvider);
          await ref.read(profileProvider.future).catchError((_) => const Profile(name: '', email: '', role: '', avatarUrl: ''));
        },
        children: [
          Text('Manage your profile, channels and notifications.',
              style: TextStyle(fontSize: 13, color: c.mutedForeground)),
          const SizedBox(height: 16),
          _profileCard(),
          const SizedBox(height: 16),
          _channelsCard(),
          if (isAdmin) ...[
            const SizedBox(height: 16),
            _employeesCard(),
          ],
          const SizedBox(height: 16),
          _appearanceCard(),
          const SizedBox(height: 16),
          _notificationsCard(),
        ],
      ),
    );
  }

  Widget _profileCard() {
    final c = context.colors;
    return SectionCard(
      title: 'Profile',
      child: Form(
        key: _profileForm,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                GestureDetector(
                  onTap: _photoMenu,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      ProfileAvatar(src: _avatarUrl, size: 64),
                      Positioned(
                        right: -4,
                        bottom: -4,
                        child: Tooltip(
                          message: 'Profile photo options',
                          child: Container(
                            width: 28,
                            height: 28,
                            decoration: BoxDecoration(
                              color: Brand.primary,
                              shape: BoxShape.circle,
                              border: Border.all(color: c.card, width: 2),
                              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 3, offset: Offset(0, 1))],
                            ),
                            child: const Icon(LucideIcons.camera, size: 14, color: Colors.white),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(_name.text, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
                      Text('$_role · ${_email.text}', style: TextStyle(fontSize: 13, color: c.mutedForeground)),
                      Text(
                        _avatarUrl.isEmpty ? 'Tap the circle to add a photo' : 'Tap the photo for options',
                        style: TextStyle(fontSize: 11, color: c.mutedForeground),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Field(
              label: 'Full name',
              child: AppInput(controller: _name, validator: _required, onChanged: (_) => setState(() {})),
            ),
            const SizedBox(height: 16),
            Field(
              label: 'Email',
              child: AppInput(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                validator: _emailField,
                onChanged: (_) => setState(() {}),
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 12,
              runSpacing: 8,
              children: [
                Btn(
                  label: _saving ? 'Saving…' : 'Save changes',
                  variant: BtnVariant.brand,
                  onPressed: _saving ? null : _saveProfile,
                ),
                Btn(label: 'Log out', icon: LucideIcons.logOut, variant: BtnVariant.brand, onPressed: _confirmLogout),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _channelsCard() {
    final c = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    return SectionCard(
      title: 'Channel integrations',
      subtitle: 'Connect your business accounts to sync leads automatically.',
      child: Column(
        children: [
          for (var i = 0; i < _channels.length; i++) ...[
            if (i > 0) Divider(height: 1, color: c.border),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(
                children: [
                  // channelMeta: bg-slate-100 / text-slate-500 for every channel.
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: dark ? c.muted : const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(Radii.lg),
                    ),
                    child: Center(child: ChannelIcon(_channels[i].$1, size: 20, color: const Color(0xFF64748B))),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_channels[i].$2, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        Text(_connected[_channels[i].$1]! ? 'Connected and syncing' : 'Not connected',
                            style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                      ],
                    ),
                  ),
                  AppSwitch(
                    value: _connected[_channels[i].$1]!,
                    onChanged: (v) {
                      setState(() => _connected[_channels[i].$1] = v);
                      showToast(context, '${_channels[i].$2} ${v ? 'connected' : 'disconnected'}');
                    },
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _employeesCard() {
    final c = context.colors;
    final employees = ref.watch(employeesProvider).valueOrNull ?? const <Employee>[];
    return SectionCard(
      title: 'Employee Accounts',
      subtitle: 'Create employee logins and assign them to leads in Contacts.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final emp in employees) ...[
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(
                children: [
                  const ProfileAvatar(size: 36),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(emp.name, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        Text(emp.email, style: TextStyle(fontSize: 12, color: c.mutedForeground)),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Remove',
                    icon: Icon(LucideIcons.trash2, size: 16, color: c.destructive),
                    onPressed: () => _removeEmployee(emp),
                  ),
                ],
              ),
            ),
            Divider(height: 1, color: c.border),
          ],
          const SizedBox(height: 12),
          Form(
            key: _empForm,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Field(label: 'Name', child: AppInput(controller: _empName, hint: 'Jane Doe', validator: _required)),
                const SizedBox(height: 12),
                Field(
                  label: 'Email',
                  child: AppInput(
                    controller: _empEmail,
                    hint: 'jane@company.com',
                    keyboardType: TextInputType.emailAddress,
                    validator: _emailField,
                  ),
                ),
                const SizedBox(height: 12),
                Field(
                  label: 'Password',
                  child: AppInput(controller: _empPass, hint: '••••••••', obscure: true, validator: _required),
                ),
                const SizedBox(height: 16),
                Btn(
                  label: _empSaving ? 'Creating…' : 'Add Employee',
                  variant: BtnVariant.brand,
                  onPressed: _empSaving ? null : _addEmployee,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // Appearance — the only place the theme can be changed.
  Widget _appearanceCard() {
    final c = context.colors;
    final dark = ref.watch(themeModeProvider) == ThemeMode.dark;
    return SectionCard(
      title: 'Appearance',
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Dark mode', style: TextStyle(fontSize: 14)),
                const SizedBox(height: 2),
                Text('${dark ? 'Using the dark theme.' : 'Using the light theme.'} Saved on this device.',
                    style: TextStyle(fontSize: 12, color: c.mutedForeground)),
              ],
            ),
          ),
          AppSwitch(
            value: dark,
            onChanged: (on) {
              if (on != dark) ref.read(themeModeProvider.notifier).toggle();
            },
          ),
        ],
      ),
    );
  }

  Widget _notificationsCard() => SectionCard(
        title: 'Notifications',
        child: Column(
          children: [
            for (final (id, label, _) in _notifications)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Expanded(child: Text(label, style: const TextStyle(fontSize: 14))),
                    AppSwitch(value: _notifs[id]!, onChanged: (v) => setState(() => _notifs[id] = v)),
                  ],
                ),
              ),
          ],
        ),
      );
}
