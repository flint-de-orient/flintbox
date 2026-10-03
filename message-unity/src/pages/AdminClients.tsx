import { useEffect, useMemo, useState } from "react";
import {
  Building2, Users, MessageSquare, CalendarCheck, Search, AlertCircle, Home,
  ChevronDown, Contact as ContactIcon, Clock, Plus, Copy, Sparkles, } from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel } from "@/data/mockLeads";
import { bookingUrl, TenantCategory } from "@/lib/tenant";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const API = "/api-backend";
const CHANNELS: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

// The three products a client can be sold. `ui` names the existing account whose
// screens they get, which is how these were specified.
const CATEGORIES: { value: Exclude<TenantCategory, "platform">; label: string; ui: string }[] = [
  { value: "doctor",     label: "Doctor / Clinic", ui: "same UI as admin@doctor.com" },
  { value: "realestate", label: "Real Estate",     ui: "same UI as admin@easymakan.com" },
  { value: "college",    label: "College",         ui: "same UI as Nawjan" },
];

const categoryLabel = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? v;

// "City Clinic & Co." → "city-clinic-co"
const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// A client-side ObjectId, so the id is visible and editable BEFORE saving.
// The server re-validates it and rejects a duplicate.
const newObjectId = () => {
  const ts = Math.floor(Date.now() / 1000).toString(16).padStart(8, "0");
  const rand = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return ts + rand;
};

const fieldCls =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";
const labelCls = "mb-1 block text-xs font-semibold text-muted-foreground";

interface ChannelStat { messages: number; contacts: number }

interface Client {
  _id: string;
  name: string;
  slug: string;
  createdAt: string | null;
  category: TenantCategory;
  description: string;
  /** This client's own outbound WhatsApp webhook; "" means sending is off. */
  waWebhookUrl: string;
  /** The server's .env supplies this one, and that wins over the record. */
  waWebhookFromEnv: boolean;
  /** What this client's AI work has cost — lead scoring today. */
  ai: {
    calls_today: number; tokens_today: number;
    calls_30d: number; tokens_30d: number;
    input_30d: number; output_30d: number;
    failures_30d: number;
    models: { model: string; calls: number; tokens: number }[];
  };
  adminEmail: string;
  users: number;
  messages: number;
  contacts: number;
  bookings: number;
  projects: number; // real-estate clients: rows in `projects`
  units: number;    // units across those projects
  lastActivity: string | null;
  perChannel: Record<Channel, ChannelStat>;
  channelsConfigured: Record<"whatsapp" | "facebook" | "instagram", boolean>;
}

interface Totals {
  clients: number; users: number; messages: number; contacts: number; bookings: number;
  ai_calls_30d: number; ai_tokens_30d: number;
  ai_calls_today: number; ai_tokens_today: number;
}

/** 1.4M rather than 1,412,338 — the magnitude is what anyone reads here. */
function compactTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

const nf = new Intl.NumberFormat("en-IN");

