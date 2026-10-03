import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Search, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import WhatsAppPreview from "@/components/templates/WhatsAppPreview";
import { listCustomers } from "@/lib/customers";
import { TENANT_UPDATED, tenantConfig } from "@/lib/tenant";
import { cn } from "@/lib/utils";
import { MessageTemplate, fileUrl } from "@/lib/templates";

const API = "/api-backend";

// How many webhook calls are in flight at once. The n8n flow is sequential per
// number anyway; a small window keeps a long list moving without flooding it.
const CONCURRENCY = 3;

type Source = "customer" | "contact";

interface Recipient {
  /** The stored WhatsApp number, 919876543210 style. */
  number: string;
  name: string;
  source: Source;
}

interface Props {
  /** Every template this client has; only approved ones can be sent. */
  templates: MessageTemplate[];
}

const primaryBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";
const fieldCls =
  "h-9 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring";

/** Digits only, so the same person from Customers and from a chat is one row. */
const digits = (v: string) => String(v || "").replace(/\D/g, "");

/**
 * Sending a verified template to several people at once.
 *
 * Recipients are this client's customers and everyone they have a WhatsApp
 * thread with, merged on the number. Each send goes out through the tenant's
 * own outbound webhook — the same one the inbox uses — so nothing here can
 * post through another tenant's WhatsApp number.
 */
