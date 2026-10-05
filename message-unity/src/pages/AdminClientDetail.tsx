import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle, ArrowLeft, CalendarCheck, Check, Clock, Contact as ContactIcon, Copy, Home, Loader2,
  Sparkles, Users,
} from "lucide-react";
import { toast } from "sonner";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel } from "@/data/mockLeads";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeading } from "@/components/layout/PageHeading";
import { bookingUrl, TenantCategory } from "@/lib/tenant";
import { cn } from "@/lib/utils";

const API = "/api-backend";
const CHANNELS: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

const SELLABLE: { value: Exclude<TenantCategory, "platform">; label: string; note: string }[] = [
  { value: "doctor", label: "Doctor / Clinic", note: "appointments, chambers and a patient booking form" },
  { value: "realestate", label: "Real Estate", note: "listings, projects and site-visit booking" },
  { value: "college", label: "College / Institute", note: "admissions and a student booking form" },
  { value: "it", label: "IT / Software", note: "the plain lead interface — no visits or appointments" },
];

const CATEGORY_LABEL: Record<string, string> = {
  doctor: "Doctor / Clinic",
  realestate: "Real Estate",
  college: "College / Institute",
  it: "IT / Software",
  platform: "Platform",
};

const labelCls = "mb-1 block text-xs font-semibold text-muted-foreground";
const fieldCls =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring";

const nf = new Intl.NumberFormat("en-IN");

