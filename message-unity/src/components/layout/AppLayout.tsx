import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Inbox as InboxIcon,
  Users,
  Settings as SettingsIcon,
  Bell,
  Search,
  LogOut,
  Menu,
  BookOpen,
  CalendarDays,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const adminNav = [
  { to: "/dashboard",      label: "Dashboard",      icon: LayoutDashboard },
  { to: "/leads",          label: "Leads Box",       icon: BookOpen },
  { to: "/inbox",          label: "Unified Inbox",   icon: InboxIcon },
  { to: "/contacts",       label: "Contacts",        icon: Users },
  { to: "/settings",       label: "Settings",        icon: SettingsIcon },
  { to: "/schedule-leads", label: "Register Leads",  icon: CalendarDays },
];

const employeeNav = [
  { to: "/inbox",    label: "My Conversations", icon: InboxIcon },
  { to: "/contacts", label: "My Leads",         icon: Users },
];

const channelNav = [
  { to: "/inbox/whatsapp",  label: "WhatsApp",  channel: "whatsapp"  as const, countUrl: "/api-backend/wp/conversations" },
  { to: "/inbox/facebook",  label: "Facebook",  channel: "facebook"  as const, countUrl: "/api-backend/fb/conversations" },
  { to: "/inbox/instagram", label: "Instagram", channel: "instagram" as const, countUrl: "/api-backend/insta/conversations" },
  { to: "/inbox/email",     label: "Email",     channel: "email"     as const, countUrl: "/api-backend/conversations" },
];

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const [profile, setProfile] = useState({ name: "", email: "", avatarColor: "from-violet-400 to-fuchsia-500", avatarUrl: "" });
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userName = localStorage.getItem("userName") ?? "";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const tenantSlug = localStorage.getItem("tenantSlug") ?? "nawjan";
  const mainNav  = isAdmin ? adminNav : employeeNav;

  const fetchProfile = () => {
    fetch("/api-backend/profile")
      .then((r) => r.json())
      .then((data) => setProfile({
        name:        data.name        ?? "",
        email:       data.email       ?? "",
        avatarColor: data.avatarColor ?? "from-violet-400 to-fuchsia-500",
        avatarUrl:   data.avatarUrl   ?? "",
      }))
      .catch(() => {});
  };

  const fetchChannelCounts = () => {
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
    fetchProfile();
    fetchChannelCounts();
    const onFocus = () => { fetchProfile(); fetchChannelCounts(); };
    const onProfileUpdated = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d) setProfile((prev) => ({ ...prev, ...d }));
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("profile-updated", onProfileUpdated as EventListener);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("profile-updated", onProfileUpdated as EventListener);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = (e: React.MouseEvent) => {
    e.stopPropagation();
    localStorage.clear();
    navigate("/signin");
  };

  const SidebarContent = () => (
    <>
      <div className="px-5 py-5">
        <Logo />
      </div>



      <div className="flex-1 space-y-6 overflow-y-auto px-3 scrollbar-thin">
        <nav className="space-y-1">
          {mainNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/dashboard"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "text-white shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
              style={({ isActive }) => isActive ? { backgroundColor: "#10B981" } : {}}
            >
              <item.icon className="h-4 w-4" />
              {item.to === "/schedule-leads" && tenantSlug === "easymakan"
                ? "Schedule Booking"
                : item.to === "/leads" && tenantSlug === "easymakan"
                ? "Listings"
                : item.label}
            </NavLink>
          ))}

          {isAdmin && (
            <button
              onClick={() => {
                const slug = localStorage.getItem("tenantSlug") ?? "nawjan";
                window.open(slug === "easymakan" ? "/easymakan-schedule" : "/schedule", "_blank");
                setOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <CalendarDays className="h-4 w-4" />
              Schedule
            </button>
          )}
        </nav>

        {/* Channel sub-nav */}
        <div>
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                      "flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "text-white"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                    )
                  }
                  style={({ isActive }) => isActive ? { backgroundColor: "#10B981" } : {}}
                >
                  <span className="flex items-center gap-3">
                    <ChannelIcon channel={item.channel} className="h-4 w-4 text-sidebar-foreground/60" />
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

      {/* Bottom profile + logout */}
      <div className="border-t border-sidebar-border p-3">
        <button
          onClick={() => isAdmin && navigate("/settings")}
          className="flex w-full items-center gap-3 rounded-lg p-2 transition-colors hover:bg-sidebar-accent"
        >
          <Avatar size={36} src={isAdmin ? (profile.avatarUrl || undefined) : undefined} />
          <div className="min-w-0 flex-1 text-left">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">
              {isAdmin ? profile.name : userName}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-sidebar-foreground/50">
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#10B981" }} />
              {isAdmin ? "Admin" : "Employee"}
            </p>
          </div>
          <span
            role="button"
            aria-label="Log out"
            onClick={handleLogout}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground hover:bg-sidebar-accent"
          >
            <LogOut className="h-4 w-4" />
          </span>
        </button>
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background px-4 md:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>

          <div className="relative hidden max-w-md flex-1 sm:block">
            <Search
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground"
              style={{ left: 12, width: 16, height: 16 }}
            />
            <Input
              type="search"
              placeholder="Search leads, messages, tags…"
              // The field keeps its light background in dark mode, so the text and
              // placeholder are pinned dark rather than inheriting the theme's white.
              className="h-10 rounded-md border-border text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:ring-2"
              style={{ backgroundColor: "#F8FAFC", paddingLeft: 36, paddingRight: 14 }}
            />
          </div>

          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Notifications">
              <Bell className="h-[1.1rem] w-[1.1rem]" />
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden bg-aurora">
          <div className="h-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
