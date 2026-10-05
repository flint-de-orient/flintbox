import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle, Check, Loader2, Plus, Search, Users,
} from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { toast } from "sonner";
import { Avatar } from "@/components/Avatar";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel } from "@/data/mockLeads";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ImportCustomersDialog from "@/components/customers/ImportCustomersDialog";
import { PageHeading } from "@/components/layout/PageHeading";
import { FileDownIcon } from "@/components/icons/FileDownIcon";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  CHANNELS, Customer, CustomerChannel, CustomerSource, SOURCE_LABEL,
  createCustomer, listCustomers, normaliseCustomerId, updateCustomer,
} from "@/lib/customers";

const fieldCls =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring disabled:opacity-60";
const labelCls = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";
const primaryBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const SOURCE_STYLE: Record<CustomerSource, string> = {
  manual: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300",
  import: "border-border bg-muted/40 text-muted-foreground",
  won: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
};

const emptyDraft = () => ({
  customer_name: "",
  customer_id: "",
  channel: "whatsapp" as CustomerChannel,
  email: "",
  company: "",
  note: "",
});

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/**
 * The people this client has already sold to — added by hand, imported from a
 * spreadsheet, or carried over when a contact is marked closed won. Every
 * client keeps one, whatever they sell.
 */
export default function ClientCustomers() {
  const navigate = useNavigate();
  const author = localStorage.getItem("userName") || "";

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [query, setQuery] = useState("");
  const [source, setSource] = useState<"all" | CustomerSource>("all");

  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const [draft, setDraft] = useState(emptyDraft);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [newNote, setNewNote] = useState("");

  const load = () =>
    listCustomers()
      .then((rows) => { setCustomers(rows); setLoadError(""); })
      .catch((e) => setLoadError(errorText(e)))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (source !== "all" && c.source !== source) return false;
      if (!term) return true;
      return [c.customer_name, c.customer_id, c.email, c.company, c.note]
        .some((v) => String(v || "").toLowerCase().includes(term));
    });
  }, [customers, query, source]);

  const counts = useMemo(() => {
    const by = { manual: 0, import: 0, won: 0 } as Record<CustomerSource, number>;
    customers.forEach((c) => { by[c.source] = (by[c.source] || 0) + 1; });
    return by;
  }, [customers]);

  // ── Add ──
  const openAdd = () => {
    setDraft(emptyDraft());
    setFormError("");
    setAdding(true);
  };

  const saveNew = async () => {
    setFormError("");
    if (!draft.customer_id.trim()) return setFormError("The customer's number is required.");
    if (!normaliseCustomerId(draft.customer_id, draft.channel))
      return setFormError(
        draft.channel === "email" ? "That email address does not look right." : "That number does not look right."
      );
    setSaving(true);
    try {
      const saved = await createCustomer(draft);
      setCustomers((prev) => [saved, ...prev]);
      toast.success(`${saved.customer_name || saved.customer_id} added`);
      setAdding(false);
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  // ── Edit ──
  const openEdit = (c: Customer) => {
    setEditing(c);
    setDraft({
      customer_name: c.customer_name,
      customer_id: c.customer_id,
      channel: c.channel,
      email: c.email,
      company: c.company,
      note: c.note,
    });
    setNewNote("");
    setFormError("");
  };

  const saveEdit = async () => {
    if (!editing) return;
    setFormError("");
    setSaving(true);
    try {
      const saved = await updateCustomer(editing._id, {
        customer_name: draft.customer_name,
        email: draft.email,
        company: draft.company,
        note: draft.note,
        ...(newNote.trim() ? { addNote: { text: newNote.trim(), author, type: "message" } } : {}),
      });
      setCustomers((prev) => prev.map((c) => (c._id === saved._id ? saved : c)));
      toast.success("Customer updated");
      setEditing(null);
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const openChat = (c: Customer) => {
    if (c.channel !== "whatsapp") return toast.info("Chat opens from here for WhatsApp customers only");
    const name = c.customer_name ? `&name=${encodeURIComponent(c.customer_name)}` : "";
    navigate(`/inbox/whatsapp?number=${encodeURIComponent(c.customer_id)}${name}`);
  };

  const field = (label: string, key: keyof ReturnType<typeof emptyDraft>, placeholder = "", disabled = false) => (
    <div>
      <label className={labelCls} htmlFor={`cust-${key}`}>{label}</label>
      <input
        id={`cust-${key}`}
        className={fieldCls}
        placeholder={placeholder}
        value={draft[key] as string}
        disabled={disabled || saving}
        onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
      />
    </div>
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-8 pt-4 md:px-8">
        {/* The title sits in the top bar; the buttons stay on the page. */}
        <PageHeading
          title="Customers"
          subtitle="People who already buy from you — added by hand, imported in bulk, or carried over from a won deal."
        />
        <header className="flex flex-wrap items-start justify-end gap-3">
          <div className="flex shrink-0 gap-2">
            <button type="button" className={cn(outlineBtn, "h-9 gap-1.5 px-3 text-[13px]")} onClick={() => setImporting(true)}>
              <FileDownIcon className="h-[16px] w-[16px]" /> Import Excel
            </button>
            <button type="button" className={cn(primaryBtn, "h-9 gap-1.5 px-3 text-[13px]")} onClick={openAdd}>
              <Users className="h-[16px] w-[16px]" /> Add customer
            </button>
          </div>
        </header>

        {/* Search + source filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[16rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
              className={`${fieldCls} pl-[50px]`}
              placeholder="Search name, number, email or company…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex gap-1 rounded-lg border border-border p-1">
            {([
              ["all", `All (${customers.length})`],
              ["manual", `Added (${counts.manual})`],
              ["import", `Imported (${counts.import})`],
              ["won", `Won (${counts.won})`],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSource(value as typeof source)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  source === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-red-600">
            <AlertCircle className="h-4 w-4 shrink-0" /> {loadError}
          </p>
        )}

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
          <table className="w-full table-auto text-sm">
            <thead className="border-b border-border bg-secondary/50 text-[10px] uppercase tracking-wide text-foreground/80">
              <tr>
                <th className="px-3 py-2.5 text-left font-semibold">Customer</th>
                <th className="px-3 py-2.5 text-left font-semibold">Contact</th>
                <th className="px-3 py-2.5 text-left font-semibold">Channel</th>
                <th className="px-3 py-2.5 text-left font-semibold">Source</th>
                <th className="px-3 py-2.5 text-left font-semibold">Note</th>
                <th className="px-3 py-2.5 text-left font-semibold">Added</th>
                <th className="px-3 py-2.5 text-right font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((c) => {
                const lastNote = c.notes.length ? c.notes[c.notes.length - 1].text : c.note;
                return (
                  <tr key={c._id} className="transition-colors hover:bg-accent/30">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={c.customer_name || c.customer_id} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{c.customer_name || "Unnamed"}</p>
                          {c.company && <p className="truncate text-xs text-muted-foreground">{c.company}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <p className="font-medium tabular-nums">{c.customer_id}</p>
                      {c.email && <p className="truncate text-xs text-muted-foreground">{c.email}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs capitalize text-muted-foreground">
                        <ChannelIcon channel={c.channel as Channel} className="h-[18px] w-[18px]" /> {c.channel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn("inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold", SOURCE_STYLE[c.source])}>
                        {SOURCE_LABEL[c.source]}
                      </span>
                    </td>
                    <td className="max-w-[16rem] px-3 py-2.5">
                      <p className="truncate text-xs text-muted-foreground" title={lastNote}>{lastNote || "—"}</p>
                      {c.notes.length > 0 && (
                        <p className="text-[10px] text-muted-foreground">{c.notes.length} note{c.notes.length === 1 ? "" : "s"}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">
                      {formatRelative(c.createdAt)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openChat(c)}
                          title="Open the chat"
                          aria-label={`Chat with ${c.customer_name || c.customer_id}`}
                          className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <ChannelIcon channel="whatsapp" className="h-[17px] w-[17px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          title="Edit"
                          aria-label={`Edit ${c.customer_name || c.customer_id}`}
                          className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <SquarePenIcon className="h-[17px] w-[17px]" />
                        </button>

                      </div>
                    </td>
                  </tr>
                );
              })}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <Users className="mx-auto h-8 w-8 text-muted-foreground/50" />
                    <p className="mt-3 text-sm font-medium">
                      {customers.length === 0 ? "No customers yet" : "No customers match your search"}
                    </p>
                    {customers.length === 0 && (
                      <>
                        <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                          Add your existing customers one by one, or import your whole list from an Excel file.
                        </p>
                        <div className="mt-4 flex justify-center gap-2">
                          <button type="button" className={outlineBtn} onClick={() => setImporting(true)}>
                            <FileDownIcon className="h-[18px] w-[18px]" /> Import Excel
                          </button>
                          <button type="button" className={primaryBtn} onClick={openAdd}>
                            <Users className="h-[18px] w-[18px]" /> Add customer
                          </button>
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center text-sm text-muted-foreground">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {rows.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Showing {rows.length} of {customers.length} customer{customers.length === 1 ? "" : "s"}.
          </p>
        )}
      </div>

      {/* ── Add ── */}
      <Dialog open={adding} onOpenChange={(open) => { if (!open && !saving) setAdding(false); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add a customer</DialogTitle>
            <DialogDescription>Someone who already buys from you — not a new lead.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {field("Customer name", "customer_name", "e.g. Rahul Sharma")}
              <div>
                <label className={labelCls} htmlFor="cust-channel">Channel</label>
                <select
                  id="cust-channel"
                  className={fieldCls}
                  value={draft.channel}
                  disabled={saving}
                  onChange={(e) => setDraft((d) => ({ ...d, channel: e.target.value as CustomerChannel }))}
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>{ch[0].toUpperCase() + ch.slice(1)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelCls} htmlFor="cust-customer_id">
                {draft.channel === "email" ? "Email address *" : "WhatsApp / phone number *"}
              </label>
              <input
                id="cust-customer_id"
                className={fieldCls}
                placeholder={draft.channel === "email" ? "rahul@example.com" : "9876543210"}
                value={draft.customer_id}
                disabled={saving}
                onChange={(e) => setDraft((d) => ({ ...d, customer_id: e.target.value }))}
                autoFocus
              />
              {draft.channel !== "email" && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  A 10-digit number gets +91 added automatically, so it matches your chats.
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {field("Email", "email", "optional")}
              {field("Company", "company", "optional")}
            </div>
            {field("Note", "note", "e.g. Bought Flat A-402")}

            {formError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <button type="button" className={outlineBtn} onClick={() => setAdding(false)} disabled={saving}>Cancel</button>
            <button type="button" className={primaryBtn} onClick={saveNew} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {saving ? "Saving…" : "Add customer"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit ── */}
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open && !saving) setEditing(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.customer_name || "Customer"}</DialogTitle>
            <DialogDescription>
              {editing && editing.customer_id} · {editing && SOURCE_LABEL[editing.source]}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {field("Customer name", "customer_name")}
            <div className="grid gap-3 sm:grid-cols-2">
              {field("Email", "email")}
              {field("Company", "company")}
            </div>
            {field("Note", "note")}

            {editing && editing.notes.length > 0 && (
              <div>
                <span className={labelCls}>Timeline</span>
                <ul className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-border p-3">
                  {[...editing.notes].reverse().map((n, i) => (
                    <li key={i} className="text-xs">
                      <p className="text-foreground">{n.text}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {n.author ? `${n.author} · ` : ""}{formatRelative(n.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className={labelCls} htmlFor="cust-newnote">Add a note</label>
              <input
                id="cust-newnote"
                className={fieldCls}
                placeholder="e.g. Called about the second unit"
                value={newNote}
                disabled={saving}
                onChange={(e) => setNewNote(e.target.value)}
              />
            </div>

            {formError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {formError}
              </p>
            )}
          </div>

          <DialogFooter>
            <button type="button" className={outlineBtn} onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
            <button type="button" className={primaryBtn} onClick={saveEdit} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {importing && (
        <ImportCustomersDialog onClose={() => setImporting(false)} onImported={load} />
      )}
    </div>
  );
}
