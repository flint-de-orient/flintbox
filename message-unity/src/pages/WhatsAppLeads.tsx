import { useEffect, useState } from "react";
import { Search, Phone, ArrowLeft, Check } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const API = "/api-backend";

// Lead temperature from the number of messages the person sent (sender = "user").
//   >= 5 → Hot · 3–4 → Warm · 1–2 → Cold · 0 → none
function leadTag(userCount: number): string | null {
  if (userCount >= 5) return "Hot lead";
  if (userCount > 2)  return "Warm lead";
  if (userCount >= 1) return "Cold lead";
  return null;
}
const leadBadgeClass = (t: string) =>
  t === "Hot lead"   ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
  : t === "Warm lead" ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
  : t === "Cold lead" ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400"
  : "";

interface Lead {
  name: string;
  number: string;
  userCount: number;
}

interface WpConversation {
  number: string;
  name?: string;
  userCount?: number;
}

export default function WhatsAppLeads() {
  const navigate = useNavigate();
  const [leads, setLeads]     = useState<Lead[]>([]);
  const [query, setQuery]     = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");
  const [contacted, setContacted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch(`${API}/wp/conversations`)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch leads");
        return r.json();
      })
      .then((rows: WpConversation[]) => {
        // Endpoint already dedupes by number via Mongo $group — keep only name + number
        const seen = new Set<string>();
        const list: Lead[] = [];
        for (const r of rows) {
          const number = String(r.number || "").trim();
          if (!number || seen.has(number)) continue;
          seen.add(number);
          list.push({ number, name: String(r.name || "").trim(), userCount: Number(r.userCount) || 0 });
        }
        setLeads(list);
      })
      .catch(() => setError("Could not load WhatsApp leads."))
      .finally(() => setLoading(false));
  }, []);

  // Load contacted/not-contacted statuses (shared across the team) for this tenant.
  useEffect(() => {
    fetch(`${API}/contact-status?channel=whatsapp`)
      .then((r) => r.json())
      .then((rows: { contactId: string; contacted: boolean }[]) => {
        if (!Array.isArray(rows)) return;
        const map: Record<string, boolean> = {};
        rows.forEach((s) => { map[s.contactId] = !!s.contacted; });
        setContacted(map);
      })
      .catch(() => {});
  }, []);

  const userName = localStorage.getItem("userName") ?? "";

  const toggleContacted = async (number: string) => {
    const next = !contacted[number];
    setContacted((prev) => ({ ...prev, [number]: next })); // optimistic
    try {
      const res = await fetch(`${API}/contact-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "whatsapp", contactId: number, contacted: next, contactedBy: userName }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setContacted((prev) => ({ ...prev, [number]: !next })); // revert on failure
      toast.error("Couldn't update status");
    }
  };

  const q = query.trim().toLowerCase();
  const filtered = q
    ? leads.filter((l) => l.name.toLowerCase().includes(q) || l.number.toLowerCase().includes(q))
    : leads;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      {/* Header */}
      <header className="flex items-center gap-3">
        <button
          onClick={() => navigate("/leads")}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-muted"
          aria-label="Back to Leads Box"
        >
          <ArrowLeft style={{ width: 16, height: 16 }} className="text-muted-foreground" />
        </button>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted">
          <svg viewBox="0 0 24 24" fill="currentColor" className="text-muted-foreground" style={{ width: 20, height: 20 }}>
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">WhatsApp Leads</h1>
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading…" : `${filtered.length} lead${filtered.length !== 1 ? "s" : ""} found`}
          </p>
        </div>
      </header>

      {/* Search */}
      <div
        className="flex items-center gap-2 rounded-full border border-border h-10 focus-within:ring-2 focus-within:ring-ring"
        style={{ backgroundColor: "#F8FAFC", paddingLeft: 14, paddingRight: 14 }}
      >
        <Search className="shrink-0 text-muted-foreground" style={{ width: 16, height: 16 }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or number…"
          className="flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-500"
        />
      </div>

      {/* States */}
      {loading && (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
          Loading leads…
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">{error}</div>
      )}

      {/* Leads grid */}
      {!loading && !error && (
        <>
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No leads found.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((lead) => {
                const tag = leadTag(lead.userCount);
                const isContacted = !!contacted[lead.number];
                return (
                  <div
                    key={lead.number}
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                  >
                    {/* Top: avatar + name + number */}
                    <div className="flex items-center gap-4">
                      <Avatar size={48} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {lead.name || "—"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="shrink-0" style={{ width: 12, height: 12 }} />
                          <span className="truncate">{lead.number || "—"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom: contacted toggle (left) + lead temperature (right) */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => toggleContacted(lead.number)}
                        title={isContacted ? "Contacted — click to mark not contacted" : "Mark as contacted"}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9px] font-medium transition-colors ${
                          isContacted
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400"
                            : "border-border bg-muted/50 text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {isContacted && <Check className="h-2.5 w-2.5" />}
                        {isContacted ? "Contacted" : "Not contacted"}
                      </button>
                      {tag && (
                        <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium ${leadBadgeClass(tag)}`}>
                          {tag}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      </div>
    </div>
  );
}
