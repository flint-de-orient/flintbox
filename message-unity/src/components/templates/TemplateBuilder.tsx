import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileUploadIcon } from "@/components/icons/FileUploadIcon";
import WhatsAppPreview from "@/components/templates/WhatsAppPreview";
import { cn } from "@/lib/utils";
import {
  ButtonType, CATEGORIES, HeaderFormat, LANGUAGES, LIMITS, MessageTemplate, NAME_RE, TemplateButton,
  TemplateCategory, checkTemplateText, createTemplate, fileUrl, updateTemplate, variableCount,
} from "@/lib/templates";

const fieldCls =
  "h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring disabled:opacity-60";
const labelCls = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";
const primaryBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const HEADER_OPTIONS: { value: HeaderFormat; label: string }[] = [
  { value: "NONE", label: "None" },
  { value: "TEXT", label: "Text" },
  { value: "IMAGE", label: "Image" },
];

const BUTTON_OPTIONS: { value: ButtonType; label: string }[] = [
  { value: "QUICK_REPLY", label: "Quick reply" },
  { value: "URL", label: "Visit website" },
  { value: "PHONE_NUMBER", label: "Call phone number" },
];

const emptyButton = (type: ButtonType = "QUICK_REPLY"): TemplateButton => ({
  type, text: "", url: "", phone_number: "",
});

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

interface Props {
  /** null → create a new template. */
  template: MessageTemplate | null;
  onClose: () => void;
  onSaved: (template: MessageTemplate) => void;
}

