import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Eye, LayoutTemplate, Loader2, Search, Trash2 } from "lucide-react";
import { PenNoteIcon } from "@/components/icons/PenNoteIcon";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import TemplateBuilder from "@/components/templates/TemplateBuilder";
import TemplateBroadcast from "@/components/templates/TemplateBroadcast";
import WhatsAppPreview from "@/components/templates/WhatsAppPreview";
import { PageHeading } from "@/components/layout/PageHeading";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import {
  CATEGORIES, MessageTemplate, STATUS_LABEL, STATUS_STYLE,
  fileUrl, listTemplates, renderWithSamples, requestTemplateDeletion,
} from "@/lib/templates";

const primaryBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90";
const outlineBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export default function Templates() {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");

  const [builder, setBuilder] = useState<{ key: number; template: MessageTemplate | null } | null>(null);
  const [removing, setRemoving] = useState<MessageTemplate | null>(null);
  // Read-only look at everything a template holds, with the WhatsApp preview.
  const [viewing, setViewing] = useState<MessageTemplate | null>(null);
  // Shown right after a save: every template is reviewed before it can be sent,
  // and an edit goes back through the same queue.
  const [justSaved, setJustSaved] = useState<{ template: MessageTemplate; edited: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    listTemplates()
      .then((rows) => { setTemplates(rows); setLoadError(""); })
      .catch((e) => setLoadError(errorText(e)))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return templates;
    return templates.filter((t) =>
      [t.name, t.body, t.header.text, t.footer].some((v) => String(v || "").toLowerCase().includes(term))
    );
  }, [templates, query]);

  const upsert = (t: MessageTemplate) =>
    setTemplates((prev) => {
      const exists = prev.some((x) => x._id === t._id);
      return exists ? prev.map((x) => (x._id === t._id ? t : x)) : [t, ...prev];
    });

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      upsert(await requestTemplateDeletion(removing._id));
      toast.success(`We will remove "${removing.name}" from WhatsApp`);
      setRemoving(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-5 px-4 pb-8 pt-4 md:px-8">
        <PageHeading
          title="Template"
          subtitle="WhatsApp message templates, built the way Meta expects them."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[16rem] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
              className="h-9 w-full rounded-lg border border-border bg-background pl-[50px] pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring"
              placeholder="Search templates…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={primaryBtn}
            onClick={() => setBuilder({ key: Date.now(), template: null })}
          >
            <PenNoteIcon className="!h-[17px] !w-[17px]" /> Create template
          </button>
        </div>

        {loadError && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-red-600">
            <AlertCircle className="h-4 w-4 shrink-0" /> {loadError}
          </p>
        )}

        {loading ? (
          <div className="py-16 text-center text-muted-foreground">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-16 text-center">
            <LayoutTemplate className="mx-auto h-8 w-8 text-muted-foreground/50" />
            <p className="mt-3 text-sm font-medium">
              {templates.length === 0 ? "No templates yet" : "No templates match your search"}
            </p>
            {templates.length === 0 && (
              <>
                <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                  Build a message once, with an image and {"{{1}}"} placeholders for the details that change.
                </p>
                <button
                  type="button"
                  className={cn(primaryBtn, "mt-4")}
                  onClick={() => setBuilder({ key: Date.now(), template: null })}
                >
                  <PenNoteIcon className="!h-[17px] !w-[17px]" /> Create template
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 items-start">
            {rows.map((t) => (
              <div
                key={t._id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
              >
                {t.header.format === "IMAGE" && t.header.image && (
                  <div className="h-[64px] w-full bg-muted">
                    <img src={fileUrl(t.header.image)} alt="" className="h-full w-full object-cover" />
                  </div>
                )}

                <div className="flex flex-1 flex-col gap-1 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-mono text-xs font-semibold" title={t.name}>{t.name}</p>
                    <span className={cn("shrink-0 rounded-full border px-1.5 py-px text-[9px] font-semibold", STATUS_STYLE[t.status])}>
                      {STATUS_LABEL[t.status]}
                    </span>
                  </div>

                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                    {CATEGORIES.find((c) => c.value === t.category)?.label} · {t.language}
                  </p>

                  {t.header.format === "TEXT" && t.header.text && (
                    <p className="line-clamp-1 text-[11px] font-semibold">{renderWithSamples(t.header.text, t.samples.header)}</p>
                  )}

                  <p className="line-clamp-2 whitespace-pre-wrap text-[11px] leading-snug text-muted-foreground">
                    {renderWithSamples(t.body, t.samples.body)}
                  </p>

                  {t.review_note && (
                    <p
                      className={cn(
                        "line-clamp-2 rounded-md border px-1.5 py-1 text-[10px] leading-snug",
                        t.status === "REJECTED"
                          ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
                          : "border-border bg-muted/40 text-muted-foreground"
                      )}
                    >
                      {t.review_note}
                    </p>
                  )}

                  <p className="mt-auto pt-1 text-[9px] text-muted-foreground">
                    {t.buttons.length > 0 && `${t.buttons.length} button${t.buttons.length > 1 ? "s" : ""} · `}
                    Updated {formatRelative(t.updatedAt)}
                  </p>
                </div>

                <div className="flex items-center gap-1 border-t border-border p-1.5">
                  <button
                    type="button"
                    onClick={() => setViewing(t)}
                    className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded-md border border-border text-[10px] font-medium transition-colors hover:bg-muted"
                  >
                    <Eye className="!h-[12px] !w-[12px]" /> View
                  </button>

                  {/* Editing re-opens verification, which the builder spells out. */}
                  {!t.delete_requested && (
                    <button
                      type="button"
                      onClick={() => setBuilder({ key: Date.now(), template: t })}
                      className="inline-flex h-6 flex-1 items-center justify-center gap-1 rounded-md border border-border text-[10px] font-medium transition-colors hover:bg-muted"
                    >
                      <SquarePenIcon className="!h-[12px] !w-[12px]" /> Edit
                    </button>
                  )}

                  {t.delete_requested ? (
                    <p className="px-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                      Removal requested
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRemoving(t)}
                      aria-label={`Ask us to remove ${t.name}`}
                      title="Ask us to remove this template"
                      className="inline-flex h-6 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="!h-[12px] !w-[12px]" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Sending a verified template to several people at once. */}
        {!loading && <TemplateBroadcast templates={templates} />}
      </div>

      {builder && (
        <TemplateBuilder
          key={builder.key}
          template={builder.template}
          onClose={() => setBuilder(null)}
          onSaved={(t) => { upsert(t); setJustSaved({ template: t, edited: !!builder.template }); }}
        />
      )}

      {/* Post-submit notice */}
      <Dialog open={!!justSaved} onOpenChange={(open) => { if (!open) setJustSaved(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">
              {justSaved?.edited ? "Changes sent for verification" : "Template submitted"}
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono">{justSaved?.template.name}</span>{" "}
              {justSaved?.edited
                ? "has been saved and sent to our team as a fresh verification request."
                : "has been saved and sent for review."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertCircle className="mt-px h-4 w-4 shrink-0" />
            <span>
              {justSaved?.edited
                ? "An edited template is verified again from scratch: the request is now with the FlintBox team, who check it against Meta's guidelines and may ask you to change the wording, buttons or category. It usually takes a few minutes, but can take up to 24 hours."
                : "The template text may need some changes to meet Meta's verification guidelines. Meta checks every WhatsApp template before it can be sent, so the wording, buttons or category may have to be adjusted before it is approved. Review usually takes a few minutes, but can take up to 24 hours."}
            </span>
          </div>

          <DialogFooter>
            <button type="button" className={primaryBtn} onClick={() => setJustSaved(null)}>Got it</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Read-only view of a template */}
      <Dialog open={!!viewing} onOpenChange={(open) => { if (!open) setViewing(null); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 pr-[56px]">
              <span className="font-mono text-base">{viewing?.name}</span>
              {viewing && (
                <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-semibold", STATUS_STYLE[viewing.status])}>
                  {STATUS_LABEL[viewing.status]}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              {viewing && `Created ${formatRelative(viewing.createdAt)} · updated ${formatRelative(viewing.updatedAt)}`}
            </DialogDescription>
          </DialogHeader>

          {viewing && (
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-3">
                <dl className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted-foreground">Category</dt>
                    <dd className="font-medium">{CATEGORIES.find((c) => c.value === viewing.category)?.label}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted-foreground">Language</dt>
                    <dd className="font-medium">{viewing.language}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted-foreground">Header</dt>
                    <dd className="min-w-0 font-medium">
                      {viewing.header.format === "NONE" && "None"}
                      {viewing.header.format === "TEXT" && <span className="break-words">Text — {viewing.header.text}</span>}
                      {viewing.header.format === "IMAGE" && (viewing.header.image ? (
                        <a href={fileUrl(viewing.header.image)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                          {viewing.header.image.name || "Open image"}
                        </a>
                      ) : "Image")}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted-foreground">Footer</dt>
                    <dd className="min-w-0 break-words font-medium">{viewing.footer || "—"}</dd>
                  </div>
                </dl>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Body as written</p>
                  <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-2.5 font-sans text-xs">
                    {viewing.body}
                  </pre>
                </div>

                {(viewing.samples.body.length > 0 || viewing.samples.header.length > 0) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    {viewing.header.format === "TEXT" && viewing.samples.header.map((v, i) => (
                      <span key={`h${i}`}>Header {`{{${i + 1}}}`} = <span className="text-foreground">{v}</span></span>
                    ))}
                    {viewing.samples.body.map((v, i) => (
                      <span key={`b${i}`}>{`{{${i + 1}}}`} = <span className="text-foreground">{v}</span></span>
                    ))}
                  </div>
                )}

                {viewing.buttons.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {viewing.buttons.map((b, i) => (
                      <span key={i} className="rounded-md border border-border px-2 py-0.5 text-[11px]">
                        {b.text}
                        <span className="ml-1 text-muted-foreground">
                          · {b.type === "URL" ? b.url : b.type === "PHONE_NUMBER" ? b.phone_number : "quick reply"}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {viewing.review_note && (
                  <p
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 text-[11px]",
                      viewing.status === "REJECTED"
                        ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
                        : "border-border bg-muted/40 text-muted-foreground"
                    )}
                  >
                    {viewing.review_note}
                  </p>
                )}

                {viewing.delete_requested && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    You asked us to remove this template. It stays here until our team has taken it off WhatsApp.
                  </p>
                )}
              </div>

              <div className="md:border-l md:border-border md:pl-5">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  As the customer sees it
                </p>
                <WhatsAppPreview
                  headerFormat={viewing.header.format}
                  headerText={viewing.header.text}
                  headerSamples={viewing.samples.header}
                  headerImageUrl={viewing.header.image ? fileUrl(viewing.header.image) : null}
                  body={viewing.body}
                  bodySamples={viewing.samples.body}
                  footer={viewing.footer}
                  buttons={viewing.buttons}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            {viewing && !viewing.delete_requested && (
              <button
                type="button"
                className={outlineBtn}
                onClick={() => {
                  const t = viewing;
                  setViewing(null);
                  setBuilder({ key: Date.now(), template: t });
                }}
              >
                <SquarePenIcon className="!h-[15px] !w-[15px]" /> Edit
              </button>
            )}
            <button type="button" className={primaryBtn} onClick={() => setViewing(null)}>Close</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(open) => { if (!open && !busy) setRemoving(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">Ask us to remove this template?</DialogTitle>
            <DialogDescription>
              Our team deletes <span className="font-mono">{removing?.name}</span> from WhatsApp first, so it will
              stay here until that is done. Messages already sent are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className={outlineBtn} onClick={() => setRemoving(null)} disabled={busy}>No</button>
            <button
              type="button"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              onClick={confirmRemove}
              disabled={busy}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-[15px] w-[15px]" />} Yes, remove it
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
