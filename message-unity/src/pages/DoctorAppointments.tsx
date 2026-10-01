import { useEffect, useState, Fragment } from "react";
import {
  Inbox, ArrowLeft, ChevronDown, CalendarCheck, Check, CalendarClock, X,
  Trash2, CheckCircle2, Clock3, CalendarRange, SquarePen,
} from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

interface Application {
  _id: string;
  name: string;
  gender?: string;
  phone: string;
  email?: string;
  address?: string;
  project?: string;   // doctor
  chamber?: string;   // clinic / chamber
  visit_date?: string;
  visit_time?: string;
  status?: string;    // "Pending" | "Completed"
  createdAt: string;
}

interface Slot { time: string; booked: boolean }

function formatDate(dateStr?: string) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

// First letters of a name → avatar initials (max 2).
function initials(name?: string) {
  if (!name) return "?";
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

// A deterministic gradient per name so each avatar feels distinct but stable.
const AVATARS = [
  ["#10B981", "#34d399"], ["#3B82F6", "#60a5fa"], ["#f59e0b", "#fbbf24"],
  ["#8b5cf6", "#a78bfa"], ["#ec4899", "#f472b6"], ["#0d6270", "#3d8a93"],
];
function avatarGradient(name?: string) {
  const s = name || "?";
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const [from, to] = AVATARS[h % AVATARS.length];
  return `linear-gradient(135deg, ${from}, ${to})`;
}

// One field in the expanded "full details" panel — shows the complete value, wrapping.
function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-sm text-foreground">{value && value.trim() ? value : "—"}</p>
    </div>
  );
}

