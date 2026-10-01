import { useEffect, useRef, useState, Fragment } from "react";
import {
  GraduationCap, User, Inbox, ChevronDown, CalendarCheck, Plus, Loader2,
  CheckCircle2, Clock, Phone, Building2, CalendarDays,
} from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { isSiteVisitTenant, tenantConfig, bookingUrl } from "@/lib/tenant";

interface Application {
  _id: string;
  name: string;
  dob?: string;
  gender?: string;
  phone: string;
  email?: string;
  address?: string;
  pincode?: string;
  course?: string;
  qualification?: string;
  project?: string;
  visit_date?: string;
  visit_time?: string;
  status?: string;
  createdAt: string;
}

function formatDate(dateStr?: string) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatDateTime(dateStr?: string) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Compact "Booked On" for the fixed-width table — 2-digit year keeps the
// column narrow; the full value stays available as the cell tooltip.
function formatDateTimeShort(dateStr?: string) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// Bookings are stored as display strings ("2:34 PM"), but <input type="time">
// needs 24h "HH:mm" — convert both ways so an edit round-trips cleanly.
function toTimeInput(value?: string) {
  if (!value) return "";
  const m = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return "";
  let h = Number(m[1]);
  const period = m[3]?.toUpperCase();
  if (period === "PM" && h < 12) h += 12;
  if (period === "AM" && h === 12) h = 0;
  if (h > 23) return "";
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

function fromTimeInput(value: string) {
  if (!value) return "";
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return value;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
}

const STATUS_OPTIONS = ["Pending", "Completed"];

const EMPTY_FORM = { name: "", phone: "", project: "", visit_date: "", visit_time: "", status: "Pending" };

// One field in the expanded "full details" panel — shows the complete value, wrapping.
function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-sm text-foreground">{value && value.trim() ? value : "—"}</p>
    </div>
  );
}