/** 1.4M rather than 1,412,338 — the magnitude is what anyone reads here. */
function compactTokens(n: number): string {
  if (!n) return "0";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

function relativeDay(iso: string | null) {
  if (!iso) return "No activity yet";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

interface ChannelStat { messages: number; contacts: number }

interface Client {
  _id: string;
  name: string;
  slug: string;
  createdAt: string | null;
  category: TenantCategory;
  description: string;
  waWebhookUrl: string;
  waWebhookFromEnv: boolean;
  leadScoringEnabled: boolean;
  adminEmail: string;
  users: number;
  messages: number;
  contacts: number;
  bookings: number;
  projects: number;
  units: number;
  lastActivity: string | null;
  perChannel: Record<Channel, ChannelStat>;
  channelsConfigured: Record<"whatsapp" | "facebook" | "instagram", boolean>;
}

type Range = "day" | "week" | "month";

interface Usage {
  range: Range;
  days: number;
  currency: string;
  pricing_configured: boolean;
  totals: { calls: number; tokens: number; input: number; output: number; failures: number; cost: number | null; cost_approximate?: boolean };
  series: { day: string; calls: number; tokens: number; input: number; output: number; failures: number; cost: number | null }[];
  models: { model: string; calls: number; tokens: number; cost: number | null }[];
}

/**
 * Money, in the currency the server bills in. null means no rate is configured
 * for that model — saying so is better than printing a confident zero.
 */
function money(amount: number | null | undefined, currency: string): string {
  if (amount === null || amount === undefined) return "—";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: amount < 1 ? 4 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

const RANGES: { value: Range; label: string }[] = [
  { value: "day", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

/** One figure in the stat grid. */
function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Users }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 truncate text-sm font-semibold text-foreground" title={value}>{value}</p>
    </div>
  );
}

/**
 * One client, in full: what they use, what it costs, and the settings only the
 * FlintBox team can change. Reached by clicking a row on the Clients page.
 */
export default function AdminClientDetail() {
  const { id = "" } = useParams();

  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Usage, for the window chosen — a month by default, which is the one that
  // lines up with a bill.
  const [range, setRange] = useState<Range>("month");
  const [usage, setUsage] = useState<Usage | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editWebhook, setEditWebhook] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editScoring, setEditScoring] = useState(true);
  const [editCategory, setEditCategory] = useState<Exclude<TenantCategory, "platform">>("realestate");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () =>
    fetch(`${API}/admin/clients`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw new Error(d.error);
        const found = (d.clients ?? []).find((c: Client) => c._id === id) ?? null;
        if (!found) throw new Error("Client not found");
        setClient(found);
        setError("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load this client"))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, [id]);

  useEffect(() => {
    setUsageLoading(true);
    fetch(`${API}/admin/clients/${id}/usage?range=${range}`)
      .then((r) => r.json())
      .then((d) => setUsage(d.error ? null : d))
      .catch(() => setUsage(null))
      .finally(() => setUsageLoading(false));
  }, [id, range]);

  const copy = async (value: string, what: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Could not copy");
    }
  };

  const openEdit = () => {
    if (!client) return;
    setEditName(client.name);
    setEditWebhook(client.waWebhookUrl || "");
    setEditPassword("");
    setEditScoring(client.leadScoringEnabled !== false);
    setEditCategory((client.category === "platform" ? "realestate" : client.category) as Exclude<TenantCategory, "platform">);
    setFormError("");
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!client) return;
    setFormError("");
    const body: {
      name?: string; password?: string; waWebhookUrl?: string;
      leadScoringEnabled?: boolean; category?: string;
    } = {};
    if (editName.trim() && editName.trim() !== client.name) body.name = editName.trim();
    if (editWebhook.trim() !== (client.waWebhookUrl || "")) body.waWebhookUrl = editWebhook.trim();
    if (editScoring !== (client.leadScoringEnabled !== false)) body.leadScoringEnabled = editScoring;
    if (editCategory !== client.category) body.category = editCategory;
    if (editPassword) {
      if (editPassword.length < 6) return setFormError("Password must be at least 6 characters.");
      body.password = editPassword;
    }
    if (!Object.keys(body).length) { setEditing(false); return; }

    setSaving(true);
    try {
      const res = await fetch(`${API}/admin/clients/${client._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Failed to update client");
      toast.success(
        body.category ? `Moved to ${SELLABLE.find((c) => c.value === body.category)?.label}`
        : body.password ? "Password reset"
        : body.leadScoringEnabled !== undefined
        ? `Lead scoring ${body.leadScoringEnabled ? "switched on" : "switched off"}`
        : body.waWebhookUrl !== undefined ? "WhatsApp sending updated"
        : "Client renamed"
      );
      setEditing(false);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Failed to update client");
    } finally {
      setSaving(false);
    }
  };

  // The busiest day sets the bar width, so a quiet month still reads clearly.
  const peak = useMemo(
    () => Math.max(1, ...(usage?.series ?? []).map((d) => d.tokens)),
    [usage]
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !client) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <PageHeading title="Client" subtitle="Platform panel" />
        <AlertCircle className="mx-auto h-8 w-8 text-red-500" />
        <p className="mt-3 text-sm font-medium">{error || "Client not found"}</p>
        <Link to="/clients" className="mt-4 inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to clients
        </Link>
      </div>
    );
  }

  const fields = [
    { label: "Tenant id", value: client._id },
    { label: "Tenant slug", value: client.slug },
    { label: "Booking link", value: bookingUrl(client.slug, client.category) },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <PageHeading title={client.name} subtitle={`${CATEGORY_LABEL[client.category] ?? client.category} · ${client.slug}`} />

      <div className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-4 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> All clients
          </Link>
          <div className="flex items-center gap-2">
            <p className="text-[11px] text-muted-foreground">
              {client.createdAt && `Onboarded ${new Date(client.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`}
            </p>
            <Button variant="outline" size="sm" className="gap-2" onClick={openEdit}>
              <SquarePenIcon className="h-3.5 w-3.5" /> Edit client
            </Button>
          </div>
        </div>

        {/* ── AI usage ── */}
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="h-4 w-4" /> AI usage · lead scoring
                {client.leadScoringEnabled === false && (
                  <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    Switched off
                  </span>
                )}
              </h2>
              <p className="text-xs text-muted-foreground">
                {client.leadScoringEnabled === false
                  ? "Scoring is off for this client, so nothing is read and nothing is charged."
                  : "Reading this client's WhatsApp chats to score their leads — the only thing in FlintBox that calls a model."}
              </p>
            </div>
            <select
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-ring"
              value={range}
              onChange={(e) => setRange(e.target.value as Range)}
              aria-label="Usage period"
            >
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          {usageLoading ? (
            <p className="py-8 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" /></p>
          ) : !usage ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Usage could not be loaded.</p>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  usage.pricing_configured
                    ? { label: "Cost", value: (usage.totals.cost_approximate ? "≈" : "") + money(usage.totals.cost, usage.currency) }
                    : { label: "Output", value: compactTokens(usage.totals.output) },
                  { label: "Tokens", value: compactTokens(usage.totals.tokens) },
                  { label: "Calls", value: nf.format(usage.totals.calls) },
                  { label: "Input", value: compactTokens(usage.totals.input) },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-border bg-background px-3.5 py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</p>
                    <p className="mt-0.5 text-xl font-bold tabular-nums notranslate" translate="no">{s.value}</p>
                  </div>
                ))}
              </div>

              <p className="mt-2 text-[11px] text-muted-foreground">
                {usage.models.length
                  ? usage.models
                      .map((m) =>
                        `${m.model}: ${nf.format(m.calls)} calls · ${compactTokens(m.tokens)} tokens` +
                        (usage.pricing_configured ? ` · ${money(m.cost, usage.currency)}` : "")
                      )
                      .join(" · ")
                  : "No calls in this period."}
                {usage.totals.failures ? ` · ${usage.totals.failures} rejected call(s)` : ""}
              </p>

              {!usage.pricing_configured && usage.totals.tokens > 0 && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Add <code className="font-mono">AI_PRICE_&lt;MODEL&gt;_INPUT</code> and{" "}
                  <code className="font-mono">_OUTPUT</code> to the server&apos;s .env (per 1M tokens) to see
                  this in money.
                </p>
              )}

              {/* Day by day, so a spike has a date against it. */}
              {usage.series.length > 1 && (
                <ul className="mt-4 space-y-1">
                  {[...usage.series].reverse().map((d) => (
                    <li key={d.day} className="flex items-center gap-3 text-[11px]">
                      <span className="w-20 shrink-0 tabular-nums text-muted-foreground">
                        {new Date(`${d.day}T00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                      </span>
                      <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn("block h-full rounded-full", d.tokens ? "bg-primary" : "bg-transparent")}
                          style={{ width: `${Math.round((d.tokens / peak) * 100)}%` }}
                        />
                      </span>
                      <span className="w-16 shrink-0 text-right tabular-nums">{compactTokens(d.tokens)}</span>
                      <span className="w-16 shrink-0 text-right tabular-nums text-muted-foreground">
                        {nf.format(d.calls)} {d.calls === 1 ? "call" : "calls"}
                      </span>
                      {usage.pricing_configured && (
                        <span className="w-20 shrink-0 text-right tabular-nums text-muted-foreground">
                          {d.tokens ? money(d.cost, usage.currency) : ""}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {client.description && (
          <section className="rounded-2xl border border-border bg-card px-4 py-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Business description</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{client.description}</p>
          </section>
        )}

        <div className={cn("grid grid-cols-2 gap-3", client.category === "realestate" ? "sm:grid-cols-6" : "sm:grid-cols-5")}>
          <Metric label="Admin email" value={client.adminEmail || "—"} icon={Users} />
          <Metric label="Users" value={nf.format(client.users)} icon={Users} />
          {client.category === "realestate" && (
            <Metric
              label="Projects"
              value={`${nf.format(client.projects ?? 0)} · ${nf.format(client.units ?? 0)} ${client.units === 1 ? "unit" : "units"}`}
              icon={Home}
            />
          )}
          <Metric label="Contacts" value={nf.format(client.contacts)} icon={ContactIcon} />
          <Metric label="Bookings" value={nf.format(client.bookings)} icon={CalendarCheck} />
          <Metric label="Last activity" value={relativeDay(client.lastActivity)} icon={Clock} />
        </div>

        <section>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Messages by channel</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CHANNELS.map((ch) => {
              const s = client.perChannel?.[ch] ?? { messages: 0, contacts: 0 };
              return (
                <div key={ch} className="rounded-xl border border-border bg-card px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <ChannelIcon channel={ch} className="h-4 w-4" />
                    <span className="text-xs font-semibold capitalize">{ch}</span>
                  </div>
                  <p className="mt-1.5 text-lg font-bold tabular-nums notranslate" translate="no">{nf.format(s.messages)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {nf.format(s.contacts)} contact{s.contacts === 1 ? "" : "s"}
                    {ch !== "email" && !client.channelsConfigured[ch as "whatsapp" | "facebook" | "instagram"] && (
                      <span className="ml-1 text-amber-600 dark:text-amber-400">· not wired</span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          {fields.map((f) => (
            <div key={f.label} className="rounded-xl border border-border bg-card px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{f.label}</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs" title={f.value}>{f.value}</code>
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
        </section>

        <p className="text-[11px] text-muted-foreground">
          Slug and category are fixed after creation — they are baked into booking links and webhook routing.
        </p>
      </div>

      {/* ── Edit ── */}
      <Dialog open={editing} onOpenChange={(o) => !saving && setEditing(o)}>
        <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
          <DialogHeader className="space-y-1 border-b border-border px-5 pb-4 pt-5 text-left">
            <DialogTitle className="flex flex-wrap items-center gap-2 pr-8">
              {client.name}
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                {client.slug}
              </span>
            </DialogTitle>
            <p className="text-xs text-muted-foreground">{client.adminEmail || "No admin user"}</p>
          </DialogHeader>

          <div className="space-y-5 px-5 py-5">
            {/* ── Name ── */}
            <div>
              <label className={labelCls} htmlFor="ec-name">Client name</label>
              <input id="ec-name" className={fieldCls} value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>

            {/* ── Which product they are on ── */}
            <div>
              <p className={labelCls}>Category — which interface they get</p>
              <div className="grid gap-1.5">
                {SELLABLE.map((c) => {
                  const active = editCategory === c.value;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setEditCategory(c.value)}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        active ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          active ? "border-primary bg-primary text-primary-foreground" : "border-border"
                        )}
                      >
                        {active && <Check className="h-[11px] w-[11px]" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{c.label}</span>
                        <span className="block text-[11px] text-muted-foreground">{c.note}</span>
                      </span>
                      {client.category === c.value && (
                        <span className="ml-auto shrink-0 self-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Current
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {editCategory !== client.category && (
                <p className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertCircle className="mt-px h-[14px] w-[14px] shrink-0" />
                  <span>
                    Their screens change at their next page load. The slug stays as it is, so inbound
                    messages keep arriving
                    {bookingUrl(client.slug, editCategory) !== bookingUrl(client.slug, client.category) ? (
                      <>
                        {" — but their public booking link moves to "}
                        <code className="font-mono">{bookingUrl(client.slug, editCategory)}</code>.
                      </>
                    ) : (
                      ", and their booking link is unchanged."
                    )}
                  </span>
                </p>
              )}
            </div>

            {/* ── Sending ── */}
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <label className="text-xs font-semibold text-muted-foreground" htmlFor="ec-webhook">
                  WhatsApp send webhook
                </label>
                {client.waWebhookFromEnv && (
                  <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    Set in the server .env
                  </span>
                )}
              </div>
              <input
                id="ec-webhook"
                className={fieldCls}
                placeholder="https://n8n.example.com/webhook/their-flow"
                value={editWebhook}
                onChange={(e) => setEditWebhook(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                {client.waWebhookFromEnv
                  ? "The .env entry wins over anything typed here."
                  : "Empty turns sending off for this client."}
              </p>
            </div>

            {/* ── Lead scoring ── */}
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                editScoring ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/50"
              )}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                checked={editScoring}
                onChange={(e) => setEditScoring(e.target.checked)}
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  Read their chats and score their leads
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                      editScoring
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-border bg-muted text-muted-foreground"
                    )}
                  >
                    {editScoring ? "On" : "Off"}
                  </span>
                </span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                  The scheme reads property enquiries. Off for anyone else — no scores, and no model
                  calls to pay for.
                </span>
              </span>
            </label>

            {/* ── Access ── */}
            <div>
              <label className={labelCls} htmlFor="ec-password">
                New password for {client.adminEmail || "the admin"}
              </label>
              <input
                id="ec-password"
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

          <DialogFooter className="gap-2 border-t border-border px-5 py-3.5">
            <Button variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
