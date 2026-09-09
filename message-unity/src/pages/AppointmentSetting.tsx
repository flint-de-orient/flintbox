import { useEffect, useState } from "react";
import { Building2, CalendarDays, Clock, Plus, Trash2, Stethoscope, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const API = "/api-backend";
const BRAND = "#10B981";

interface SlotSetting {
  _id: string;
  chamber: string;
  date?: string;            // one-off block
  weekday?: number | null;  // 0=Sun .. 6=Sat for a weekly recurring block
  startTime: string;
  endTime: string;
  slotMinutes: number;
}

const INTERVALS = [10, 15, 20, 30, 45, 60];

// 0=Sun .. 6=Sat — start the chip row on Saturday (common clinic week here).
const WEEKDAYS = [
  { v: 6, short: "Sat", long: "Saturday" },
  { v: 0, short: "Sun", long: "Sunday" },
  { v: 1, short: "Mon", long: "Monday" },
  { v: 2, short: "Tue", long: "Tuesday" },
  { v: 3, short: "Wed", long: "Wednesday" },
  { v: 4, short: "Thu", long: "Thursday" },
  { v: 5, short: "Fri", long: "Friday" },
];
const weekdayLong = (v: number) => WEEKDAYS.find((d) => d.v === v)?.long ?? "";
// Label for a configured block: the weekday name (recurring) or the date (one-off).
const blockLabel = (s: SlotSetting) =>
  s.weekday != null ? `${weekdayLong(s.weekday)} · every week` : (s.date ? fmtDate(s.date) : "");

const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// How many bookable slots a setting produces.
const slotCount = (s: SlotSetting) => {
  const span = toMinutes(s.endTime) - toMinutes(s.startTime);
  const step = s.slotMinutes > 0 ? s.slotMinutes : 30;
  return span > 0 ? Math.floor(span / step) : 0;
};

const fmtTime = (t: string) => {
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
};

const fmtDate = (d: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
};

// Icon sits in the label row (outside the field) so typed text can never overlap it.
const labelCls = "mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground";
const inputCls =
  "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

export default function AppointmentSetting() {
  const [settings, setSettings] = useState<SlotSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // One chamber, set on which WEEKDAYS the doctor sits + several time ranges
  // (sessions) — e.g. Sat & Mon, 8–12 AM and 2–5 PM. Recurs every week.
  const emptyRange = () => ({ startTime: "10:00", endTime: "13:00" });
  const [form, setForm] = useState({
    chamber: "",
    slotMinutes: 30,
  });
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [ranges, setRanges] = useState<{ startTime: string; endTime: string }[]>([emptyRange()]);

  const set = (k: keyof typeof form) => (v: string | number) =>
    setForm((f) => ({ ...f, [k]: v }));

  const toggleWeekday = (v: number) =>
    setWeekdays((ws) => (ws.includes(v) ? ws.filter((w) => w !== v) : [...ws, v]));

  const setRange = (i: number, k: "startTime" | "endTime") => (v: string) =>
    setRanges((rs) => rs.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
  const addRange = () => setRanges((rs) => [...rs, emptyRange()]);
  const removeRange = (i: number) => setRanges((rs) => (rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs));

  // Total bookable slots across all ranges (overlaps de-duped by the backend).
  const totalSlots = ranges.reduce((sum, r) => {
    const span = toMinutes(r.endTime) - toMinutes(r.startTime);
    return sum + (span > 0 ? Math.floor(span / (form.slotMinutes || 30)) : 0);
  }, 0);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/schedule/settings`);
      const data = await res.json();
      setSettings(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSettings(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.chamber.trim() || weekdays.length === 0) {
      setError("Please fill chamber and pick at least one weekday.");
      return;
    }
    if (ranges.some((r) => toMinutes(r.endTime) <= toMinutes(r.startTime))) {
      setError("Each end time must be after its start time.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/schedule/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, weekdays, ranges }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to add setting");
      }
      toast.success("Weekly availability saved");
      setForm((f) => ({ ...f, chamber: "" }));
      setWeekdays([]);
      setRanges([emptyRange()]);
      fetchSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add setting");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`${API}/api/schedule/settings/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setSettings((prev) => prev.filter((s) => s._id !== id));
      toast.success("Slot removed");
    } catch {
      toast.error("Failed to remove slot");
    }
  };

  // Group settings by chamber, ordered so the same weekday's ranges sit together.
  const weekdayOrder = (s: SlotSetting) => {
    if (s.weekday == null) return 99;
    const i = WEEKDAYS.findIndex((d) => d.v === s.weekday);
    return i === -1 ? 99 : i;
  };
  const byChamber = settings.reduce<Record<string, SlotSetting[]>>((acc, s) => {
    (acc[s.chamber] ||= []).push(s);
    return acc;
  }, {});
  Object.values(byChamber).forEach((list) =>
    list.sort((a, b) => weekdayOrder(a) - weekdayOrder(b) || toMinutes(a.startTime) - toMinutes(b.startTime)),
  );

  const chamberCount = Object.keys(byChamber).length;
  const totalConfiguredSlots = settings.reduce((sum, s) => sum + slotCount(s), 0);

  return (
    <div className="h-full overflow-y-auto bg-[radial-gradient(at_20%_0%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(at_85%_5%,rgba(59,130,246,0.05),transparent_50%)]">
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
        {/* Hero header */}
        <header className="relative overflow-hidden rounded-2xl p-5 text-white shadow-lg md:p-7"
          style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 right-28 h-40 w-40 rounded-full bg-blue-400/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white shadow-sm ring-1 ring-white/15">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Appointment Setting</h1>
              <p className="mt-0.5 text-sm text-white/70">
                Set the chamber, weekly days &amp; time slots. Set once — it repeats every week.
              </p>
            </div>
          </div>

          {!loading && settings.length > 0 && (
            <div className="relative mt-5 grid grid-cols-3 gap-3">
              {[
                { label: "Chambers", value: chamberCount, icon: Building2 },
                { label: "Configured blocks", value: settings.length, icon: CalendarDays },
                { label: "Weekly slots", value: totalConfiguredSlots, icon: Clock },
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

        {/* Add availability card */}
        <form onSubmit={handleAdd} className="rounded-2xl border border-border bg-card p-5 shadow-sm md:p-6">
          <h2 className="mb-5 text-sm font-bold">Add availability</h2>

          {/* Chamber */}
          <div className="sm:max-w-md">
            <label className={labelCls}>
              <Building2 className="h-3.5 w-3.5" style={{ color: BRAND }} /> Chamber / Clinic
            </label>
            <input
              type="text"
              placeholder="e.g. Apollo Clinic, Salt Lake"
              value={form.chamber}
              onChange={(e) => set("chamber")(e.target.value)}
              className={inputCls}
            />
          </div>

          {/* Weekdays — set once, repeats every week */}
          <div className="mt-4">
            <label className={labelCls}>
              <CalendarDays className="h-3.5 w-3.5" style={{ color: BRAND }} /> Days the doctor sits (repeats weekly)
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => {
                const on = weekdays.includes(d.v);
                return (
                  <button
                    key={d.v}
                    type="button"
                    onClick={() => toggleWeekday(d.v)}
                    className="rounded-lg border px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-all hover:-translate-y-0.5"
                    style={
                      on
                        ? { background: "linear-gradient(135deg, #10B981, #34d399)", color: "#fff", borderColor: "transparent" }
                        : { background: "transparent", color: "inherit", borderColor: "hsl(var(--border))" }
                    }
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slot length (applies to every time range below) */}
          <div className="mt-4 sm:max-w-[220px]">
            <label className={labelCls}>
              <Clock className="h-3.5 w-3.5" style={{ color: BRAND }} /> Slot length
            </label>
            <select
              value={form.slotMinutes}
              onChange={(e) => set("slotMinutes")(Number(e.target.value))}
              className={inputCls}
            >
              {INTERVALS.map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </div>

          {/* Time ranges — add as many sessions as needed (e.g. 8–12 AM & 2–5 PM) */}
          <div className="mt-4">
            <label className={labelCls}>
              <Clock className="h-3.5 w-3.5" style={{ color: BRAND }} /> Time ranges
            </label>
            <div className="space-y-2">
              {ranges.map((r, i) => {
                const span = toMinutes(r.endTime) - toMinutes(r.startTime);
                const n = span > 0 ? Math.floor(span / (form.slotMinutes || 30)) : 0;
                return (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="time"
                      value={r.startTime}
                      onChange={(e) => setRange(i, "startTime")(e.target.value)}
                      className={inputCls}
                      style={{ colorScheme: "light" }}
                    />
                    <span className="shrink-0 text-xs text-muted-foreground">to</span>
                    <input
                      type="time"
                      value={r.endTime}
                      onChange={(e) => setRange(i, "endTime")(e.target.value)}
                      className={inputCls}
                      style={{ colorScheme: "light" }}
                    />
                    <span
                      className="hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline-block"
                      style={{ background: "rgba(16,185,129,0.1)", color: BRAND }}
                    >
                      {n} slots
                    </span>
                    <button
                      type="button"
                      onClick={() => removeRange(i)}
                      disabled={ranges.length === 1}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                      aria-label="Remove time range"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addRange}
              className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold transition-colors hover:opacity-80"
              style={{ color: BRAND }}
            >
              <Plus className="h-3.5 w-3.5" /> Add another time range
            </button>
          </div>

          {/* Live preview of total slots per day across all ranges */}
          {totalSlots > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Creates{" "}
              <span className="font-semibold" style={{ color: BRAND }}>{totalSlots} slots</span>{" "}
              of {form.slotMinutes} min each
              {ranges.length > 1 ? ` across ${ranges.length} time ranges` : ""}
              {weekdays.length > 0 ? `, every ${weekdays.length > 1 ? `${weekdays.length} selected days` : weekdayLong(weekdays[0])}` : ""}.
            </p>
          )}

          {error && (
            <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-red-500">
              <AlertCircle className="h-3.5 w-3.5" /> {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60 sm:w-auto"
            style={{ background: BRAND }}
          >
            <Plus className="h-4 w-4" /> {saving ? "Saving…" : "Save weekly availability"}
          </button>
        </form>

        {/* Existing settings */}
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> Configured availability
          </h2>
          {loading ? (
            <div className="space-y-3">
              {[...Array(2)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />)}
            </div>
          ) : settings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
              <span className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-blue-50 text-emerald-500 shadow-sm dark:from-emerald-900/20 dark:to-blue-900/20">
                <CalendarDays className="h-8 w-8" />
              </span>
              <p className="text-sm font-medium text-muted-foreground">No availability set yet. Add a chamber &amp; time above.</p>
            </div>
          ) : (
            Object.entries(byChamber).map(([chamber, list]) => (
              <div key={chamber} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <h3 className="flex items-center gap-2.5 border-b border-border bg-muted/30 px-4 py-3.5 text-sm font-bold md:px-5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                    style={{ background: "linear-gradient(135deg, #3B82F6, #60a5fa)" }}>
                    <Building2 className="h-4 w-4" />
                  </span>
                  {chamber}
                  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {list.length} block{list.length !== 1 ? "s" : ""}
                  </span>
                </h3>
                <div className="p-4 md:p-5">
                <div className="space-y-2">
                  {list.map((s) => (
                    <div
                      key={s._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-3"
                    >
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <CalendarDays className="h-4 w-4 text-muted-foreground" /> {blockLabel(s)}
                        </span>
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <Clock className="h-4 w-4" /> {fmtTime(s.startTime)} – {fmtTime(s.endTime)}
                        </span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={{ background: "rgba(16,185,129,0.1)", color: BRAND }}
                        >
                          {slotCount(s)} slots × {s.slotMinutes}m
                        </span>
                      </div>
                      <button
                        onClick={() => handleDelete(s._id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-500"
                        aria-label="Delete slot setting"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
