import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/ui/ui.dart';
import '../platform_models.dart';
import '../platform_providers.dart';
import '../widgets/client_sheets.dart';
import '../widgets/platform_widgets.dart';

// pages/AdminClients.tsx — every account on FlintBox with its usage. The web
// expands a client in place; on a phone the expanded panel is its own screen
// (/clients/:id, ClientDetailScreen).
class AdminClientsScreen extends ConsumerStatefulWidget {
  const AdminClientsScreen({super.key});

  @override
  ConsumerState<AdminClientsScreen> createState() => _AdminClientsScreenState();
}

class _AdminClientsScreenState extends ConsumerState<AdminClientsScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(clientsProvider);
    final data = value.valueOrNull;
    final loading = value.isLoading && !value.hasValue;
    final error = value.hasError ? '${value.error}' : '';
    final clients = data?.clients ?? const <Client>[];

    final q = _query.trim().toLowerCase();
    final visible =
        q.isEmpty
            ? clients
            : clients
                .where(
                  (c) =>
                      [c.name, c.slug, c.adminEmail].where((v) => v.isNotEmpty).any((v) => v.toLowerCase().contains(q)),
                )
                .toList();

    return PageBody(
      onRefresh: () => ref.read(clientsProvider.notifier).reload(),
      children: [
        _Hero(totals: data?.totals, onAdd: () => showAddClientSheet(context)),
        const SizedBox(height: 16),
        if (error.isNotEmpty) ...[_ErrorBanner(error), const SizedBox(height: 16)],
        if (!loading && error.isEmpty && clients.isNotEmpty) ...[
          _ClientSearch(onChanged: (v) => setState(() => _query = v)),
          const SizedBox(height: 16),
        ],
        if (loading)
          for (var i = 0; i < 3; i++) ...[
            Container(
              height: 96,
              decoration: BoxDecoration(color: context.colors.muted, borderRadius: BorderRadius.circular(Radii.xl)),
            ),
            const SizedBox(height: 12),
          ]
        else if (error.isEmpty && visible.isEmpty)
          _NoClients(title: clients.isEmpty ? 'No clients yet' : 'No client matches “${_query.trim()}”')
        else
          for (final c in visible) ...[
            ClientCard(client: c, totals: data?.totals, onTap: () => context.push('/clients/${c.id}')),
            const SizedBox(height: 12),
          ],
      ],
    );
  }
}

// The dark-teal hero with the totals and "Add client".
class _Hero extends StatelessWidget {
  const _Hero({required this.totals, required this.onAdd});
  final ClientTotals? totals;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final t = totals;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.xl),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Brand.primary, Brand.primary500],
        ),
        boxShadow: const [BoxShadow(color: Color(0x26000000), blurRadius: 15, offset: Offset(0, 10))],
      ),
      child: Stack(
        children: [
          // The two soft glows behind the content.
          Positioned(right: -64, top: -64, child: _Glow(size: 208, color: Brand.emerald400.withValues(alpha: 0.2))),
          Positioned(
            bottom: -80,
            right: 112,
            child: _Glow(size: 160, color: const Color(0xFF60A5FA).withValues(alpha: 0.15)),
          ),
          Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(Radii.xl),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
                      ),
                      child: const Icon(LucideIcons.building2, size: 24, color: Colors.white),
                    ),
                    const SizedBox(width: 12),
                    const Expanded(
                      child: Text(
                        'Clients',
                        style: TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.6,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    TintButton(
                      label: 'Add client',
                      icon: LucideIcons.plus,
                      onPressed: onAdd,
                      gradient: const LinearGradient(colors: [Brand.secondary, Brand.emerald400]),
                      fg: Brand.primary,
                      bold: true,
                      height: 40,
                      fontSize: 14,
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'Every account on FlintBox, with its usage at a glance.',
                  style: TextStyle(fontSize: 14, color: Colors.white.withValues(alpha: 0.7)),
                ),
                if (t != null) ...[
                  const SizedBox(height: 20),
                  LayoutBuilder(
                    builder: (context, box) {
                      final w = (box.maxWidth - 12) / 2;
                      final tiles = <(String, String, IconData, String)>[
                        ('Clients', nf(t.clients), LucideIcons.building2, ''),
                        ('Users', nf(t.users), LucideIcons.users, ''),
                        ('Messages', nf(t.messages), LucideIcons.messageSquare, ''),
                        ('Contacts', nf(t.contacts), LucideIcons.contact, ''),
                        ('Bookings', nf(t.bookings), LucideIcons.calendarCheck, ''),
                        // AI spend, 30 days, every client together.
                        (
                          'AI · 30d',
                          t.pricingConfigured ? money(t.aiCost30d, t.currency) : compactTokens(t.aiTokens30d),
                          LucideIcons.sparkles,
                          '${compactTokens(t.aiTokens30d)} tokens · ${nf(t.aiCalls30d)} calls',
                        ),
                      ];
                      return Wrap(
                        spacing: 12,
                        runSpacing: 12,
                        children: [
                          for (final (label, value, icon, sub) in tiles)
                            SizedBox(width: w, child: _HeroStat(label: label, value: value, icon: icon, sub: sub)),
                        ],
                      );
                    },
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Glow extends StatelessWidget {
  const _Glow({required this.size, required this.color});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
      ),
    ),
  );
}

class _HeroStat extends StatelessWidget {
  const _HeroStat({required this.label, required this.value, required this.icon, this.sub = ''});
  final String label;
  final String value;
  final IconData icon;

  /// The second line the AI tile carries; empty on the plain counts.
  final String sub;

  @override
  Widget build(BuildContext context) {
    final dim = Colors.white.withValues(alpha: 0.7);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: Colors.white.withValues(alpha: 0.1)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 14, color: dim),
              const SizedBox(width: 6),
              Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: dim)),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: sub.isEmpty ? 24 : 18,
              fontWeight: FontWeight.w700,
              color: Colors.white,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          if (sub.isNotEmpty)
            Text(
              sub,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 10, color: Colors.white.withValues(alpha: 0.5)),
            ),
        ],
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);
  final String message;

  @override
  Widget build(BuildContext context) {
    final d = context.colors.destructive;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: d.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: d.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.circleAlert, size: 16, color: d),
          const SizedBox(width: 8),
          Expanded(child: Text(message, style: TextStyle(fontSize: 14, color: d))),
        ],
      ),
    );
  }
}

