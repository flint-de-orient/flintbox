import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Inbox as InboxIcon,
  Building2,
  Users,
  Settings as SettingsIcon,
  Search,
  LogOut,
  Menu,
  BookOpen,
  CalendarDays,
  Stethoscope,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { Logo } from "@/components/Logo";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelIcon } from "@/components/ChannelIcon";
import { NotificationBell } from "@/components/NotificationBell";
import { Badge } from "@/components/ui/badge";
import { tenantConfig, bookingUrl } from "@/lib/tenant";
import { cn } from "@/lib/utils";

const adminNav = [
  { to: "/dashboard",      label: "Dashboard",      icon: LayoutDashboard },
  { to: "/leads",          label: "Leads Box",       icon: BookOpen },
  { to: "/inbox",          label: "Unified Inbox",   icon: InboxIcon },
  { to: "/contacts",       label: "Contacts",        icon: Users },
  { to: "/settings",       label: "Settings",        icon: SettingsIcon },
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
  { to: "/clients",  label: "Clients",  icon: Building2 },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

const channelNav = [
  { to: "/inbox/whatsapp",  label: "WhatsApp",  channel: "whatsapp"  as const, countUrl: "/api-backend/wp/conversations" },
  { to: "/inbox/facebook",  label: "Facebook",  channel: "facebook"  as const, countUrl: "/api-backend/fb/conversations" },
  { to: "/inbox/instagram", label: "Instagram", channel: "instagram" as const, countUrl: "/api-backend/insta/conversations" },
  { to: "/inbox/email",     label: "Email",     channel: "email"     as const, countUrl: "/api-backend/conversations" },
];

interface SearchBooking {
  _id: string;
  name: string;
  phone?: string;
  chamber?: string;
  project?: string;
  visit_date?: string;
  visit_time?: string;
}

// Clinic tenant only: live header search over appointment bookings (patient
// name / phone / chamber). Picking a result jumps to the bookings page,
// pre-filtered to that patient.
function PatientSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<SearchBooking[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const loadedRef = useRef(false);

  // Load bookings once, the first time the field is focused.
  const load = () => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    fetch("/api-backend/api/schedule")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setItems(Array.isArray(d) ? d : []))
      .catch(() => {});
  };

  // Close the dropdown when clicking outside.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const term = q.trim().toLowerCase();
  const results = term
    ? items
        .filter((b) =>
          [b.name, b.phone, b.chamber, b.project]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(term)),
        )
        .slice(0, 6)
    : [];

  const go = (name?: string) => {
    navigate(`/schedule-leads${name ? `?q=${encodeURIComponent(name)}` : ""}`);
    setQ("");
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative hidden max-w-md flex-1 sm:block">
      <Search
        className="pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-muted-foreground"
        style={{ left: 12, width: 16, height: 16 }}
      />
      <Input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => { load(); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" && term) go(q.trim()); }}
        placeholder="Search patients, mobile, chamber…"
        className="h-10 rounded-md border-border text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:ring-2"
        style={{ backgroundColor: "#F8FAFC", paddingLeft: 36, paddingRight: 14 }}
      />

      {open && term && (
        <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          {results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              No patients match “{q.trim()}”.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((b) => (
                <li key={b._id}>
                  <button
                    onClick={() => go(b.name)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <Avatar name={b.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{b.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[b.chamber, b.visit_date, b.phone].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
              <li className="border-t border-border">
                <button
                  onClick={() => go(q.trim())}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold text-emerald-600 transition-colors hover:bg-muted/60"
                >
                  <Search className="h-3.5 w-3.5" /> See all results for “{q.trim()}”
                </button>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const [profile, setProfile] = useState({ name: "", email: "", avatarColor: "from-violet-400 to-fuchsia-500", avatarUrl: "" });
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userName = localStorage.getItem("userName") ?? "";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const tenant = tenantConfig();
  const mainNav = tenant.platform ? platformNav : isAdmin ? adminNav : employeeNav;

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
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "text-white shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
              style={({ isActive }) => isActive ? { backgroundColor: "#10B981" } : {}}
            >
              <Icon className="h-4 w-4" />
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

          {isAdmin && !tenant.platform && (
            <button
              onClick={() => {
                window.open(bookingUrl(), "_blank");
                setOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <CalendarDays className="h-4 w-4" />
              Schedule
            </button>
          )}
        </nav>

        {/* Channel sub-nav — the platform tenant has no channels of its own. */}
        <div hidden={tenant.platform}>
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

          {tenant.medical ? (
            <PatientSearch />
          ) : (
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
          )}

          <div className="ml-auto flex items-center gap-1">
            <NotificationBell />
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
