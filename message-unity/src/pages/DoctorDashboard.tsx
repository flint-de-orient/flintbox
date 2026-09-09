import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, CalendarCheck, CalendarDays, Building2, Sun,
  TrendingUp, Clock, Users, Activity, Sparkles, ChevronDown,
} from "lucide-react";

const API = "/api-backend";

interface Booking {
  _id: string;
  name: string;
  chamber?: string;
  visit_date?: string;
  visit_time?: string;
  createdAt: string;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

// Count items grouped by a key (skipping empty keys).
function tally(items: Booking[], keyFn: (b: Booking) => string | undefined) {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = keyFn(it);
    if (!k) continue;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m.entries()];
}

// "2026-06-25" → "Thu, 25 Jun 2026"
function formatDay(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  if (!y || !m || !day) return d;
  return new Date(y, m - 1, day).toLocaleDateString("en-IN", {
    weekday: "short", day: "2-digit", month: "short", year: "numeric",
  });
}

// Greeting based on the hour of day.
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

// A polished horizontal bar list (rank · label · gradient bar · count).
// Collapses to `collapseAt` rows with a "View all" toggle when there are more.
function BarList({ rows, from, to, collapseAt = 5, unit = "items" }: { rows: { label: string; value: number }[]; from: string; to: string; collapseAt?: number; unit?: string }) {
  const [expanded, setExpanded] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const hasMore = rows.length > collapseAt;
  const shown = expanded || !hasMore ? rows : rows.slice(0, collapseAt);

  return (
    <>
      <ul className="divide-y divide-border/70">
        {shown.map((r, i) => (
          <li key={r.label} className="group px-5 py-3.5 transition-colors hover:bg-muted/40">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold tabular-nums text-white"
                  style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
                >
                  {i + 1}
                </span>
                <span className="truncate text-sm font-medium text-foreground" title={r.label}>{r.label}</span>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-foreground notranslate" translate="no">{r.value}</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${(r.value / max) * 100}%`, background: `linear-gradient(90deg, ${from}, ${to})` }}
              />
            </div>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 border-t border-border py-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
        >
          {expanded ? "Show less" : `View all ${rows.length} ${unit}`}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
    </>
  );
}

export default function DoctorDashboard() {
  const [leads, setLeads] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/api/schedule`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setLeads(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

  const total = leads.length;
  const todayCount = leads.filter((l) => l.visit_date === todayStr).length;
  const upcoming = leads.filter((l) => l.visit_date && l.visit_date >= todayStr).length;
  const chambers = new Set(leads.map((l) => l.chamber).filter(Boolean)).size;

  // Day-wise — sorted by date ascending (soonest first).
  const byDay = tally(leads, (l) => l.visit_date)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, value]) => ({ label: formatDay(label), value }));

  // Chamber-wise — sorted by count descending (busiest first).
  const byChamber = tally(leads, (l) => l.chamber)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value }));

  const stats = [
    {
      label: "Total Appointments", value: total, icon: CalendarCheck,
      from: "#062127", to: "#0d6270", hint: "All-time bookings",
    },
    {
      label: "Today", value: todayCount, icon: Sun,
      from: "#10B981", to: "#34d399", hint: "Scheduled for today",
    },
    {
      label: "Upcoming", value: upcoming, icon: CalendarDays,
      from: "#3B82F6", to: "#60a5fa", hint: "Today & beyond",
    },
    {
      label: "Active Chambers", value: chambers, icon: Building2,
      from: "#f59e0b", to: "#fbbf24", hint: "With bookings",
    },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[radial-gradient(at_20%_0%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(at_85%_5%,rgba(59,130,246,0.05),transparent_50%)]">
      <div className="mx-auto max-w-6xl space-y-7 px-5 py-7 md:px-8 md:py-9">

        {/* Hero header */}
        <header className="relative overflow-hidden rounded-2xl p-6 text-white shadow-lg md:p-8"
          style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
        >
          {/* decorative glow blobs */}
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 right-24 h-44 w-44 rounded-full bg-blue-400/15 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100 ring-1 ring-white/15 backdrop-blur">
                <Sparkles className="h-3 w-3" />
                {now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight md:text-3xl">{greeting()} 👋</h1>
              <p className="mt-1.5 max-w-md text-sm text-white/70">
                Here's an overview of your appointments by day and chamber.
              </p>
            </div>
            <Link
              to="/schedule-leads"
              className="group inline-flex shrink-0 items-center gap-2 self-start rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#062127] shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg"
            >
              View bookings
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </header>

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
            >
              {/* subtle hover tint */}
              <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{ background: `linear-gradient(135deg, ${s.from}0d, transparent 70%)` }}
              />
              <div className="relative flex items-center justify-between">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
                  style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})` }}
                >
                  <s.icon className="h-5 w-5" />
                </span>
              </div>
              <p className="relative mt-4 text-3xl font-bold tracking-tight text-foreground tabular-nums notranslate" translate="no">
                {loading ? <span className="text-muted-foreground/40">—</span> : s.value.toLocaleString()}
              </p>
              <p className="relative mt-1 text-sm font-semibold text-foreground">{s.label}</p>
              <p className="relative mt-0.5 text-xs text-muted-foreground">{s.hint}</p>
            </div>
          ))}
        </section>

        {/* Breakdowns — day-wise + chamber-wise */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">

          {/* Day-wise */}
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                  style={{ background: "linear-gradient(135deg, #10B981, #34d399)" }}>
                  <CalendarDays className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-foreground">Appointments by Day</h2>
              </div>
              {!loading && byDay.length > 0 && (
                <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5" /> {byDay.length} day{byDay.length !== 1 ? "s" : ""}
                </span>
              )}
            </div>
            {loading ? (
              <SkeletonRows />
            ) : byDay.length === 0 ? (
              <EmptyState icon={Clock} text="No appointments scheduled yet." />
            ) : (
              <BarList rows={byDay} from="#059669" to="#34d399" unit="days" />
            )}
          </section>

          {/* Chamber-wise */}
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                  style={{ background: "linear-gradient(135deg, #3B82F6, #60a5fa)" }}>
                  <Building2 className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-foreground">Appointments by Chamber</h2>
              </div>
              {!loading && byChamber.length > 0 && (
                <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {byChamber.length} chamber{byChamber.length !== 1 ? "s" : ""}
                </span>
              )}
            </div>
            {loading ? (
              <SkeletonRows />
            ) : byChamber.length === 0 ? (
              <EmptyState icon={Activity} text="No appointments scheduled yet." />
            ) : (
              <BarList rows={byChamber} from="#2563eb" to="#60a5fa" unit="chambers" />
            )}
          </section>

        </div>
      </div>
    </div>
  );
}

// Loading skeleton rows for the breakdown cards.
function SkeletonRows() {
  return (
    <div className="space-y-4 p-5">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-32 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-6 animate-pulse rounded bg-muted" />
          </div>
          <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

// Empty state for a breakdown card.
function EmptyState({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground/50">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
