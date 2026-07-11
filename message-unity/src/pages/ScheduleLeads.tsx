import { useEffect, useState, Fragment } from "react";
import {
  GraduationCap, User, Inbox, ArrowLeft, ChevronDown, CalendarCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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

// One field in the expanded "full details" panel — shows the complete value, wrapping.
function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-sm text-foreground">{value && value.trim() ? value : "—"}</p>
    </div>
  );
}

export default function ScheduleLeads() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selected, setSelected] = useState<Application | null>(null);
  // easymakan gets a simplified site-visit view (name/mobile/project/date/time).
  const isEasymakan = (localStorage.getItem("tenantSlug") ?? "nawjan") === "easymakan";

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
          <button
            onClick={() => navigate(-1)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-muted sm:h-10 sm:w-10"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4 text-muted-foreground" />
          </button>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-white shadow-sm sm:h-10 sm:w-10" style={{ backgroundColor: "#062127" }}>
            {isEasymakan
              ? <CalendarCheck className="h-4 w-4 sm:h-5 sm:w-5" />
              : <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" />}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight sm:text-2xl md:text-3xl">
              {isEasymakan ? "Schedule Booking" : "Admission Applications"}
            </h1>
            <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
              {leads.length} {isEasymakan ? "booking" : "application"}{leads.length !== 1 ? "s" : ""} received
              {leads.length > 0 && " · tap to view details"}
            </p>
          </div>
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
          <div className="hidden md:block rounded-2xl border border-border bg-card shadow-sm">
            {isEasymakan ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  {["#", "Name", "Mobile", "Project", "Date", "Time", "Booked On"].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => (
                  <tr key={lead._id} className="border-b border-border/50 align-middle transition-colors last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-3 font-medium">{lead.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{lead.phone}</td>
                    <td className="px-4 py-3 font-medium text-emerald-600 dark:text-emerald-400">{lead.project || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{lead.visit_date || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{lead.visit_time || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(lead.createdAt)}</td>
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
              <button
                key={lead._id}
                onClick={() => setSelected(lead)}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors hover:bg-muted/40"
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
              {isEasymakan ? (
              <>
                <Field label="Mobile" value={selected.phone} />
                <Field label="Project" value={selected.project} />
                <Field label="Visit Date" value={selected.visit_date} />
                <Field label="Visit Time" value={selected.visit_time} />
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
      </div>
    </div>
  );
}