export default function TemplateBuilder({ template, onClose, onSaved }: Props) {
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState<TemplateCategory>(template?.category ?? "MARKETING");
  const [language, setLanguage] = useState(template?.language ?? "en");

  const [headerFormat, setHeaderFormat] = useState<HeaderFormat>(template?.header.format ?? "NONE");
  const [headerText, setHeaderText] = useState(template?.header.text ?? "");
  const [headerSamples, setHeaderSamples] = useState<string[]>(template?.samples.header ?? []);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [storedImage, setStoredImage] = useState(template?.header.image ?? null);

  const [body, setBody] = useState(template?.body ?? "");
  const [bodySamples, setBodySamples] = useState<string[]>(template?.samples.body ?? []);
  const [footer, setFooter] = useState(template?.footer ?? "");
  const [buttons, setButtons] = useState<TemplateButton[]>(template?.buttons ?? []);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const bodyVars = variableCount(body);
  const headerVars = headerFormat === "TEXT" ? variableCount(headerText) : 0;

  // Local preview for a newly picked image.
  const pickedUrl = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile]);
  useEffect(() => () => { if (pickedUrl) URL.revokeObjectURL(pickedUrl); }, [pickedUrl]);
  const previewImage = pickedUrl || (storedImage ? fileUrl(storedImage) : null);

  // Live warnings, the same rules Meta applies on submission.
  const bodyWarning = checkTemplateText(body, "Message body", { allowStartEnd: false });
  const headerWarning = headerFormat === "TEXT" ? checkTemplateText(headerText, "Header") : null;

  const setSample = (list: string[], set: (v: string[]) => void, i: number, value: string) => {
    const next = [...list];
    next[i] = value;
    set(next);
  };

  /** Insert the next free variable where the cursor sits. */
  const addVariable = () => {
    const token = `{{${bodyVars + 1}}}`;
    const el = bodyRef.current;
    if (!el) return setBody((b) => `${b}${token}`);
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const pickImage = (file: File) => {
    if (!["image/jpeg", "image/png"].includes(file.type)) return toast.error("The header image must be a JPG or PNG");
    if (file.size > LIMITS.imageBytes) return toast.error("The header image must be 5 MB or smaller");
    setImageFile(file);
  };

  const updateButton = (i: number, patch: Partial<TemplateButton>) =>
    setButtons((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  const save = async () => {
    setError("");
    const clean = name.trim().toLowerCase();
    if (!clean) return setError("The template needs a name.");
    if (!NAME_RE.test(clean)) return setError("The name can only use lowercase letters, numbers and underscores.");
    if (!body.trim()) return setError("The message body cannot be empty.");
    if (bodyWarning) return setError(bodyWarning);
    if (headerWarning) return setError(headerWarning);
    if (headerFormat === "TEXT" && !headerText.trim()) return setError("The header text cannot be empty.");
    if (headerFormat === "TEXT" && headerVars > 1) return setError("A text header can hold only one variable, {{1}}.");
    if (headerFormat === "IMAGE" && !imageFile && !storedImage) return setError("Upload an image for the header.");
    for (let i = 0; i < bodyVars; i++) {
      if (!bodySamples[i]?.trim()) return setError(`Add an example value for {{${i + 1}}} in the body.`);
    }
    for (let i = 0; i < headerVars; i++) {
      if (!headerSamples[i]?.trim()) return setError(`Add an example value for {{${i + 1}}} in the header.`);
    }
    for (const [i, b] of buttons.entries()) {
      if (!b.text.trim()) return setError(`Button ${i + 1} needs a label.`);
      if (b.type === "URL" && !/^https?:\/\/\S+$/i.test(b.url.trim()))
        return setError(`Button ${i + 1}: enter a full link starting with http:// or https://`);
      if (b.type === "PHONE_NUMBER" && !/^\+?\d{8,15}$/.test(b.phone_number.replace(/[\s-]/g, "")))
        return setError(`Button ${i + 1}: enter a valid phone number.`);
    }

    const form = new FormData();
    form.append("name", clean);
    form.append("category", category);
    form.append("language", language);
    form.append("header_format", headerFormat);
    if (headerFormat === "TEXT") form.append("header_text", headerText.trim());
    form.append("body", body.trim());
    form.append("footer", footer.trim());
    form.append("buttons", JSON.stringify(buttons));
    form.append("body_samples", JSON.stringify(bodySamples.slice(0, bodyVars)));
    form.append("header_samples", JSON.stringify(headerSamples.slice(0, headerVars)));
    if (imageFile) form.append("header_image", imageFile);

    setSaving(true);
    try {
      const saved = template ? await updateTemplate(template._id, form) : await createTemplate(form);
      toast.success(template ? "Template saved" : `Template "${saved.name}" created`);
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const sampleInputs = (count: number, list: string[], set: (v: string[]) => void, what: string) =>
    count > 0 && (
      <div className="rounded-lg border border-border bg-muted/30 p-2.5">
        <p className="mb-1.5 text-[11px] text-muted-foreground">
          Example values — WhatsApp shows these in the preview, and Meta asks for them on submission.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="w-10 shrink-0 font-mono text-[11px] text-muted-foreground">{`{{${i + 1}}}`}</span>
              <input
                className={cn(fieldCls, "h-8")}
                placeholder={i === 0 ? "e.g. Rahul" : "example"}
                value={list[i] ?? ""}
                disabled={saving}
                onChange={(e) => setSample(list, set, i, e.target.value)}
                aria-label={`Example value for ${what} variable ${i + 1}`}
              />
            </div>
          ))}
        </div>
      </div>
    );

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="flex max-h-[94vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="space-y-1 border-b border-border px-6 pb-3 pt-5 text-left">
          <DialogTitle className="pr-8 text-lg">
            {template ? `Edit ${template.name}` : "New message template"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Built the way Meta's template manager expects, so it can be submitted for approval as-is.
          </DialogDescription>

          {/* An edit is a fresh submission, so say so before they change anything. */}
          {template && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertCircle className="mt-px h-[14px] w-[14px] shrink-0" />
              <span>
                Saving sends this template to the FlintBox team for verification again, and it goes back to
                waiting until that is done — usually a few minutes, but it can take up to 24 hours. The
                template stays usable in its current form in the meantime.
              </span>
            </p>
          )}
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-6 md:grid-cols-[minmax(0,1fr)_300px]">
          {/* ── Form ── */}
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className={labelCls} htmlFor="tpl-name">Name *</label>
                <input
                  id="tpl-name"
                  className={cn(fieldCls, "font-mono")}
                  placeholder="site_visit_reminder"
                  maxLength={LIMITS.name}
                  value={name}
                  disabled={saving}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"))}
                  autoFocus={!template}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="tpl-category">Category</label>
                <select
                  id="tpl-category"
                  className={fieldCls}
                  value={category}
                  disabled={saving}
                  onChange={(e) => setCategory(e.target.value as TemplateCategory)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {CATEGORIES.find((c) => c.value === category)?.hint}
                </p>
              </div>
              <div>
                <label className={labelCls} htmlFor="tpl-language">Language</label>
                <select
                  id="tpl-language"
                  className={fieldCls}
                  value={language}
                  disabled={saving}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Header */}
            <div className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className={cn(labelCls, "mb-0")}>Header · optional</span>
                <div className="flex gap-1">
                  {HEADER_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      disabled={saving}
                      onClick={() => setHeaderFormat(o.value)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        headerFormat === o.value
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              {headerFormat === "TEXT" && (
                <div className="space-y-2">
                  <input
                    className={fieldCls}
                    placeholder="e.g. Your site visit is confirmed"
                    maxLength={LIMITS.headerText}
                    value={headerText}
                    disabled={saving}
                    onChange={(e) => setHeaderText(e.target.value)}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    {LIMITS.headerText - headerText.length} characters left · one variable allowed
                  </p>
                  {sampleInputs(headerVars, headerSamples, setHeaderSamples, "header")}
                </div>
              )}

              {headerFormat === "IMAGE" && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className={cn(outlineBtn, saving ? "pointer-events-none opacity-60" : "cursor-pointer")}>
                    <FileUploadIcon className="h-[17px] w-[17px]" />
                    {previewImage ? "Choose another image" : "Upload image"}
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png"
                      disabled={saving}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) pickImage(f);
                      }}
                    />
                  </label>
                  {previewImage && (
                    <>
                      <img src={previewImage} alt="" className="h-11 w-16 rounded-md border border-border object-cover" />
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-red-600"
                        disabled={saving}
                        onClick={() => { setImageFile(null); setStoredImage(null); }}
                      >
                        <X className="h-3.5 w-3.5" /> Remove
                      </button>
                    </>
                  )}
                  <span className="text-[10px] text-muted-foreground">JPG or PNG · max 5 MB</span>
                </div>
              )}
            </div>

            {/* Body */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className={cn(labelCls, "mb-0")} htmlFor="tpl-body">Message body *</label>
                <button
                  type="button"
                  onClick={addVariable}
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-muted"
                >
                  <Plus className="h-3 w-3" /> Add variable {`{{${bodyVars + 1}}}`}
                </button>
              </div>
              <textarea
                id="tpl-body"
                ref={bodyRef}
                className={cn(fieldCls, "h-auto min-h-[120px] resize-y py-2 leading-relaxed")}
                placeholder="Hi {{1}}, your site visit at {{2}} is confirmed. See you soon!"
                maxLength={LIMITS.body}
                value={body}
                disabled={saving}
                onChange={(e) => setBody(e.target.value)}
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                {LIMITS.body - body.length} characters left · use {"{{1}}"}, {"{{2}}"} for details that change
              </p>
              {bodyWarning && (
                <p className="mt-1 flex items-start gap-1 text-[11px] font-medium text-amber-600">
                  <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" /> {bodyWarning}
                </p>
              )}
              <div className="mt-2">{sampleInputs(bodyVars, bodySamples, setBodySamples, "body")}</div>
            </div>

            {/* Footer */}
            <div>
              <label className={labelCls} htmlFor="tpl-footer">Footer · optional</label>
              <input
                id="tpl-footer"
                className={fieldCls}
                placeholder="e.g. Reply STOP to opt out"
                maxLength={LIMITS.footer}
                value={footer}
                disabled={saving}
                onChange={(e) => setFooter(e.target.value)}
              />
              <p className="mt-1 text-[10px] text-muted-foreground">{LIMITS.footer - footer.length} characters left</p>
            </div>

            {/* Buttons */}
            <div className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className={cn(labelCls, "mb-0")}>Buttons · optional</span>
                <button
                  type="button"
                  disabled={saving || buttons.length >= LIMITS.buttons}
                  onClick={() => setButtons((prev) => [...prev, emptyButton()])}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-medium transition-colors hover:bg-muted disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" /> Add button
                </button>
              </div>

              {buttons.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Up to {LIMITS.buttons}: quick replies, a link, or a call button.
                </p>
              ) : (
                <div className="space-y-2">
                  {buttons.map((b, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_auto]">
                      <select
                        className={cn(fieldCls, "h-8")}
                        value={b.type}
                        disabled={saving}
                        onChange={(e) => updateButton(i, { type: e.target.value as ButtonType })}
                        aria-label={`Button ${i + 1} type`}
                      >
                        {BUTTON_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          className={cn(fieldCls, "h-8")}
                          placeholder="Button label"
                          maxLength={LIMITS.buttonText}
                          value={b.text}
                          disabled={saving}
                          onChange={(e) => updateButton(i, { text: e.target.value })}
                          aria-label={`Button ${i + 1} label`}
                        />
                        {b.type === "URL" && (
                          <input
                            className={cn(fieldCls, "h-8")}
                            placeholder="https://example.com"
                            value={b.url}
                            disabled={saving}
                            onChange={(e) => updateButton(i, { url: e.target.value })}
                            aria-label={`Button ${i + 1} link`}
                          />
                        )}
                        {b.type === "PHONE_NUMBER" && (
                          <input
                            className={cn(fieldCls, "h-8")}
                            placeholder="+91 98765 43210"
                            value={b.phone_number}
                            disabled={saving}
                            onChange={(e) => updateButton(i, { phone_number: e.target.value })}
                            aria-label={`Button ${i + 1} phone number`}
                          />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setButtons((prev) => prev.filter((_, j) => j !== i))}
                        disabled={saving}
                        aria-label={`Remove button ${i + 1}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-[15px] w-[15px]" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p className="flex items-start gap-1.5 text-xs font-medium text-red-600" role="alert">
                <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" /> {error}
              </p>
            )}
          </div>

          {/* ── Live preview ── */}
          <div className="md:sticky md:top-0 md:self-start">
            <p className={labelCls}>Preview</p>
            <WhatsAppPreview
              headerFormat={headerFormat}
              headerText={headerText}
              headerSamples={headerSamples}
              headerImageUrl={previewImage}
              body={body}
              bodySamples={bodySamples}
              footer={footer}
              buttons={buttons}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-3">
          <button type="button" className={outlineBtn} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className={primaryBtn} onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {saving ? "Saving…" : template ? "Save template" : "Create template"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