// "3 days ago" style, falling back to a date once it stops being useful.
function relativeDay(iso: string | null) {
  if (!iso) return "No activity yet";
  const then = new Date(iso);
  if (isNaN(then.getTime())) return "—";
  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return then.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function StatTile({ label, value, icon: Icon }: { label: string; value: number; icon: React.ElementType }) {
  return (
    <div className="rounded-xl bg-white/10 px-3.5 py-3 ring-1 ring-white/10 backdrop-blur">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums notranslate" translate="no">{nf.format(value)}</p>
    </div>
  );
}

// One figure inside an expanded client's detail grid.
function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div className="rounded-xl border border-border bg-background px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <p className="mt-1 break-words text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

const emptyDraft = () => ({
  name: "",
  description: "",
  waWebhookUrl: "",
  slug: "",
  slugTouched: false,
  tenantId: newObjectId(),
  category: "doctor" as Exclude<TenantCategory, "platform">,
  email: "",
  password: "",
});

export default function AdminClients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  // Add-client dialog
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit dialog (rename / reset password)
  const [editing, setEditing] = useState<Client | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editWebhook, setEditWebhook] = useState("");

  const load = async () => {
    try {
      const r = await fetch(`${API}/admin/clients`);
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || "Failed to load clients");
      }
      const d = await r.json();
      setClients(Array.isArray(d.clients) ? d.clients : []);
      setTotals(d.totals ?? null);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load clients");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openAdd = () => {
    setDraft(emptyDraft());
    setFormError("");
    setAdding(true);
  };

  // The slug follows the name until it is edited by hand, then it stays put.
  const setName = (name: string) =>
    setDraft((d) => ({ ...d, name, slug: d.slugTouched ? d.slug : slugify(name) }));

  const createClient = async () => {
    setFormError("");
    if (!draft.name.trim())     return setFormError("Client name is required.");
    if (draft.slug.length < 3)  return setFormError("Slug must be at least 3 characters.");
    if (!draft.email.trim())    return setFormError("Admin email is required.");
    if (draft.password.length < 6) return setFormError("Password must be at least 6 characters.");
    setSaving(true);
    try {
      const res = await fetch(`${API}/admin/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          description: draft.description.trim(),
          waWebhookUrl: draft.waWebhookUrl.trim(),
          slug: draft.slug,
          tenantId: draft.tenantId,
          category: draft.category,
          email: draft.email.trim(),
          password: draft.password,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Failed to create client");
      toast.success(`${draft.name.trim()} can now log in with ${draft.email.trim()}`);
      setAdding(false);
      setLoading(true);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to create client");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setEditName(c.name);
    setEditPassword("");
    setEditWebhook(c.waWebhookUrl || "");
    setFormError("");
  };

  const saveEdit = async () => {
    if (!editing) return;
    setFormError("");
    const body: { name?: string; password?: string; waWebhookUrl?: string } = {};
    if (editName.trim() && editName.trim() !== editing.name) body.name = editName.trim();
    if (editWebhook.trim() !== (editing.waWebhookUrl || "")) body.waWebhookUrl = editWebhook.trim();
    if (editPassword) {
      if (editPassword.length < 6) return setFormError("Password must be at least 6 characters.");
      body.password = editPassword;
    }
    if (!Object.keys(body).length) { setEditing(null); return; }
    setSaving(true);
    try {
      const res = await fetch(`${API}/admin/clients/${editing._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Failed to update client");
      toast.success(
        body.password ? "Password reset"
        : body.waWebhookUrl !== undefined ? "WhatsApp sending updated"
        : "Client renamed"
      );
      setEditing(null);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to update client");
    } finally {
      setSaving(false);
    }
  };

  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text)
      .then(() => toast.success(`${what} copied`))
      .catch(() => toast.error("Could not copy"));
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.slug, c.adminEmail].filter(Boolean).some((v) => v.toLowerCase().includes(q)),
    );
  }, [clients, query]);

  return (
    <div className="h-full overflow-y-auto bg-[radial-gradient(at_20%_0%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(at_85%_5%,rgba(59,130,246,0.05),transparent_50%)]">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">

        {/* Hero */}
        <header
          className="relative overflow-hidden rounded-2xl p-5 text-white shadow-lg md:p-7"
          style={{ background: "linear-gradient(135deg, #062127 0%, #0d6270 100%)" }}
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 right-28 h-40 w-40 rounded-full bg-blue-400/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/15">
              <Building2 className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Clients</h1>
              <p className="mt-0.5 text-sm text-white/70">
                Every account on FlintBox, with its usage at a glance.
              </p>
            </div>
            <button
              onClick={openAdd}
              className="flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5"
              style={{ background: "linear-gradient(135deg, #10B981, #34d399)", color: "#062127" }}
            >
              <Plus className="h-4 w-4" /> Add client
            </button>
          </div>

          {totals && (
            <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <StatTile label="Clients"  value={totals.clients}  icon={Building2} />
              <StatTile label="Users"    value={totals.users}    icon={Users} />
              <StatTile label="Messages" value={totals.messages} icon={MessageSquare} />
              <StatTile label="Contacts" value={totals.contacts} icon={ContactIcon} />
              <StatTile label="Bookings" value={totals.bookings} icon={CalendarCheck} />
              {/* AI spend, 30 days, every client together. */}
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/60">
                  <Sparkles className="h-3.5 w-3.5" /> AI tokens · 30d
                </div>
                <p className="mt-1 text-lg font-bold tabular-nums text-white notranslate" translate="no">
                  {compactTokens(totals.ai_tokens_30d)}
                </p>
                <p className="text-[10px] text-white/50">
                  {nf.format(totals.ai_calls_30d)} calls · {compactTokens(totals.ai_tokens_today)} today
                </p>
              </div>
            </div>
          )}
        </header>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        {/* Search */}
        {!loading && !error && clients.length > 0 && (
          <div className="relative flex h-10 items-center gap-2 rounded-md border border-border px-2.5 focus-within:ring-2 focus-within:ring-ring" style={{ backgroundColor: "#F8FAFC" }}>
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by client name, slug or admin email…"
              className="flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-500"
            />
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}
          </div>
        ) : !error && visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card py-20 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-blue-50 text-emerald-500 dark:from-emerald-900/20 dark:to-blue-900/20">
              <Building2 className="h-8 w-8" />
            </span>
            <p className="mt-4 text-lg font-bold tracking-tight">
              {clients.length === 0 ? "No clients yet" : `No client matches “${query.trim()}”`}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((c) => {
              const open = expanded === c._id;
              return (
                <div key={c._id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                  <button
                    onClick={() => setExpanded(open ? null : c._id)}
                    aria-expanded={open}
                    className="flex w-full flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 text-left transition-colors hover:bg-muted/40 md:px-5"
                  >
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
                      style={{ background: "linear-gradient(135deg, #10B981, #34d399)" }}
                    >
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-foreground">{c.name}</span>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          {c.slug}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {c.adminEmail || "No admin user"}
                      </span>
                      <span className="mt-1 block truncate font-mono text-[11px] text-muted-foreground">
                        {c._id}
                      </span>
                    </span>

                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                      {categoryLabel(c.category)}
                    </span>

                    {/* Headline figures, in the order asked for */}
                    <span className="flex shrink-0 items-center gap-4 sm:gap-6">
                      {[
                        { label: "Users", value: c.users },
                        { label: "Messages", value: c.messages },
                        { label: "AI tokens 30d", value: c.ai?.tokens_30d ?? 0, compact: true },
                      ].map((s) => (
                        <span key={s.label} className="text-right">
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            {s.label}
                          </span>
                          <span className="block text-lg font-bold tabular-nums notranslate" translate="no">
                            {s.compact ? compactTokens(s.value) : nf.format(s.value)}
                          </span>
                        </span>
                      ))}
                      <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                    </span>
                  </button>

                  {open && (
                    <div className="space-y-4 border-t border-border bg-muted/20 p-4 md:p-5">
                      {/* What this client's AI work cost. Lead scoring reads a
                          WhatsApp chat when new messages arrive; nothing else
                          in FlintBox calls a model. */}
                      <div className="rounded-xl border border-border bg-background px-3.5 py-3">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          <Sparkles className="h-3.5 w-3.5" /> AI usage · lead scoring
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {[
                            { label: "Tokens today", value: compactTokens(c.ai?.tokens_today ?? 0) },
                            { label: "Calls today", value: nf.format(c.ai?.calls_today ?? 0) },
                            { label: "Tokens · 30d", value: compactTokens(c.ai?.tokens_30d ?? 0) },
                            { label: "Calls · 30d", value: nf.format(c.ai?.calls_30d ?? 0) },
                          ].map((s) => (
                            <div key={s.label}>
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</p>
                              <p className="text-base font-bold tabular-nums notranslate" translate="no">{s.value}</p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          {compactTokens(c.ai?.input_30d ?? 0)} in · {compactTokens(c.ai?.output_30d ?? 0)} out
                          {c.ai?.models?.length ? ` · ${c.ai.models.map((m) => m.model).join(", ")}` : ""}
                          {c.ai?.failures_30d ? ` · ${c.ai.failures_30d} failed call(s)` : ""}
                        </p>
                      </div>

                      {c.description && (
                        <div className="rounded-xl border border-border bg-background px-3.5 py-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Business description
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{c.description}</p>
                        </div>
                      )}

                      <div className={`grid grid-cols-2 gap-3 ${c.category === "realestate" ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
                        <Metric label="Admin email"   value={c.adminEmail || "—"} icon={Users} />
                        {c.category === "realestate" && (
                          <Metric
                            label="Projects"
                            value={`${nf.format(c.projects ?? 0)} · ${nf.format(c.units ?? 0)} ${c.units === 1 ? "unit" : "units"}`}
                            icon={Home}
                          />
                        )}
                        <Metric label="Contacts"      value={nf.format(c.contacts)} icon={ContactIcon} />
                        <Metric label="Bookings"      value={nf.format(c.bookings)} icon={CalendarCheck} />
                        <Metric label="Last activity" value={relativeDay(c.lastActivity)} icon={Clock} />
                      </div>

                      <div>
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Messages by channel
                        </p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {CHANNELS.map((ch) => {
                            const s = c.perChannel?.[ch] ?? { messages: 0, contacts: 0 };
                            return (
                              <div key={ch} className="rounded-xl border border-border bg-background px-3.5 py-3">
                                <div className="flex items-center gap-2">
                                  <ChannelIcon channel={ch} className="h-4 w-4" />
                                  <span className="text-xs font-semibold capitalize text-foreground">{ch}</span>
                                </div>
                                <p className="mt-1.5 text-lg font-bold tabular-nums notranslate" translate="no">
                                  {nf.format(s.messages)}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {nf.format(s.contacts)} contact{s.contacts === 1 ? "" : "s"}
                                  {ch !== "email" && !c.channelsConfigured[ch as "whatsapp" | "facebook" | "instagram"] && (
                                    <span className="ml-1 text-amber-600 dark:text-amber-400">· not wired</span>
                                  )}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Identity + the client's own public booking link */}
                      <div className="grid gap-3 sm:grid-cols-3">
                        {[
                          { label: "Tenant id", value: c._id },
                          { label: "Tenant slug", value: c.slug },
                          { label: "Booking link", value: bookingUrl(c.slug, c.category) },
                        ].map((f) => (
                          <div key={f.label} className="rounded-xl border border-border bg-background px-3.5 py-3">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{f.label}</p>
                            <div className="mt-1 flex items-center gap-2">
                              <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground" title={f.value}>{f.value}</code>
                              <button
                                onClick={() => copy(f.value, f.label)}
                                className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                                aria-label={`Copy ${f.label}`}
                                title={`Copy ${f.label}`}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" className="gap-2" onClick={() => openEdit(c)}>
                          <SquarePenIcon className="h-3.5 w-3.5" /> Edit client
                        </Button>
                        <p className="text-[11px] text-muted-foreground">
                          {c.createdAt && <>Onboarded {new Date(c.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} · </>}
                          Slug and category are fixed after creation — they are baked into booking links and webhook routing.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Add client ─────────────────────────────────────────────────── */}
      <Dialog open={adding} onOpenChange={(o) => !saving && setAdding(o)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Add a client</DialogTitle></DialogHeader>

          <div className="space-y-4">
            <div>
              <label className={labelCls}>Client name</label>
              <input
                className={fieldCls}
                placeholder="e.g. City Clinic"
                value={draft.name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div>
              <label className={labelCls}>Business description — what they do, in their own words</label>
              <textarea
                className={`${fieldCls} min-h-[76px] resize-y`}
                placeholder="e.g. A 6-doctor family clinic in Salt Lake taking walk-ins and scheduled consultations."
                maxLength={500}
                value={draft.description}
                onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Optional · {500 - draft.description.length} characters left
              </p>
            </div>

            <div>
              <label className={labelCls}>WhatsApp send webhook — their own n8n flow</label>
              <input
                className={fieldCls}
                placeholder="https://n8n.example.com/webhook/their-flow"
                value={draft.waWebhookUrl}
                onChange={(e) => setDraft((d) => ({ ...d, waWebhookUrl: e.target.value }))}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Optional · this is what lets them send templates and replies. Until it is set, sending is
                off for this client — nothing goes out through another client's number.
              </p>
            </div>

            <div>
              <label className={labelCls}>Category — decides which interface they get</label>
              <div className="grid gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, category: c.value }))}
                    className="flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors"
                    style={
                      draft.category === c.value
                        ? { borderColor: "#10B981", background: "rgba(16,185,129,0.08)" }
                        : { borderColor: "hsl(var(--border))" }
                    }
                  >
                    <span className="font-semibold text-foreground">{c.label}</span>
                    <span className="text-[11px] text-muted-foreground">{c.ui}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Admin email — their login</label>
                <input
                  className={fieldCls}
                  type="email"
                  placeholder="admin@cityclinic.com"
                  value={draft.email}
                  onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelCls}>Password</label>
                <input
                  className={fieldCls}
                  type="text"
                  placeholder="At least 6 characters"
                  value={draft.password}
                  onChange={(e) => setDraft((d) => ({ ...d, password: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Tenant slug</label>
                <input
                  className={`${fieldCls} font-mono`}
                  value={draft.slug}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, slug: slugify(e.target.value), slugTouched: true }))
                  }
                />
              </div>
              <div>
                <label className={labelCls}>Tenant id</label>
                <input
                  className={`${fieldCls} font-mono text-xs`}
                  value={draft.tenantId}
                  onChange={(e) => setDraft((d) => ({ ...d, tenantId: e.target.value.trim() }))}
                />
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              Both are auto-filled and can be overwritten now, but neither can be changed later —
              the slug ends up in booking links and inbound webhook routing.
            </p>

            {formError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAdding(false)} disabled={saving}>Cancel</Button>
            <Button onClick={createClient} disabled={saving} className="gap-2">
              <Plus className="h-4 w-4" /> {saving ? "Creating…" : "Create client"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Rename / reset password ────────────────────────────────────── */}
      <Dialog open={!!editing} onOpenChange={(o) => !saving && !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing?.name}</DialogTitle></DialogHeader>

          <div className="space-y-4">
            <div>
              <label className={labelCls}>Client name</label>
              <input className={fieldCls} value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>WhatsApp send webhook</label>
              <input
                className={fieldCls}
                placeholder="https://n8n.example.com/webhook/their-flow"
                value={editWebhook}
                onChange={(e) => setEditWebhook(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                {editing?.waWebhookFromEnv
                  ? "This client's webhook comes from the server's .env, which takes priority over anything typed here."
                  : "Empty turns sending off for this client. They see it after their next login."}
              </p>
            </div>
            <div>
              <label className={labelCls}>New password for {editing?.adminEmail || "the admin"}</label>
              <input
                className={fieldCls}
                type="text"
                placeholder="Leave blank to keep the current one"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
              />
            </div>
            {formError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-500">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
