import { useEffect, useState } from "react";
import { Search, Phone, ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { useNavigate } from "react-router-dom";

const SHEET_CSV =
  "https://docs.google.com/spreadsheets/d/1S7rMH47G-xJn7xAuzmI9rIxpA1C3WWEWotEIfaoUwM0/export?format=csv";

interface Lead {
  name: string;
  phone: string;
}

function parseCSV(csv: string): Lead[] {
  // Tokenize properly — handles quoted fields with embedded newlines
  const tokens: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuote = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    const next = csv[i + 1];

    if (ch === '"') {
      if (inQuote && next === '"') { cell += '"'; i++; } // escaped quote
      else { inQuote = !inQuote; }
    } else if (ch === "," && !inQuote) {
      row.push(cell.trim());
      cell = "";
    } else if ((ch === "\n" || (ch === "\r" && next === "\n")) && !inQuote) {
      if (ch === "\r") i++;
      row.push(cell.trim());
      tokens.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) { row.push(cell.trim()); tokens.push(row); }

  if (tokens.length < 2) return [];

  const headers = tokens[0].map((h) => h.toLowerCase().trim());
  const nameIdx  = headers.indexOf("name");
  const phoneIdx = headers.indexOf("phone");

  if (nameIdx === -1 || phoneIdx === -1) return [];

  return tokens
    .slice(1)
    .map((cols) => ({
      name:  (cols[nameIdx]  ?? "").split("\n")[0].trim(),
      phone: (cols[phoneIdx] ?? "").trim(),
    }))
    .filter((l) => l.name || l.phone);
}

export default function FacebookLeads() {
  const navigate = useNavigate();
  const [leads, setLeads]     = useState<Lead[]>([]);
  const [query, setQuery]     = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  useEffect(() => {
    fetch(SHEET_CSV)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch sheet");
        return r.text();
      })
      .then((csv) => setLeads(parseCSV(csv)))
      .catch(() => setError("Could not load leads. Make sure the sheet is publicly accessible."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = leads.filter(
    (l) =>
      l.name.toLowerCase().includes(query.toLowerCase()) ||
      l.phone.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      {/* Header */}
      <header className="flex items-center gap-3">
        <button
          onClick={() => navigate("/leads")}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-muted"
          aria-label="Back to Leads Box"
        >
          <ArrowLeft className="h-4 w-4 text-muted-foreground" />
        </button>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-muted">
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-muted-foreground">
            <path d="M12 2.04C6.5 2.04 2 6.53 2 12.06C2 17.06 5.66 21.21 10.44 21.96V14.96H7.9V12.06H10.44V9.85C10.44 7.34 11.93 5.96 14.22 5.96C15.31 5.96 16.45 6.15 16.45 6.15V8.62H15.19C13.95 8.62 13.56 9.39 13.56 10.18V12.06H16.34L15.89 14.96H13.56V21.96C18.34 21.21 22 17.06 22 12.06C22 6.53 17.5 2.04 12 2.04Z" />
          </svg>
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Facebook Leads</h1>
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading…" : `${filtered.length} lead${filtered.length !== 1 ? "s" : ""} found`}
          </p>
        </div>
      </header>

      {/* Search */}
      <div className="flex items-center gap-2 rounded-full border border-border px-3 h-10 focus-within:ring-2 focus-within:ring-ring" style={{ backgroundColor: "#F8FAFC" }}>
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or phone…"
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
              {filtered.map((lead, i) => (
                <div
                  key={i}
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
                      <Phone className="h-3 w-3 shrink-0" />
                      <span className="truncate">{lead.phone || "—"}</span>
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