export default function TemplateBroadcast({ templates }: Props) {
  // Read from state, so a webhook set while this page is open enables sending
  // without a reload (see refreshTenantSettings).
  const [webhook, setWebhook] = useState(() => tenantConfig().whatsappWebhook);
  useEffect(() => {
    const sync = () => setWebhook(tenantConfig().whatsappWebhook);
    window.addEventListener(TENANT_UPDATED, sync);
    return () => window.removeEventListener(TENANT_UPDATED, sync);
  }, []);

  const approved = useMemo(() => templates.filter((t) => t.status === "APPROVED"), [templates]);

  // A client may reuse a name, so a repeated one carries the day it was
  // written — otherwise the list would offer the same word twice.
  const labelFor = (t: MessageTemplate) => {
    const shared = approved.filter((x) => x.name === t.name).length > 1;
    if (!shared) return t.name;
    const when = new Date(t.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return `${t.name} · ${when}`;
  };

  const [templateId, setTemplateId] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);

  const template = approved.find((t) => t._id === templateId) ?? null;

  // Keep a template selected as the list changes (a new approval, a removal).
  useEffect(() => {
    if (approved.length === 0) { setTemplateId(""); return; }
    if (!approved.some((t) => t._id === templateId)) setTemplateId(approved[0]._id);
  }, [approved, templateId]);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      listCustomers(),
      fetch(`${API}/wp/conversations`).then((r) => r.json()),
    ]).then(([cust, convos]) => {
      if (!alive) return;
      const byNumber = new Map<string, Recipient>();

      if (cust.status === "fulfilled") {
        for (const c of cust.value) {
          if (c.channel !== "whatsapp") continue;
          const number = digits(c.customer_id);
          if (number.length < 10) continue;
          byNumber.set(number, { number, name: c.customer_name || "", source: "customer" });
        }
      }
      if (convos.status === "fulfilled" && Array.isArray(convos.value)) {
        for (const c of convos.value as { number: string; name?: string }[]) {
          const number = digits(c.number);
          if (number.length < 10) continue;
          const existing = byNumber.get(number);
          // A customer row wins on label; a chat can still fill in a missing name.
          if (existing) {
            if (!existing.name && c.name) byNumber.set(number, { ...existing, name: c.name });
          } else {
            byNumber.set(number, { number, name: c.name || "", source: "contact" });
          }
        }
      }

      setRecipients([...byNumber.values()].sort((a, b) => (a.name || a.number).localeCompare(b.name || b.number)));
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return recipients;
    return recipients.filter((r) => r.name.toLowerCase().includes(term) || r.number.includes(digits(term) || term));
  }, [recipients, query]);

  const allShownPicked = rows.length > 0 && rows.every((r) => picked.has(r.number));

  const toggle = (number: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(number)) next.delete(number);
      else next.add(number);
      return next;
    });

  const toggleAll = () =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (allShownPicked) rows.forEach((r) => next.delete(r.number));
      else rows.forEach((r) => next.add(r.number));
      return next;
    });

  const send = async () => {
    if (!template || !webhook) return;
    const list = recipients.filter((r) => picked.has(r.number));
    setSending(true);
    setSentCount(0);

    let ok = 0;
    let failed = 0;
    const queue = [...list];

    const worker = async () => {
      for (;;) {
        const r = queue.shift();
        if (!r) return;
        try {
          // One call per person: the template to send, and who it goes to.
          const res = await fetch(webhook, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              template: template.name,
              template_id: template._id,
              number: r.number,
              name: r.name,
            }),
          });
          if (!res.ok) throw new Error(String(res.status));
          ok++;
        } catch {
          failed++;
        }
        setSentCount((n) => n + 1);
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));

    setSending(false);
    setConfirming(false);
    if (failed === 0) toast.success(`Sent to ${ok} ${ok === 1 ? "person" : "people"}`);
    else if (ok === 0) toast.error("Could not send — check the WhatsApp connection and try again");
    else toast.warning(`Sent to ${ok}, ${failed} failed`);
    setPicked(new Set());
  };

  // Nothing to send until the client has a template of their own.
  if (templates.length === 0) return null;

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Users className="h-[17px] w-[17px]" /> Send a template
          </h2>
          <p className="text-xs text-muted-foreground">
            Pick an approved template and the people who should get it — your customers and everyone
            you have a WhatsApp chat with.
          </p>
        </div>

        <button
          type="button"
          className={primaryBtn}
          disabled={!template || picked.size === 0 || !webhook || sending}
          onClick={() => setConfirming(true)}
        >
          <Send className="!h-[15px] !w-[15px]" />
          Send to {picked.size || "…"} {picked.size === 1 ? "person" : "people"}
        </button>
      </div>

      {approved.length === 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" />
          <span>A template can be sent once it has been verified. Yours is still being reviewed.</span>
        </p>
      ) : (
        <>
          {!webhook && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertCircle className="mt-px h-4 w-4 shrink-0" />
              <span>WhatsApp sending is not set up for this account yet.</span>
            </p>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[14rem]">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground" htmlFor="bc-template">
                Template
              </label>
              <select
                id="bc-template"
                className={cn(fieldCls, "w-full pr-7")}
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
              >
                {approved.map((t) => (
                  <option key={t._id} value={t._id}>{labelFor(t)}</option>
                ))}
              </select>
            </div>
          </div>

          {/* ── Recipients ── */}
          <div className="rounded-lg border border-border">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-2.5 py-2">
              <label className="flex items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-primary"
                  checked={allShownPicked}
                  onChange={toggleAll}
                  aria-label="Select everyone shown"
                />
                Select all
              </label>
              <span className="text-xs text-muted-foreground">
                {picked.size} of {recipients.length} selected
              </span>
              <div className="relative ml-auto min-w-[12rem] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-muted-foreground" />
                <input
                  className="h-8 w-full rounded-md border border-border bg-background pl-[42px] pr-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-ring"
                  placeholder="Search name or number…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <p className="py-8 text-center"><Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" /></p>
            ) : rows.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {recipients.length === 0
                  ? "No customers or WhatsApp contacts yet."
                  : "Nobody matches that search."}
              </p>
            ) : (
              <ul className="max-h-72 divide-y divide-border/60 overflow-y-auto">
                {rows.map((r) => (
                  <li key={r.number}>
                    <label className="flex cursor-pointer items-center gap-2.5 px-2.5 py-1.5 transition-colors hover:bg-muted/50">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 shrink-0 accent-primary"
                        checked={picked.has(r.number)}
                        onChange={() => toggle(r.number)}
                      />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">
                        {r.name || <span className="text-muted-foreground">No name</span>}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{r.number}</span>
                      <span
                        className={cn(
                          "w-[68px] shrink-0 rounded-full border px-1.5 py-px text-center text-[9px] font-semibold",
                          r.source === "customer"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "border-border bg-muted/40 text-muted-foreground"
                        )}
                      >
                        {r.source === "customer" ? "Customer" : "Contact"}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {/* Last look before it goes out to everyone */}
      <Dialog open={confirming} onOpenChange={(open) => { if (!open && !sending) setConfirming(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">Send to {picked.size} {picked.size === 1 ? "person" : "people"}?</DialogTitle>
            <DialogDescription>
              <span className="font-mono">{template?.name}</span> goes out on WhatsApp straight away. It cannot be
              unsent.
            </DialogDescription>
          </DialogHeader>

          {template && (
            <WhatsAppPreview
              headerFormat={template.header.format}
              headerText={template.header.text}
              headerSamples={template.samples.header}
              headerImageUrl={template.header.image ? fileUrl(template.header.image) : null}
              body={template.body}
              bodySamples={template.samples.body}
              footer={template.footer}
              buttons={template.buttons}
            />
          )}

          <DialogFooter>
            <button type="button" className={outlineBtn} onClick={() => setConfirming(false)} disabled={sending}>
              Cancel
            </button>
            <button type="button" className={primaryBtn} onClick={send} disabled={sending}>
              {sending
                ? <><Loader2 className="!h-[15px] !w-[15px] animate-spin" /> Sending {sentCount}/{picked.size}</>
                : <><Send className="!h-[15px] !w-[15px]" /> Send now</>}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
