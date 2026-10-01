import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Building2, Check, ChevronDown, Clock, Download, ImageIcon, Loader2, Play, Search, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import WhatsAppPreview from "@/components/templates/WhatsAppPreview";
import { PageHeading } from "@/components/layout/PageHeading";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  AdminTemplate, CATEGORIES, STATUS_LABEL, STATUS_STYLE, TemplateCounts, TemplateStatus,
  fileUrl, listTemplateRequests, renderWithSamples, resolveTemplateDeletion, reviewTemplate,
} from "@/lib/templates";

const primaryBtn =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

type Filter = "ALL" | TemplateStatus | "DELETE_REQUESTED";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Saves a template's header image, so it can be uploaded to Meta with the
 * template. Storage sits on another origin, so when it refuses a cross-origin
 * read the image is opened instead and can be saved by hand.
 */
async function downloadHeaderImage(t: AdminTemplate) {
  const image = t.header.image;
  if (!image) return;
  const url = fileUrl(image);
  const name = image.name || `${t.name}${(image.mime || "").includes("png") ? ".png" : ".jpg"}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export default function AdminTemplates() {
  const [templates, setTemplates] = useState<AdminTemplate[]>([]);
  const [counts, setCounts] = useState<TemplateCounts>({ SUBMITTED: 0, IN_PROGRESS: 0, APPROVED: 0, REJECTED: 0, DELETE_REQUESTED: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<AdminTemplate | null>(null);
  const [note, setNote] = useState("");
  // The client asked us to take this one down; confirm once it is gone on Meta.
  const [deleting, setDeleting] = useState<AdminTemplate | null>(null);
  // The queue is a list of one-line requests; this is the one opened out.
  const [openId, setOpenId] = useState<string | null>(null);

  const load = () =>
    listTemplateRequests()
      .then(({ templates: rows, counts: c }) => { setTemplates(rows); setCounts(c); setLoadError(""); })
      .catch((e) => setLoadError(errorText(e)))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (filter === "DELETE_REQUESTED" && !t.delete_requested) return false;
      if (filter !== "ALL" && filter !== "DELETE_REQUESTED" && t.status !== filter) return false;
      if (!term) return true;
      return [t.name, t.body, t.client.name, t.client.slug].some((v) =>
        String(v || "").toLowerCase().includes(term)
      );
    });
  }, [templates, query, filter]);

  const apply = (updated: AdminTemplate) => {
    setTemplates((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
    setCounts((prev) => {
      const next = { ...prev };
      const old = templates.find((t) => t._id === updated._id);
      if (old && next[old.status] !== undefined) next[old.status] -= 1;
      if (next[updated.status] !== undefined) next[updated.status] += 1;
      if (old && old.delete_requested && !updated.delete_requested) next.DELETE_REQUESTED -= 1;
      if (old && !old.delete_requested && updated.delete_requested) next.DELETE_REQUESTED += 1;
      return next;
    });
  };

  const setStatus = async (t: AdminTemplate, status: TemplateStatus, reviewNote = "") => {
    setBusyId(t._id);
    try {
      apply(await reviewTemplate(t._id, status, reviewNote));
      toast.success(
        status === "IN_PROGRESS" ? `"${t.name}" marked in progress`
        : status === "APPROVED" ? `"${t.name}" approved`
        : `"${t.name}" sent back to ${t.client.name}`
      );
      setRejecting(null);
      setNote("");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  // Settles a removal request: approve once it is deleted on Meta, or decline.
  const settleDeletion = async (t: AdminTemplate, approve: boolean) => {
    setBusyId(t._id);
    try {
      const res = await resolveTemplateDeletion(t._id, approve);
      if (res.deleted) {
        setTemplates((prev) => prev.filter((x) => x._id !== t._id));
        setCounts((prev) => ({
          ...prev,
          DELETE_REQUESTED: Math.max(0, prev.DELETE_REQUESTED - 1),
          [t.status]: Math.max(0, prev[t.status] - 1),
        }));
        toast.success(`"${t.name}" deleted for ${t.client.name}`);
      } else if (res.template) {
        apply(res.template);
        toast.success(`"${t.name}" kept — the request is closed`);
      }
      setDeleting(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { value: Filter; label: string }[] = [
    { value: "ALL", label: `All (${templates.length})` },
    { value: "SUBMITTED", label: `New (${counts.SUBMITTED})` },
    { value: "IN_PROGRESS", label: `In progress (${counts.IN_PROGRESS})` },
    { value: "APPROVED", label: `Approved (${counts.APPROVED})` },
    { value: "REJECTED", label: `Needs changes (${counts.REJECTED})` },
    { value: "DELETE_REQUESTED", label: `Removal asked (${counts.DELETE_REQUESTED})` },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-5 px-4 pb-8 pt-4 md:px-8">
        <PageHeading
          title="Template verification"
          subtitle="Templates your clients submitted for WhatsApp approval."
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[16rem] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
              className="h-9 w-full rounded-lg border border-border bg-background pl-[50px] pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring"
              placeholder="Search by template or client…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg border border-border p-1">
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setFilter(t.value)}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  filter === t.value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-red-600">
            <AlertCircle className="h-4 w-4 shrink-0" /> {loadError}
          </p>
        )}

        {loading ? (
          <div className="py-16 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-16 text-center">
            <Clock className="mx-auto h-8 w-8 text-muted-foreground/50" />
            <p className="mt-3 text-sm font-medium">
              {templates.length === 0 ? "No templates submitted yet" : "Nothing matches this view"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              When a client creates a template in their panel, it arrives here for verification.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {rows.map((t) => {
              const busy = busyId === t._id;
              const open = openId === t._id;
              return (
                <div key={t._id}>
                  {/* One line per request — the whole row opens it. */}
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : t._id)}
                    aria-expanded={open}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50",
                      open && "bg-muted/40"
                    )}
                  >
                    <ChevronDown
                      className={cn("h-[15px] w-[15px] shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px] font-semibold">{t.name}</span>

                    <span className="hidden w-40 shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:flex">
                      <Building2 className="h-[13px] w-[13px] shrink-0" />
                      <span className="truncate font-medium text-foreground">{t.client.name}</span>
                    </span>

                    <span className="hidden w-20 shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground lg:block">
                      {CATEGORIES.find((c) => c.value === t.category)?.label}
                    </span>

                    <span className="hidden w-4 shrink-0 sm:block">
                      {t.header.format === "IMAGE" && (
                        <ImageIcon className="h-[13px] w-[13px] text-muted-foreground" />
                      )}
                    </span>

                    <span className="hidden w-[118px] shrink-0 md:block">
                      {t.delete_requested && (
                        <span className="inline-block whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                          Removal asked
                        </span>
                      )}
                    </span>

                    <span className="w-[124px] shrink-0 text-right">
                      <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", STATUS_STYLE[t.status])}>
                        {STATUS_LABEL[t.status]}
                      </span>
                    </span>

                    <span className="hidden w-14 shrink-0 text-right text-[11px] text-muted-foreground md:block">
                      {formatRelative(t.updatedAt)}
                    </span>
                  </button>

                  {open && (
                  <div className="grid gap-5 border-t border-border px-4 pb-4 pt-3 md:grid-cols-[minmax(0,1fr)_300px]">
                    {/* Details */}
                    <div className="min-w-0 space-y-3">

                      {t.delete_requested && (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                          <AlertCircle className="h-[15px] w-[15px] shrink-0" />
                          <span className="min-w-0 flex-1">
                            {t.client.name} asked us to remove this template
                            {t.delete_requested_at ? ` ${formatRelative(t.delete_requested_at)}` : ""}. Delete it on
                            Meta first, then confirm here.
                          </span>
                          <button
                            type="button"
                            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-red-600 px-2.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                            disabled={busy}
                            onClick={() => setDeleting(t)}
                          >
                            <Trash2 className="!h-[13px] !w-[13px]" /> Delete for good
                          </button>
                          <button
                            type="button"
                            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-amber-300 px-2.5 text-[11px] font-medium transition-colors hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:hover:bg-amber-900/40"
                            disabled={busy}
                            onClick={() => settleDeletion(t, false)}
                          >
                            <Undo2 className="!h-[13px] !w-[13px]" /> Keep it
                          </button>
                        </div>
                      )}

                      <dl className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                        <div className="flex gap-2">
                          <dt className="w-20 shrink-0 text-muted-foreground">Category</dt>
                          <dd className="font-medium">{CATEGORIES.find((c) => c.value === t.category)?.label}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="w-20 shrink-0 text-muted-foreground">Language</dt>
                          <dd className="font-medium">{t.language}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="w-20 shrink-0 text-muted-foreground">Header</dt>
                          <dd className="min-w-0 font-medium">
                            {t.header.format === "NONE" && "None"}
                            {t.header.format === "TEXT" && <span className="break-words">Text — {t.header.text}</span>}
                            {t.header.format === "IMAGE" && (t.header.image ? (
                              <button
                                type="button"
                                onClick={() => downloadHeaderImage(t)}
                                className="inline-flex items-center gap-1 text-left text-primary hover:underline"
                              >
                                <Download className="!h-[12px] !w-[12px] shrink-0" />
                                <span className="break-all">{t.header.image.name || "Download image"}</span>
                              </button>
                            ) : "Image")}
                          </dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="w-20 shrink-0 text-muted-foreground">Footer</dt>
                          <dd className="min-w-0 break-words font-medium">{t.footer || "—"}</dd>
                        </div>
                      </dl>

                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Body as written</p>
                        <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-2.5 font-sans text-xs">
                          {t.body}
                        </pre>
                      </div>

                      {(t.samples.body.length > 0 || t.samples.header.length > 0) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                          {t.header.format === "TEXT" && t.samples.header.map((v, i) => (
                            <span key={`h${i}`}>Header {`{{${i + 1}}}`} = <span className="text-foreground">{v}</span></span>
                          ))}
                          {t.samples.body.map((v, i) => (
                            <span key={`b${i}`}>{`{{${i + 1}}}`} = <span className="text-foreground">{v}</span></span>
                          ))}
                        </div>
                      )}

                      {t.buttons.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {t.buttons.map((b, i) => (
                            <span key={i} className="rounded-md border border-border px-2 py-0.5 text-[11px]">
                              {b.text}
                              <span className="ml-1 text-muted-foreground">
                                · {b.type === "URL" ? b.url : b.type === "PHONE_NUMBER" ? b.phone_number : "quick reply"}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      {t.review_note && (
                        <p className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                          Your note to the client: {t.review_note}
                        </p>
                      )}

                      {/* Review actions */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          className={outlineBtn}
                          disabled={busy || t.status === "IN_PROGRESS"}
                          onClick={() => setStatus(t, "IN_PROGRESS")}
                        >
                          {busy ? <Loader2 className="h-[15px] w-[15px] animate-spin" /> : <Play className="h-[15px] w-[15px]" />}
                          Mark in progress
                        </button>
                        <button
                          type="button"
                          className={primaryBtn}
                          disabled={busy || t.status === "APPROVED"}
                          onClick={() => setStatus(t, "APPROVED")}
                        >
                          <Check className="h-[15px] w-[15px]" /> Approve
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:pointer-events-none disabled:opacity-60 dark:border-red-900 dark:hover:bg-red-950/40"
                          disabled={busy}
                          onClick={() => { setRejecting(t); setNote(t.review_note || ""); }}
                        >
                          <X className="h-[15px] w-[15px]" /> Needs changes
                        </button>
                      </div>
                    </div>

                    {/* What the customer will see */}
                    <div className="md:border-l md:border-border md:pl-5">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        As the customer sees it
                      </p>
                      <WhatsAppPreview
                        headerFormat={t.header.format}
                        headerText={t.header.text}
                        headerSamples={t.samples.header}
                        headerImageUrl={t.header.image ? fileUrl(t.header.image) : null}
                        body={t.body}
                        bodySamples={t.samples.body}
                        footer={t.footer}
                        buttons={t.buttons}
                      />
                      <p className="mt-1 text-center text-[10px] text-muted-foreground">
                        {renderWithSamples(t.body, t.samples.body).length} characters
                      </p>

                      {t.header.format === "IMAGE" && t.header.image && (
                        <button
                          type="button"
                          onClick={() => downloadHeaderImage(t)}
                          className="mt-2 inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-lg border border-border text-[11px] font-medium transition-colors hover:bg-muted"
                        >
                          <Download className="!h-[13px] !w-[13px]" />
                          Download image
                          <span className="text-muted-foreground">({fileSize(t.header.image.size)})</span>
                        </button>
                      )}
                    </div>
                  </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Send back with a reason */}
      <Dialog open={!!rejecting} onOpenChange={(open) => { if (!open && !busyId) { setRejecting(null); setNote(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">Send back for changes</DialogTitle>
            <DialogDescription>
              <span className="font-mono">{rejecting?.name}</span> — {rejecting?.client.name} will see your note in
              their Template panel.
            </DialogDescription>
          </DialogHeader>

          <textarea
            className="min-h-[90px] w-full rounded-lg border border-border bg-background p-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring"
            placeholder="e.g. Meta rejects promotional wording in a Utility template — change the category or soften the offer line."
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />

          <DialogFooter>
            <button
              type="button"
              className={outlineBtn}
              onClick={() => { setRejecting(null); setNote(""); }}
              disabled={!!busyId}
            >
              Cancel
            </button>
            <button
              type="button"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              disabled={!!busyId || !note.trim()}
              onClick={() => rejecting && setStatus(rejecting, "REJECTED", note.trim())}
            >
              {busyId ? <Loader2 className="h-[15px] w-[15px] animate-spin" /> : <X className="h-[15px] w-[15px]" />}
              Send back
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm a removal — this one cannot be undone. */}
      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open && !busyId) setDeleting(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">Delete this template for good?</DialogTitle>
            <DialogDescription>
              <span className="font-mono">{deleting?.name}</span> is removed from FlintBox for {deleting?.client.name}
              {" "}and cannot be brought back.
            </DialogDescription>
          </DialogHeader>

          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertCircle className="mt-px h-4 w-4 shrink-0" />
            <span>Delete it in Meta's template manager first — this only clears our side.</span>
          </p>

          <DialogFooter>
            <button type="button" className={outlineBtn} onClick={() => setDeleting(null)} disabled={!!busyId}>
              Cancel
            </button>
            <button
              type="button"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              disabled={!!busyId}
              onClick={() => deleting && settleDeletion(deleting, true)}
            >
              {busyId ? <Loader2 className="h-[15px] w-[15px] animate-spin" /> : <Trash2 className="!h-[15px] !w-[15px]" />}
              Delete it
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
