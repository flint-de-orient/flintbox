import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Inbox as InboxIcon,
  Building2,
  Users,
  Settings as SettingsIcon,
  Menu,
  BookOpen,
  CalendarDays,
  LayoutTemplate,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { ChannelIcon } from "@/components/ChannelIcon";
import { NotificationBell } from "@/components/NotificationBell";
import { PAGE_HEADING_SLOT } from "@/components/layout/PageHeading";
import { Badge } from "@/components/ui/badge";
import { refreshTenantSettings, tenantConfig } from "@/lib/tenant";
import { cn } from "@/lib/utils";

// siteVisitOnly items are dropped for every client except real-estate ones.
const adminNav: { to: string; label: string; icon: typeof BookOpen; siteVisitOnly?: boolean }[] = [
  { to: "/dashboard",      label: "Dashboard",      icon: LayoutDashboard },
  { to: "/leads",          label: "Leads Box",       icon: BookOpen },
  { to: "/inbox",          label: "Unified Inbox",   icon: InboxIcon },
  { to: "/inbox/customers", label: "Customers",      icon: UserCheck, siteVisitOnly: true },
  { to: "/contacts",       label: "Contacts",        icon: Users },
  { to: "/settings",       label: "Settings",        icon: SettingsIcon },
  { to: "/templates",      label: "Template",        icon: LayoutTemplate },
  { to: "/schedule-leads", label: "Register Leads",  icon: CalendarDays },
];

// What the clinic tenant calls two of the shared admin routes. The routes are
// unchanged — only the label and icon differ, and only for that tenant.
const MEDICAL_NAV: Record<string, { label: string; icon: typeof BookOpen }> = {
  "/leads":          { label: "Appointment Setting",  icon: Stethoscope },
  "/schedule-leads": { label: "Register Appointment", icon: CalendarDays },
};

const employeeNav = [
  { to: "/inbox",    label: "My Conversations", icon: InboxIcon },
  { to: "/contacts", label: "My Leads",         icon: Users },
];

// FlintBox's own tenant manages clients and owns no leads or messages, so it
// gets these two instead of the inbox/leads nav, which would render empty.
const platformNav = [
  { to: "/clients",            label: "Clients",   icon: Building2 },
  { to: "/template-requests",  label: "Templates", icon: LayoutTemplate },
  { to: "/settings",           label: "Settings",  icon: SettingsIcon },
];

const channelNav = [
  { to: "/inbox/whatsapp",  label: "WhatsApp",  channel: "whatsapp"  as const, countUrl: "/api-backend/wp/conversations" },
  { to: "/inbox/facebook",  label: "Facebook",  channel: "facebook"  as const, countUrl: "/api-backend/fb/conversations" },
  { to: "/inbox/instagram", label: "Instagram", channel: "instagram" as const, countUrl: "/api-backend/insta/conversations" },
  { to: "/inbox/email",     label: "Email",     channel: "email"     as const, countUrl: "/api-backend/conversations" },
];

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const tenant = tenantConfig();
  const mainNav = tenant.platform
    ? platformNav
    : isAdmin
    ? adminNav.filter((item) => !item.siteVisitOnly || tenant.siteVisit)
    : employeeNav;

  // Pick up settings changed since this session signed in (a new send webhook,
  // a category change) without making anyone log out.
  useEffect(() => { refreshTenantSettings(); }, []);

  const fetchChannelCounts = () => {
    // The platform tenant shows no channel nav, so there is nothing to count.
    if (tenant.platform) return;
    if (isAdmin) {
      // Admin: total deduped conversations per channel
      channelNav.forEach((ch) => {
        fetch(ch.countUrl)
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data)) {
              setChannelCounts((prev) => ({ ...prev, [ch.channel]: data.length }));
            }
          })
          .catch(() => {});
      });
    } else if (userId) {
      // Employee: count of leads admin assigned to them, grouped by channel
      fetch(`/api-backend/assignments/employee/${userId}`)
        .then((r) => r.json())
        .then((data: { channel: string }[]) => {
          if (!Array.isArray(data)) return;
          const next: Record<string, number> = {};
          data.forEach((a) => { next[a.channel] = (next[a.channel] ?? 0) + 1; });
          setChannelCounts(next);
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    fetchChannelCounts();
    const onFocus = () => fetchChannelCounts();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const SidebarContent = () => (
    <>
      <div className="px-5 py-3">
        <Logo />
      </div>



      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-2 scrollbar-thin">
        <nav className="shrink-0 space-y-[9px]">
          {mainNav.map((item) => {
            // The clinic tenant calls two of the shared routes something else.
            const medicalItem = tenant.medical ? MEDICAL_NAV[item.to] : undefined;
            const Icon = medicalItem?.icon ?? item.icon;
            return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/dashboard"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-[8px] text-sm font-medium transition-colors",
                  isActive
                    ? "text-white shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
              style={({ isActive }) => isActive ? { backgroundColor: "#10B981" } : {}}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {medicalItem
                ? medicalItem.label
                : item.to === "/schedule-leads" && tenant.siteVisit
                ? "Schedule Booking"
                : item.to === "/leads" && tenant.siteVisit
                ? "Listings"
                : item.label}
            </NavLink>
            );
          })}
        </nav>

        {/* Channel sub-nav — the platform tenant has no channels of its own. */}
        <div hidden={tenant.platform} className="shrink-0">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Channels
          </p>
          <nav className="space-y-1">
            {channelNav.map((item) => {
              const count = channelCounts[item.channel] ?? 0;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 py-[8px] text-sm font-medium transition-colors",
                      isActive
                        ? "text-white"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                    )
                  }
                  style={({ isActive }) => isActive ? { backgroundColor: "#10B981" } : {}}
                >
                  <span className="flex items-center gap-3">
                    <ChannelIcon channel={item.channel} className="h-4 w-4 shrink-0 text-sidebar-foreground/60" />
                    {item.label}
                  </span>
                  {count > 0 && (
                    <Badge
                      variant="secondary"
                      className="h-5 min-w-5 justify-center rounded-full px-1.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: "#10B981" }}
                    >
                      {count}
                    </Badge>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

    </>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-foreground/30 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute left-0 top-0 flex h-full w-72 flex-col border-r border-sidebar-border bg-sidebar animate-slide-in">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* The page gradient runs behind the top bar too, so the bar blends into
          the page instead of leaving a band of a different colour above it. */}
      <div className="flex min-w-0 flex-1 flex-col bg-aurora">
        {/* data-surface is set by PageHeading, so the bar matches the page under it. */}
        <header className="flex min-h-14 shrink-0 items-center gap-3 px-4 py-2 data-[surface=card]:border-b data-[surface=card]:border-border data-[surface=card]:bg-card md:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Pages put their title here — see components/layout/PageHeading. */}
          <div id={PAGE_HEADING_SLOT} className="min-w-0 flex-1" />

          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">
          <div className="h-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