// Visit status pill — display only. Changing a status goes through the edit
// dialog, so it is always a deliberate save rather than a stray click.
function StatusBadge({ status }: { status?: string }) {
  const done = status === "Completed";
  return (
    <span
      className={`inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[11px] font-semibold xl:gap-1 xl:px-2 ${
        done
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          : "border-border bg-muted text-muted-foreground"
      }`}
    >
      {done ? <CheckCircle2 className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
      {done ? "Completed" : "Pending"}
    </span>
  );
}

const inputClass =
  "h-9 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none transition-colors hover:border-muted-foreground/40 focus:border-ring focus:ring-2 focus:ring-ring/20";

type IconType = React.ComponentType<{ className?: string }>;

// Shared caption above every control in the edit dialog.
function FieldLabel({ icon: Icon, children }: { icon: IconType; children: React.ReactNode }) {
  return (
    <span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
      <Icon className="h-3 w-3" />
      {children}
    </span>
  );
}

// Labelled control in the edit dialog.
function EditField({ label, icon, children }: { label: string; icon: IconType; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <FieldLabel icon={icon}>{label}</FieldLabel>
      {children}
    </label>
  );
}

export default function ScheduleLeads() {
  const [leads, setLeads] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selected, setSelected] = useState<Application | null>(null);
  // Property tenants get a simplified site-visit view
  // (name/mobile/project/date/time); everyone else keeps the admissions table.
  const isSiteVisit = isSiteVisitTenant();
  // Same list the public booking form offers for this tenant.
  const PROJECTS = tenantConfig().projects;

  // ── Add / edit a booking (property tenants only) ──────────────────────────
  // One dialog serves both: `editing` holds the row being edited, or null when
  // adding a walk-in visit manually.
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Application | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  // The background poll must not clobber the table while the dialog is open.
  const formOpenRef = useRef(false);
  formOpenRef.current = formOpen;

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSaveError("");
    setFormOpen(true);
  };

  const openEdit = (lead: Application) => {
    setEditing(lead);
    setForm({
      name: lead.name ?? "",
      phone: lead.phone ?? "",
      project: lead.project ?? "",
      visit_date: lead.visit_date ?? "",
      visit_time: toTimeInput(lead.visit_time),
      status: lead.status === "Completed" ? "Completed" : "Pending",
    });
    setSaveError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setConfirmOpen(false);
    setSaveError("");
  };

  const submitForm = async () => {
    setSaving(true);
    setSaveError("");
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      project: form.project.trim(),
      visit_date: form.visit_date,
      visit_time: fromTimeInput(form.visit_time),
      status: form.status,
    };
    try {
      // The POST route resolves the tenant from the x-tenant-id header the API
      // client attaches, so a manual add lands in this admin's own tenant.
      const res = await fetch(
        editing ? `/api-backend/api/schedule/${editing._id}` : "/api-backend/api/schedule",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || (editing ? "Failed to update" : "Failed to add"));

      if (editing) {
        // Swap the saved row in place so the table reflects it immediately.
        setLeads((prev) => prev.map((l) => (l._id === body._id ? { ...l, ...body } : l)));
        setSelected((s) => (s && s._id === body._id ? { ...s, ...body } : s));
      } else if (body?.data?._id) {
        // Newest first, matching the server's sort.
        setLeads((prev) => [body.data, ...prev]);
      } else {
        formOpenRef.current = false; // dialog is closing — let the refetch through
        fetchLeads(true);
      }
      setConfirmOpen(false);
      setFormOpen(false);
      setEditing(null);
    } catch (err) {
      setConfirmOpen(false);
      setSaveError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  // silent = background auto-refresh (no skeleton flash / error toast).
  const fetchLeads = async (silent = false) => {
    if (silent && formOpenRef.current) return; // don't overwrite a row mid-edit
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

  useEffect(() => {
    fetchLeads();
    // Auto-refresh so new applications appear without a manual refresh.
    const id = setInterval(() => fetchLeads(true), 15000);
    const onFocus = () => fetchLeads(true);
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(id); window.removeEventListener("focus", onFocus); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white shadow-sm sm:h-10 sm:w-10" style={{ backgroundColor: "#062127" }}>
            {isSiteVisit
              ? <CalendarCheck className="h-4 w-4 sm:h-5 sm:w-5" />
              : <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" />}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight sm:text-2xl md:text-3xl">
              {isSiteVisit ? "Schedule Booking" : "Admission Applications"}
            </h1>
            <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
              {leads.length} {isSiteVisit ? "booking" : "application"}{leads.length !== 1 ? "s" : ""} received
              {leads.length > 0 && " · tap to view details"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* The public booking page — used to live in the sidebar as "Schedule". */}
          <button
            onClick={() => window.open(bookingUrl(), "_blank")}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted sm:h-10 sm:px-4"
            title="Open the public booking page"
          >
            <CalendarDays className="h-[17px] w-[17px]" />
            <span className="hidden sm:inline">Schedule</span>
          </button>

          {isSiteVisit && (
            <button
              onClick={openAdd}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 sm:h-10 sm:px-4"
              style={{ backgroundColor: "#062127" }}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Visit</span>
              <span className="sr-only sm:hidden">Add Visit</span>
            </button>
          )}
        </div>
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
          <Inbox className="h-12 w-12 text-muted-foreground/40" />
          <p className="mt-4 text-lg font-medium text-muted-foreground">No applications yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Submissions from the admission form will appear here.</p>
        </div>
      )}

      {/* Table — desktop (horizontal scroll if needed) */}
      {!loading && leads.length > 0 && (
        <>
          <div className="hidden md:block overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            {isSiteVisit ? (
            /* table-fixed + percentage columns: the whole row always fits the
               card, on a 13" laptop and on a wide monitor alike — nothing spills
               out and there is no horizontal scroll. */
            <table className="w-full table-fixed text-xs xl:text-sm">
              <colgroup>
                <col className="w-[5%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[11%]" />
                <col className="w-[9%]" />
                <col className="w-[17%]" />
                <col className="w-[16%]" />
                <col className="w-[6%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  {["#", "Name", "Mobile", "Project", "Date", "Time", "Booked On", "Status"].map((h) => (
                    <th key={h} className="truncate px-1 py-3 font-semibold lg:px-2">{h}</th>
                  ))}
                  <th className="px-1 py-3 text-right font-semibold lg:px-2">Edit</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => (
                  <tr key={lead._id} className="border-b border-border/50 align-middle transition-colors last:border-0 hover:bg-muted/30">
                    <td className="px-1 py-3 text-muted-foreground lg:px-2">{i + 1}</td>
                    {/* Anything long is truncated with the full value on hover,
                        so one booking is always one line. */}
                    <td className="truncate px-1 py-3 font-medium lg:px-2" title={lead.name}>{lead.name}</td>
                    <td className="truncate px-1 py-3 text-muted-foreground lg:px-2" title={lead.phone}>{lead.phone}</td>
                    <td className="truncate px-1 py-3 font-medium text-emerald-600 dark:text-emerald-400 lg:px-2" title={lead.project || ""}>{lead.project || "—"}</td>
                    <td className="truncate px-1 py-3 text-muted-foreground lg:px-2">{lead.visit_date || "—"}</td>
                    <td className="truncate px-1 py-3 text-muted-foreground lg:px-2">{lead.visit_time || "—"}</td>
                    <td className="truncate px-1 py-3 text-muted-foreground lg:px-2" title={formatDateTime(lead.createdAt)}>
                      {formatDateTimeShort(lead.createdAt)}
                    </td>
                    <td className="px-1 py-3 lg:px-2">
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="px-1 py-3 text-right lg:px-2">
                      <button
                        onClick={() => openEdit(lead)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:h-8 lg:w-8"
                        aria-label={`Edit booking for ${lead.name}`}
                        title="Edit"
                      >
                        <SquarePenIcon className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            ) : (
            <table className="w-full table-fixed text-xs">
              <colgroup>
                <col className="w-[4%]" />
                <col className="w-[13%]" />
                <col className="w-[8%]" />
                <col className="w-[10%]" />
                <col className="w-[11%]" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
                <col className="w-[8%]" />
                <col className="w-[7%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  {["#", "Name", "Gender", "DOB", "Mobile", "Email", "Course", "Qual.", "Pincode", "Applied"].map((h) => (
                    <th key={h} className="px-3 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => {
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
                        <td className="truncate px-3 py-3 font-medium" title={lead.name}>{lead.name}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground">{lead.gender || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatDate(lead.dob)}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.phone}>{lead.phone}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.email || ""}>{lead.email || "—"}</td>
                        <td className="truncate px-3 py-3 font-medium text-emerald-600 dark:text-emerald-400" title={lead.course || ""}>{lead.course || "—"}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground" title={lead.qualification || ""}>{lead.qualification || "—"}</td>
                        <td className="truncate px-3 py-3 text-muted-foreground">{lead.pincode || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-[11px] text-muted-foreground">{formatDate(lead.createdAt)}</td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-border/50 bg-muted/20">
                          <td colSpan={10} className="px-4 py-4">
                            <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
                              <Field label="Name" value={lead.name} />
                              {lead.project && <Field label="Project" value={lead.project} />}
                              {lead.visit_date && <Field label="Visit Date" value={lead.visit_date} />}
                              {lead.visit_time && <Field label="Visit Time" value={lead.visit_time} />}
                              <Field label="Gender" value={lead.gender} />
                              <Field label="DOB" value={formatDate(lead.dob)} />
                              <Field label="Mobile" value={lead.phone} />
                              <Field label="Email" value={lead.email} />
                              <Field label="Course" value={lead.course} />
                              <Field label="Qualification" value={lead.qualification} />
                              <Field label="Pincode" value={lead.pincode} />
                              <Field label="Address" value={lead.address} />
                              <Field
                                label="Applied On"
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
            )}
          </div>

          {/* Cards — mobile (compact; tap to open full details) */}
          <div className="space-y-2.5 md:hidden">
            {leads.map((lead) => (
              <div
                key={lead._id}
                className="flex w-full items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-sm"
              >
                <button
                  onClick={() => setSelected(lead)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <User className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{lead.name}</p>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{formatDate(lead.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {lead.project || lead.course || "—"}{lead.phone ? ` · ${lead.phone}` : ""}
                    </p>
                  </div>
                  {!isSiteVisit && <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-muted-foreground" />}
                </button>
                {isSiteVisit && <StatusBadge status={lead.status} />}
                {isSiteVisit && (
                  <button
                    onClick={() => openEdit(lead)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label={`Edit booking for ${lead.name}`}
                  >
                    <SquarePenIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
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
              {isSiteVisit ? (
              <>
                <Field label="Mobile" value={selected.phone} />
                <Field label="Project" value={selected.project} />
                <Field label="Visit Date" value={selected.visit_date} />
                <Field label="Visit Time" value={selected.visit_time} />
                <div className="col-span-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Status</p>
                  <div className="mt-1"><StatusBadge status={selected.status} /></div>
                </div>
                <div className="col-span-2"><Field label="Booked On" value={formatDateTime(selected.createdAt)} /></div>
              </>
              ) : (
              <>
              <Field label="Gender" value={selected.gender} />
              <Field label="DOB" value={formatDate(selected.dob)} />
              <Field label="Mobile" value={selected.phone} />
              <Field label="Pincode" value={selected.pincode} />
              <div className="col-span-2"><Field label="Email" value={selected.email} /></div>
              <Field label="Course" value={selected.course} />
              <Field label="Qualification" value={selected.qualification} />
              <div className="col-span-2"><Field label="Address" value={selected.address} /></div>
              <div className="col-span-2">
                <Field
                  label="Applied On"
                  value={new Date(selected.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                />
              </div>
              </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Add / edit booking */}
      {formOpen && (
        <Dialog open={formOpen} onOpenChange={(o) => { if (!o && !saving) closeForm(); }}>
          <DialogContent className="flex max-h-[88vh] w-[calc(100vw_-_1.5rem)] max-w-md flex-col gap-0 overflow-y-auto overflow-x-hidden p-0">
            {/* The header carries the booking identity, so "Booked on" no longer
                needs a stray line of its own down in the form. */}
            <DialogHeader className="space-y-0 border-b border-border px-3 py-3.5 text-left sm:px-4">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                  style={{ backgroundColor: "#062127" }}
                >
                  {editing ? <SquarePenIcon className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <DialogTitle className="truncate pr-6 text-base font-bold tracking-tight sm:text-lg">
                    {editing ? "Edit Booking" : "Add Site Visit"}
                  </DialogTitle>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {editing
                      ? `Booked on ${formatDateTime(editing.createdAt)}`
                      : "Log a walk-in or phone booking"}
                  </p>
                </div>
              </div>
            </DialogHeader>

            <form
              className="space-y-3.5 px-3 py-4 sm:px-4"
              onSubmit={(e) => { e.preventDefault(); setSaveError(""); setConfirmOpen(true); }}
            >
              <div className="grid grid-cols-2 gap-3">
                <EditField label="Name" icon={User}>
                  <input
                    value={form.name}
                    required
                    placeholder="Visitor name"
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className={inputClass}
                  />
                </EditField>

                <EditField label="Mobile" icon={Phone}>
                  <input
                    value={form.phone}
                    required
                    inputMode="tel"
                    placeholder="Contact number"
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    className={inputClass}
                  />
                </EditField>
              </div>

              <EditField label="Project" icon={Building2}>
                {PROJECTS.length ? (
                  <select
                    value={form.project}
                    onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
                    className={`${inputClass} cursor-pointer`}
                  >
                    <option value="">Select a project</option>
                    {/* Keep any legacy/unknown project value selectable instead of silently dropping it. */}
                    {(PROJECTS.includes(form.project) || !form.project ? PROJECTS : [form.project, ...PROJECTS]).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                ) : (
                  /* No project list configured for this tenant yet, so the name
                     is typed in rather than picked from an empty dropdown. */
                  <input
                    value={form.project}
                    placeholder="Project name"
                    onChange={(e) => setForm((f) => ({ ...f, project: e.target.value }))}
                    className={inputClass}
                  />
                )}
              </EditField>

              <div className="grid grid-cols-2 gap-3">
                <EditField label="Visit Date" icon={CalendarDays}>
                  <input
                    type="date"
                    value={form.visit_date}
                    onChange={(e) => setForm((f) => ({ ...f, visit_date: e.target.value }))}
                    className={`${inputClass} cursor-pointer`}
                  />
                </EditField>
                <EditField label="Visit Time" icon={Clock}>
                  <input
                    type="time"
                    value={form.visit_time}
                    onChange={(e) => setForm((f) => ({ ...f, visit_time: e.target.value }))}
                    className={`${inputClass} cursor-pointer`}
                  />
                </EditField>
              </div>

              {/* Status is the field an admin comes back to change, so it is a
                  two-way choice you can hit in one tap, not a dropdown. */}
              <div className="rounded-xl border border-border bg-muted/30 p-2.5">
                <FieldLabel icon={CheckCircle2}>Visit Status</FieldLabel>
                {/* Completed is coloured so a done visit reads at a glance;
                    Pending is the resting state and keeps the default colour. */}
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className={`${inputClass} cursor-pointer font-medium ${
                    form.status === "Completed" ? "text-emerald-600 dark:text-emerald-400" : ""
                  }`}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="text-foreground">{opt}</option>
                  ))}
                </select>
                <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                  {form.status === "Completed"
                    ? "This visit has already taken place."
                    : "This visit has not happened yet."}
                </p>
              </div>

              {saveError && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {saveError}
                </p>
              )}

              <div className="flex gap-2 border-t border-border pt-3.5">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60 sm:flex-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !form.name.trim() || !form.phone.trim()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: "#062127" }}
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editing ? "Save Changes" : "Add Visit"}
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Save confirmation */}
      <AlertDialog open={confirmOpen} onOpenChange={(o) => { if (!saving) setConfirmOpen(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {editing ? "Are you sure to update?" : "Are you sure to add this visit?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {editing
                ? "This will permanently update this booking's details."
                : `This will add a new site visit for ${form.name.trim() || "this visitor"}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>No</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(e) => { e.preventDefault(); submitForm(); }}
            >
              {saving ? "Saving…" : editing ? "Yes, update" : "Yes, add"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </div>
  );
}