// The web pins this box to #F8FAFC with dark text in both themes.
class _ClientSearch extends StatelessWidget {
  const _ClientSearch({required this.onChanged});
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: Brand.neutral,
        borderRadius: BorderRadius.circular(Radii.md),
        border: Border.all(color: c.border),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.search, size: 16, color: c.mutedForeground),
          const SizedBox(width: 8),
          Expanded(
            child: TextField(
              onChanged: onChanged,
              style: const TextStyle(fontSize: 14, color: Tw.neutral900),
              cursorColor: Tw.neutral900,
              decoration: const InputDecoration(
                hintText: 'Search by client name, slug or admin email…',
                hintStyle: TextStyle(fontSize: 14, color: Tw.neutral500),
                filled: false,
                isDense: true,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _NoClients extends StatelessWidget {
  const _NoClients({required this.title});
  final String title;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final dark = isDark(context);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 64, horizontal: 16),
      decoration: BoxDecoration(
        color: c.card,
        borderRadius: BorderRadius.circular(Radii.xl),
        border: Border.all(color: c.border),
      ),
      child: Column(
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(Radii.xl),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: dark ? [const Color(0x33064E3B), const Color(0x331E3A8A)] : [Tw.emerald50, Tw.blue50],
              ),
            ),
            child: const Icon(LucideIcons.building2, size: 32, color: Brand.secondary),
          ),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -0.4),
          ),
        ],
      ),
    );
  }
}

/// The collapsed client row: initials, name + slug, admin email, id, category,
/// and the two headline figures.
class ClientCard extends StatelessWidget {
  const ClientCard({super.key, required this.client, this.totals, this.onTap});
  final Client client;

  /// Only the totals say whether the server has rates configured, which
  /// decides between money and tokens in the AI column.
  final ClientTotals? totals;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final cl = client;
    final priced = totals?.pricingConfigured ?? false;
    final currency = totals?.currency ?? 'INR';
    return Material(
      color: c.card,
      borderRadius: BorderRadius.circular(Radii.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(Radii.xl),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(Radii.xl),
            border: Border.all(color: c.border),
            boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
          ),
          child: Column(
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ClientInitials(name: cl.name),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                cl.name,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(color: c.muted, borderRadius: BorderRadius.circular(999)),
                              child: Text(
                                cl.slug,
                                style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: c.mutedForeground),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          cl.adminEmail.isEmpty ? 'No admin user' : cl.adminEmail,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, color: c.mutedForeground),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          cl.id,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 11, fontFamily: 'monospace', color: c.mutedForeground),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              // The web row is `flex-wrap`: on a narrow phone the AI figure drops
              // to a second line rather than squeezing the others off the card.
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  CategoryPill(category: cl.category),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Wrap(
                      alignment: WrapAlignment.end,
                      spacing: 20,
                      runSpacing: 8,
                      children: [
                        for (final (label, value, sub) in [
                          ('Users', nf(cl.users), ''),
                          ('Messages', nf(cl.messages), ''),
                          // What the lead scoring has cost this client over 30 days,
                          // or the tokens when no rate is configured for the model.
                          if (priced)
                            (
                              'AI · 30d',
                              (cl.ai.costApproximate ? '≈' : '') + money(cl.ai.cost30d, currency),
                              '${compactTokens(cl.ai.tokens30d)} tokens',
                            )
                          else
                            ('AI · 30d', compactTokens(cl.ai.tokens30d), ''),
                        ])
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              UpperLabel(label),
                              Text(
                                value,
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w700,
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                              if (sub.isNotEmpty) Text(sub, style: TextStyle(fontSize: 10, color: c.mutedForeground)),
                            ],
                          ),
                      ],
                    ),
                  ),
                  if (onTap != null) ...[
                    const SizedBox(width: 8),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Icon(LucideIcons.chevronRight, size: 16, color: c.mutedForeground),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// h-11 w-11 rounded-xl emerald gradient with the first two letters.
class ClientInitials extends StatelessWidget {
  const ClientInitials({super.key, required this.name});
  final String name;

  @override
  Widget build(BuildContext context) => Container(
    width: 44,
    height: 44,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(Radii.xl),
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Brand.secondary, Brand.emerald400],
      ),
      boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
    ),
    child: Text(
      (name.length > 2 ? name.substring(0, 2) : name).toUpperCase(),
      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: Colors.white),
    ),
  );
}

class CategoryPill extends StatelessWidget {
  const CategoryPill({super.key, required this.category});
  final String category;

  @override
  Widget build(BuildContext context) {
    final dark = isDark(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: dark ? Tw.emerald950.withValues(alpha: 0.4) : Tw.emerald50,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        categoryLabel(category),
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: dark ? Brand.emerald400 : Tw.emerald700),
      ),
    );
  }
}