export default function DoctorAppointments() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") ?? "").trim().toLowerCase();
  const [leads, setLeads] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  // Which appointments to show. Default "active" so completed visits don't bury new ones.
  const [filter, setFilter] = useState<"active" | "completed" | "all">("active");
  const [dateFilter, setDateFilter] = useState(""); // "" = all dates, else "YYYY-MM-DD"
  const [selected, setSelected] = useState<Application | null>(null);
  const [editForm, setEditForm] = useState<Application | null>(null); // booking being edited
  const [saving, setSaving] = useState(false);
  // Reschedule dialog state
  const [reschedule, setReschedule] = useState<Application | null>(null);
  const [rsDate, setRsDate] = useState("");
  const [rsSlots, setRsSlots] = useState<Slot[]>([]);
  const [rsSlot, setRsSlot] = useState("");
  const [rsLoading, setRsLoading] = useState(false);
  const tenantSlug = localStorage.getItem("tenantSlug") ?? "doctor";
  const todayStr = new Date().toISOString().slice(0, 10);

  // silent = background auto-refresh (no skeleton flash / error toast).
  const fetchLeads = async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const res = await fetch("/api-backend/api/schedule");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setLeads(data);
    } catch {
      if (!silent) setError("Could not load applications. Make sure the backend is running.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Cancel (delete) a booking.
  const cancelBooking = async (lead: Application) => {
    if (lead.status === "Completed") {
      toast.error("Completed appointments can't be cancelled");
      return;
    }
    if (!window.confirm(`Cancel the appointment for ${lead.name}?`)) return;
    try {
      const res = await fetch(`/api-backend/api/schedule/${lead._id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setLeads((prev) => prev.filter((l) => l._id !== lead._id));
      setSelected(null);
      toast.success("Appointment cancelled");
    } catch {
      toast.error("Failed to cancel appointment");
    }
  };

  // Save edits to a booking.
  const saveEdit = async () => {
    if (!editForm) return;
    if (!editForm.name?.trim() || !editForm.phone?.trim()) {
      toast.error("Name and mobile are required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api-backend/api/schedule/${editForm._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // Only the fields the booking editor owns — the endpoint ignores the
        // rest, but sending the whole row would also ship _id and createdAt.
        body: JSON.stringify({
          name: editForm.name,
          phone: editForm.phone,
          email: editForm.email ?? "",
          gender: editForm.gender ?? "",
          address: editForm.address ?? "",
          chamber: editForm.chamber ?? "",
          visit_date: editForm.visit_date ?? "",
          visit_time: editForm.visit_time ?? "",
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to update appointment");
      }
      const data: Application = await res.json();
      setLeads((prev) => prev.map((l) => (l._id === data._id ? data : l)));
      setEditForm(null);
      toast.success("Appointment updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update appointment");
    } finally {
      setSaving(false);
    }
  };

  // Mark consultation done / pending.
  const setStatus = async (lead: Application, status: "Pending" | "Completed") => {
    try {
      const res = await fetch(`/api-backend/api/schedule/${lead._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      setLeads((prev) => prev.map((l) => (l._id === lead._id ? { ...l, status } : l)));
      toast.success(status === "Completed" ? "Marked consultation done" : "Marked as pending");
    } catch {
      toast.error("Failed to update status");
    }
  };

  // Open the reschedule dialog and load slots for the booking's chamber/date.
  const openReschedule = (lead: Application) => {
    setReschedule(lead);
    setRsSlot(""); // pick a fresh slot for the new appointment
    loadRsSlots(lead, lead.visit_date || todayStr);
  };

  const loadRsSlots = async (lead: Application, date: string) => {
    setRsDate(date);
    setRsSlots([]);
    if (!date || !lead.chamber) return;
    setRsLoading(true);
    try {
      const res = await fetch(
        `/api-backend/api/schedule/availability?tenant_slug=${tenantSlug}` +
        `&chamber=${encodeURIComponent(lead.chamber)}&date=${encodeURIComponent(date)}`,
      );
      const data = res.ok ? await res.json() : { slots: [] };
      setRsSlots(Array.isArray(data.slots) ? data.slots.map((s: Slot) => ({ time: s.time, booked: !!s.booked })) : []);
    } catch {
      setRsSlots([]);
    } finally {
      setRsLoading(false);
    }
  };

  // Reschedule = create a NEW appointment for the same patient at the new slot.
  // The original booking is left untouched (so a completed visit stays on record).
  const saveReschedule = async () => {
    if (!reschedule || !rsDate || !rsSlot) {
      toast.error("Pick a date and time slot");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api-backend/api/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: reschedule.name,
          phone: reschedule.phone,
          email: reschedule.email,
          gender: reschedule.gender,
          address: reschedule.address,
          project: reschedule.project,
          chamber: reschedule.chamber,
          visit_date: rsDate,
          visit_time: rsSlot,
          tenant_slug: tenantSlug,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to create appointment");
      }
      setReschedule(null);
      toast.success("New appointment created");
      fetchLeads(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create appointment");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    fetchLeads();
    // Auto-refresh so new applications appear without a manual refresh.
    const id = setInterval(() => fetchLeads(true), 15000);
    const onFocus = () => fetchLeads(true);
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(id); window.removeEventListener("focus", onFocus); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doneCount = leads.filter((l) => l.status === "Completed").length;
  const pendingCount = leads.length - doneCount;
  const upcomingCount = leads.filter((l) => l.visit_date && l.visit_date >= todayStr).length;

  // Apply the header search query (name / phone / chamber / doctor) + status + date.
  const visibleLeads = leads.filter((l) => {
    if (searchQuery) {
      const hay = [l.name, l.phone, l.email, l.chamber, l.project]
        .filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }
    if (dateFilter && l.visit_date !== dateFilter) return false;
    // While searching, match across all statuses so the patient is always found.
    if (searchQuery) return true;
    if (filter === "completed") return l.status === "Completed";
    if (filter === "active") return l.status !== "Completed";
    return true;
  });

  const FILTERS: { key: typeof filter; label: string; count: number }[] = [
    { key: "active",    label: "Active",    count: pendingCount },
    { key: "completed", label: "Completed", count: doneCount },
    { key: "all",       label: "All",       count: leads.length },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[radial-gradient(at_20%_0%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(at_85%_5%,rgba(59,130,246,0.05),transparent_50%)]">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Hero header */}
      <header className="relative overflow-hidden rounded-2xl p-5 text-white shadow-lg md:p-7"
        style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 right-28 h-40 w-40 rounded-full bg-blue-400/15 blur-3xl" />
        <div className="relative flex min-w-0 items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white ring-1 ring-white/15 backdrop-blur transition-colors hover:bg-white/20 sm:h-10 sm:w-10"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-sm ring-1 ring-white/15 sm:h-11 sm:w-11">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight sm:text-2xl md:text-3xl">
              Appointment Bookings
            </h1>
            <p className="mt-0.5 truncate text-xs text-white/70 sm:text-sm">
              {leads.length} booking{leads.length !== 1 ? "s" : ""} received
              {leads.length > 0 && " · tap a row to view full details"}
            </p>
          </div>
        </div>

        {/* Stat chips */}
        {leads.length > 0 && (
          <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Total", value: leads.length, icon: CalendarCheck },
              { label: "Upcoming", value: upcomingCount, icon: CalendarRange },
              { label: "Completed", value: doneCount, icon: CheckCircle2 },
              { label: "Pending", value: pendingCount, icon: Clock3 },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-white/10 px-3.5 py-3 ring-1 ring-white/10 backdrop-blur">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
                  <s.icon className="h-3.5 w-3.5" /> {s.label}
                </div>
                <p className="mt-1 text-2xl font-bold tabular-nums notranslate" translate="no">{s.value}</p>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !error && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && leads.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-24 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-blue-50 text-emerald-500 shadow-sm dark:from-emerald-900/20 dark:to-blue-900/20">
            <Inbox className="h-8 w-8" />
          </span>
          <p className="mt-4 text-lg font-bold tracking-tight text-foreground">No bookings yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Bookings from the appointment form will appear here.</p>
        </div>
      )}

      {/* Active search chip (from the header search) */}
      {searchQuery && (
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm">
            Search: “{searchParams.get("q")}”
            <button
              onClick={() => setSearchParams({})}
              className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
          <span className="text-xs text-muted-foreground">{visibleLeads.length} match{visibleLeads.length !== 1 ? "es" : ""}</span>
        </div>
      )}

      {/* Filters — status tabs (keep completed out of the way) + date picker */}
      {!loading && leads.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => {
              const on = filter === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className="flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all hover:-translate-y-0.5"
                  style={
                    on
                      ? { background: "linear-gradient(135deg, #062127, #0d6270)", color: "#fff", borderColor: "transparent" }
                      : { background: "hsl(var(--card))", color: "hsl(var(--muted-foreground))", borderColor: "hsl(var(--border))" }
                  }
                >
                  {f.label}
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                    style={on ? { background: "rgba(255,255,255,0.2)" } : { background: "hsl(var(--muted))" }}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Date filter */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDateFilter(todayStr)}
              className="rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm transition-all hover:-translate-y-0.5"
              style={
                dateFilter === todayStr
                  ? { background: "linear-gradient(135deg, #10B981, #34d399)", color: "#fff", borderColor: "transparent" }
                  : { background: "hsl(var(--card))", color: "hsl(var(--muted-foreground))", borderColor: "hsl(var(--border))" }
              }
            >
              Today
            </button>
            <div className="relative flex items-center">
              <CalendarRange className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-full border border-border bg-card py-1.5 pl-8 pr-3 text-xs font-semibold text-foreground shadow-sm outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                style={{ colorScheme: "light" }}
              />
            </div>
            {dateFilter && (
              <button
                onClick={() => setDateFilter("")}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Clear date filter"
                title="Clear date filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* No rows for the current filter (but bookings do exist) */}
      {!loading && leads.length > 0 && visibleLeads.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground/60">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <p className="mt-3 text-sm font-medium text-muted-foreground">
            {dateFilter
              ? `No ${filter !== "all" ? filter + " " : ""}appointments on ${formatDate(dateFilter)}.`
              : filter === "active"
                ? "No active appointments — all caught up! 🎉"
                : "Nothing here for this filter."}
          </p>
          {dateFilter && (
            <button
              onClick={() => setDateFilter("")}
              className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted"
            >
              Clear date filter
            </button>
          )}
        </div>
      )}

      {/* Table — desktop (horizontal scroll if needed) */}
      {!loading && visibleLeads.length > 0 && (
        <>
          <div className="hidden md:block rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[4%]" />
                <col className="w-[13%]" />
                <col className="w-[6%]" />
                <col className="w-[9%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
                <col className="w-[9%]" />
                <col className="w-[8%]" />
                <col className="w-[8%]" />
                <col className="w-[17%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  {["#", "Name", "Gender", "Mobile", "Email", "Chamber", "Visit Date", "Visit Time", "Booked", "Actions"].map((h, idx) => (
                    <th key={h || idx} className="px-3 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleLeads.map((lead, i) => {
                  const isOpen = expanded === lead._id;
                  return (
                    <Fragment key={lead._id}>
                      <tr
                        onClick={() => setExpanded(isOpen ? null : lead._id)}
                        className="cursor-pointer border-b border-border/50 align-middle transition-colors last:border-0 hover:bg-muted/30"
                      >
                        <td className="px-3 py-3 text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                            {i + 1}
                          </span>
                        </td>
                        <td className="truncate px-3 py-3 font-medium" title={lead.name}>
                          <span className="flex items-center gap-2">
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm"
                              style={{ background: avatarGradient(lead.name) }}
                            >
                              {initials(lead.name)}
                            </span>
                            <span className="truncate">{lead.name}</span>
                            {lead.status === "Completed" && (
                              <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">Done</span>
                            )}
                          </span>
                        </td>
                        <td className="truncate px-3 py-3 text-muted-foreground">{lead.gender || "—"}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.phone}>{lead.phone}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.email || ""}>{lead.email || "—"}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.chamber || ""}>{lead.chamber || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{lead.visit_date || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-emerald-600 dark:text-emerald-400">{lead.visit_time || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-[11px] text-muted-foreground">{formatDate(lead.createdAt)}</td>
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            <button
                              title={lead.status === "Completed" ? "Consultation done (click to undo)" : "Mark consultation done"}
                              onClick={() => setStatus(lead, lead.status === "Completed" ? "Pending" : "Completed")}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg shadow-sm ring-1 transition-all hover:-translate-y-0.5 ${
                                lead.status === "Completed"
                                  ? "text-white ring-transparent"
                                  : "bg-emerald-50 text-emerald-600 ring-emerald-100 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:ring-emerald-900/40"
                              }`}
                              style={lead.status === "Completed" ? { background: "linear-gradient(135deg, #10B981, #34d399)" } : undefined}
                            >
                              {lead.status === "Completed"
                                ? <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
                                : <Check className="h-[18px] w-[18px]" strokeWidth={2.6} />}
                            </button>
                            <button
                              title="Edit"
                              onClick={() => setEditForm({ ...lead })}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 shadow-sm ring-1 ring-amber-100 transition-all hover:-translate-y-0.5 hover:bg-amber-100 dark:bg-amber-900/20 dark:ring-amber-900/40"
                            >
                              <SquarePen className="h-[16px] w-[16px]" />
                            </button>
                            <button
                              title="Reschedule"
                              onClick={() => openReschedule(lead)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shadow-sm ring-1 ring-blue-100 transition-all hover:-translate-y-0.5 hover:bg-blue-100 dark:bg-blue-900/20 dark:ring-blue-900/40"
                            >
                              <CalendarClock className="h-[16px] w-[16px]" />
                            </button>
                            <button
                              title={lead.status === "Completed" ? "Completed appointments can't be cancelled" : "Cancel appointment"}
                              onClick={() => cancelBooking(lead)}
                              disabled={lead.status === "Completed"}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 shadow-sm ring-1 ring-rose-100 transition-all hover:-translate-y-0.5 hover:bg-rose-100 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground/40 disabled:ring-transparent disabled:hover:translate-y-0 dark:bg-rose-900/20 dark:ring-rose-900/40"
                            >
                              <Trash2 className="h-[16px] w-[16px]" />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-border/50 bg-muted/20">
                          <td colSpan={10} className="px-4 py-4">
                            <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
                              <Field label="Name" value={lead.name} />
                              <Field label="Doctor" value={lead.project} />
                              <Field label="Chamber" value={lead.chamber} />
                              <Field label="Visit Date" value={lead.visit_date} />
                              <Field label="Visit Time" value={lead.visit_time} />
                              <Field label="Gender" value={lead.gender} />
                              <Field label="Mobile" value={lead.phone} />
                              <Field label="Email" value={lead.email} />
                              <Field label="Address" value={lead.address} />
                              <Field
                                label="Booked On"
                                value={new Date(lead.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Cards — mobile (compact; tap to open full details) */}
          <div className="space-y-2.5 md:hidden">
            {visibleLeads.map((lead) => (
              <button
                key={lead._id}
                onClick={() => setSelected(lead)}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm"
                  style={{ background: avatarGradient(lead.name) }}
                >
                  {initials(lead.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 truncate text-sm font-semibold">
                      <span className="truncate">{lead.name}</span>
                      {lead.status === "Completed" && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      )}
                    </p>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatDate(lead.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {lead.project || lead.chamber || "—"}{lead.phone ? ` · ${lead.phone}` : ""}
                  </p>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground" />
              </button>
            ))}
          </div>
        </>
      )}

      {/* Full-details popup (mobile) */}
      {selected && (
        <Dialog open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null); }}>
          <DialogContent className="flex max-h-[85vh] w-[calc(100vw_-_1.5rem)] max-w-md flex-col overflow-y-auto overflow-x-hidden p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle className="pr-8 text-lg font-bold tracking-tight">{selected.name}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Doctor" value={selected.project} />
              <Field label="Chamber" value={selected.chamber} />
              <Field label="Visit Date" value={selected.visit_date} />
              <Field label="Visit Time" value={selected.visit_time} />
              <Field label="Gender" value={selected.gender} />
              <Field label="Mobile" value={selected.phone} />
              <div className="col-span-2"><Field label="Email" value={selected.email} /></div>
              <div className="col-span-2"><Field label="Address" value={selected.address} /></div>
              <div className="col-span-2">
                <Field
                  label="Booked On"
                  value={new Date(selected.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                />
              </div>
            </div>
            <DialogFooter className="mt-2 gap-2">
              <button
                onClick={() => cancelBooking(selected)}
                disabled={selected.status === "Completed"}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground/50 disabled:hover:bg-transparent"
              >
                <Trash2 className="h-3.5 w-3.5" /> Cancel
              </button>
              <button
                onClick={() => { setEditForm({ ...selected }); setSelected(null); }}
                className="flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5"
                style={{ background: "#10B981" }}
              >
                <SquarePenIcon className="h-3.5 w-3.5" /> Edit
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Edit booking dialog */}
      {editForm && (
        <Dialog open={!!editForm} onOpenChange={(o) => { if (!o) setEditForm(null); }}>
          <DialogContent className="flex max-h-[90vh] w-[calc(100vw_-_1.5rem)] max-w-lg flex-col gap-0 overflow-hidden p-0 [&>button]:right-5 [&>button]:top-5 [&>button]:text-white/80 [&>button]:hover:text-white">
            {/* Gradient header */}
            <DialogHeader className="relative overflow-hidden p-5 text-left text-white sm:p-6"
              style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
            >
              <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-amber-400/20 blur-3xl" />
              <div className="relative flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                  <SquarePen className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <DialogTitle className="truncate text-lg font-bold tracking-tight text-white">Edit Appointment</DialogTitle>
                  <p className="mt-0.5 truncate text-xs text-white/70">{editForm.name || "Update the booking details"}</p>
                </div>
              </div>
            </DialogHeader>

            <div className="overflow-y-auto p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {([
                  ["Name", "name", "text"],
                  ["Mobile", "phone", "tel"],
                  ["Email", "email", "email"],
                  ["Chamber", "chamber", "text"],
                  ["Visit Date", "visit_date", "date"],
                  ["Visit Time", "visit_time", "text"],
                ] as [string, keyof Application, string][]).map(([label, key, type]) => (
                  <div key={key} className={key === "chamber" ? "sm:col-span-2" : ""}>
                    <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">{label}</label>
                    <input
                      type={type}
                      value={(editForm[key] as string) || ""}
                      onChange={(e) => setEditForm((f) => (f ? { ...f, [key]: e.target.value } : f))}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      style={type === "date" ? { colorScheme: "light" } : undefined}
                    />
                  </div>
                ))}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Gender</label>
                  <select
                    value={editForm.gender || ""}
                    onChange={(e) => setEditForm((f) => (f ? { ...f, gender: e.target.value } : f))}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <option value="">—</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 border-t border-border bg-muted/30 px-5 py-4 sm:px-6">
              <button
                onClick={() => setEditForm(null)}
                className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                disabled={saving}
                className="flex items-center justify-center gap-1.5 rounded-lg px-5 py-2 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
                style={{ background: "linear-gradient(135deg, #10B981, #34d399)" }}
              >
                <Check className="h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Reschedule dialog */}
      {reschedule && (
        <Dialog open={!!reschedule} onOpenChange={(o) => { if (!o) setReschedule(null); }}>
          <DialogContent className="flex max-h-[90vh] w-[calc(100vw_-_1.5rem)] max-w-md flex-col gap-0 overflow-hidden p-0 [&>button]:right-5 [&>button]:top-5 [&>button]:text-white/80 [&>button]:hover:text-white">
            {/* Gradient header */}
            <DialogHeader className="relative overflow-hidden p-5 text-left text-white sm:p-6"
              style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
            >
              <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-blue-400/25 blur-3xl" />
              <div className="relative flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                  <CalendarClock className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <DialogTitle className="truncate text-lg font-bold tracking-tight text-white">Reschedule Appointment</DialogTitle>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-white/70">
                    <span className="truncate">{reschedule.name}</span>
                    {reschedule.chamber && <span className="shrink-0">· {reschedule.chamber}</span>}
                  </p>
                </div>
              </div>
            </DialogHeader>

            <div className="overflow-y-auto p-5 sm:p-6">
              <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-xs text-muted-foreground dark:border-blue-900/40 dark:bg-blue-900/20">
                <CalendarRange className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>
                  A <span className="font-semibold text-foreground">new appointment</span> will be created at the slot you pick. The original booking stays unchanged.
                </span>
              </div>

              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">New date</label>
                <input
                  type="date"
                  min={todayStr}
                  value={rsDate}
                  onChange={(e) => { setRsSlot(""); loadRsSlots(reschedule, e.target.value); }}
                  className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  style={{ colorScheme: "light" }}
                />
              </div>

              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">New time slot</label>
                {rsLoading ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {[...Array(8)].map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />)}
                  </div>
                ) : rsSlots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-8 text-center">
                    <Clock3 className="h-6 w-6 text-muted-foreground/50" />
                    <p className="mt-2 text-sm text-muted-foreground">No slots for this date (doctor on break).</p>
                    <p className="text-xs text-muted-foreground">Pick another date.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {rsSlots.map((s) => {
                      // A new appointment can't reuse an already-booked slot.
                      const selectable = !s.booked;
                      const active = rsSlot === s.time;
                      return (
                        <button
                          key={s.time}
                          type="button"
                          disabled={!selectable}
                          onClick={() => setRsSlot(s.time)}
                          className={`rounded-lg border py-2 text-xs font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:shadow-none ${
                            active
                              ? "border-transparent text-white"
                              : selectable
                                ? "border-border bg-card text-foreground hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                                : "border-transparent bg-muted text-muted-foreground/50 line-through"
                          }`}
                          style={active ? { background: "linear-gradient(135deg, #10B981, #34d399)" } : undefined}
                        >
                          {s.time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2 border-t border-border bg-muted/30 px-5 py-4 sm:px-6">
              <button
                onClick={() => setReschedule(null)}
                className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted"
              >
                Close
              </button>
              <button
                onClick={saveReschedule}
                disabled={saving || !rsSlot}
                className="flex items-center justify-center gap-1.5 rounded-lg px-5 py-2 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
                style={{ background: "linear-gradient(135deg, #10B981, #34d399)" }}
              >
                <CalendarCheck className="h-4 w-4" /> {saving ? "Creating…" : "Create Appointment"}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      </div>
    </div>
  );
}
