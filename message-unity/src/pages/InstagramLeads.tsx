import { useEffect, useState } from "react";
import { Search, AtSign, ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useNavigate } from "react-router-dom";

const API = "/api-backend";

interface Lead {
  name: string;
  senderId: string;
}

interface InstaConversation {
  senderId: string;
  name?: string;
}

export default function InstagramLeads() {
  const navigate = useNavigate();
  const [leads, setLeads]     = useState<Lead[]>([]);
  const [query, setQuery]     = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  useEffect(() => {
    fetch(`${API}/insta/conversations`)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch leads");
        return r.json();
      })
      .then((rows: InstaConversation[]) => {
        // Endpoint already dedupes by sender_id via Mongo $group — keep only name + senderId
        const seen = new Set<string>();
        const list: Lead[] = [];
        for (const r of rows) {
          const senderId = String(r.senderId || "").trim();
          if (!senderId || seen.has(senderId)) continue;
          seen.add(senderId);
          list.push({ senderId, name: String(r.name || "").trim() });
        }
        setLeads(list);
      })
      .catch(() => setError("Could not load Instagram leads."))
      .finally(() => setLoading(false));
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? leads.filter((l) => l.name.toLowerCase().includes(q) || l.senderId.toLowerCase().includes(q))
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
          <svg viewBox="0 0 24 24" fill="currentColor" className="text-muted-foreground" style={{ width: 20, height: 20 }}>
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Instagram Leads</h1>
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
          placeholder="Search by name or ID…"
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
                  key={lead.senderId}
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
                      <AtSign className="shrink-0" style={{ width: 12, height: 12 }} />
                      <span className="truncate">{lead.senderId || "—"}</span>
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
