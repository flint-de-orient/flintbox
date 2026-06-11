import { useEffect, useState, Fragment } from "react";
import {
  GraduationCap, Phone, Mail, User, MapPin, RefreshCw, Inbox, ArrowLeft, Award, ChevronDown,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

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
  createdAt: string;
}

function formatDate(dateStr?: string) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const pill = "inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-medium";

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

  const fetchLeads = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api-backend/api/schedule");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setLeads(data);
    } catch {
      setError("Could not load applications. Make sure the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLeads(); }, []);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-muted"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4 text-muted-foreground" />
          </button>
          <div className="flex h-10 w-10 items-center justify-center rounded-md text-white shadow-sm" style={{ backgroundColor: "#062127" }}>
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Admission Applications</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {leads.length} application{leads.length !== 1 ? "s" : ""} received
              {leads.length > 0 && " · click a row for full details"}
            </p>
          </div>
        </div>
        <button
          onClick={fetchLeads}
          className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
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
          </div>

          {/* Cards — mobile */}
          <div className="space-y-3 md:hidden">
            {leads.map((lead, i) => (
              <div key={lead._id} className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">#{i + 1}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(lead.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                  </span>
                </div>

                <div className="flex items-center gap-2 font-medium">
                  <User className="h-4 w-4 text-muted-foreground" />
                  {lead.name}
                  {lead.gender && <span className="text-xs font-normal text-muted-foreground">· {lead.gender}</span>}
                </div>

                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4 shrink-0" />
                  {lead.phone}
                </div>
                {lead.email && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground break-all">
                    <Mail className="h-4 w-4 shrink-0" />
                    {lead.email}
                  </div>
                )}
                {lead.address && (
                  <div className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{lead.address}{lead.pincode ? ` — ${lead.pincode}` : ""}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {lead.dob && (
                    <span className={`${pill} bg-muted text-muted-foreground`}>DOB: {formatDate(lead.dob)}</span>
                  )}
                  {lead.course && (
                    <span className={pill} style={{ backgroundColor: "rgba(16,185,129,0.10)", color: "#059669" }}>
                      <GraduationCap className="h-3 w-3" />
                      {lead.course}
                    </span>
                  )}
                  {lead.qualification && (
                    <span className={`${pill} bg-emerald-500/10 text-emerald-600 dark:text-emerald-400`}>
                      <Award className="h-3 w-3" />
                      {lead.qualification}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      </div>
    </div>
  );
}
