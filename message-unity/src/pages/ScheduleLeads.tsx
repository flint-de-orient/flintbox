import { useEffect, useState } from "react";
import {
  GraduationCap, Phone, Mail, User, MapPin, RefreshCw, Inbox, ArrowLeft, Award,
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

export default function ScheduleLeads() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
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
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {["#", "Name", "Gender", "DOB", "Mobile", "Email", "Course", "Qualification", "Pincode", "Applied On"].map((h) => (
                    <th key={h} className="px-4 py-3.5 text-left font-semibold text-muted-foreground whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, i) => (
                  <tr
                    key={lead._id}
                    className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/30 align-top"
                  >
                    <td className="px-4 py-4 text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-4 font-medium whitespace-nowrap">{lead.name}</td>
                    <td className="px-4 py-4 text-muted-foreground">{lead.gender || "—"}</td>
                    <td className="px-4 py-4 text-muted-foreground whitespace-nowrap">{formatDate(lead.dob)}</td>
                    <td className="px-4 py-4 text-muted-foreground whitespace-nowrap">{lead.phone}</td>
                    <td className="px-4 py-4 text-muted-foreground">{lead.email || "—"}</td>
                    <td className="px-4 py-4">
                      <span className={pill} style={{ backgroundColor: "rgba(16,185,129,0.10)", color: "#059669" }}>
                        <GraduationCap className="h-3 w-3" />
                        {lead.course || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`${pill} bg-emerald-500/10 text-emerald-600 dark:text-emerald-400`}>
                        <Award className="h-3 w-3" />
                        {lead.qualification || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">{lead.pincode || "—"}</td>
                    <td className="px-4 py-4 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(lead.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </td>
                  </tr>
                ))}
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
  );
}
