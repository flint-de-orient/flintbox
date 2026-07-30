import { useEffect, useState } from "react";
import { Search, Mail, ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useNavigate } from "react-router-dom";

const API = "/api-backend";

interface Lead {
  name: string;
  email: string;
}

interface EmailConversation {
  email: string;
  name?: string;
}

export default function EmailLeads() {
  const navigate = useNavigate();
  const [leads, setLeads]     = useState<Lead[]>([]);
  const [query, setQuery]     = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  useEffect(() => {
    fetch(`${API}/conversations`)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch leads");
        return r.json();
      })
      .then((rows: EmailConversation[]) => {
        // Endpoint already dedupes by lowercased email via Mongo $group — keep only name + email
        const seen = new Set<string>();
        const list: Lead[] = [];
        for (const r of rows) {
          const email = String(r.email || "").trim().toLowerCase();
          if (!email || seen.has(email)) continue;
          seen.add(email);
          list.push({ email, name: String(r.name || "").trim() });
        }
        setLeads(list);
      })
      .catch(() => setError("Could not load email leads."))
      .finally(() => setLoading(false));
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? leads.filter((l) => l.name.toLowerCase().includes(q) || l.email.toLowerCase().includes(q))
    : leads;

  return (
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
          <Mail className="text-muted-foreground" style={{ width: 20, height: 20 }} />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Email Leads</h1>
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
          placeholder="Search by name or email…"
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
              {filtered.map((lead) => (
                <div
                  key={lead.email}
                  className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* Avatar */}
                  <Avatar size={48} />

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {lead.name || "—"}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <Mail className="shrink-0" style={{ width: 12, height: 12 }} />
                      <span className="truncate">{lead.email || "—"}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
