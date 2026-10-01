// WhatsApp message templates (backend: /templates, stored in the `templates`
// collection). The shape follows Meta's template manager: an optional header, a
// body with {{1}}-style variables, an optional footer, and up to three buttons.

const API = "/api-backend";

export type TemplateCategory = "MARKETING" | "UTILITY" | "AUTHENTICATION";
export type HeaderFormat = "NONE" | "TEXT" | "IMAGE";
export type ButtonType = "QUICK_REPLY" | "URL" | "PHONE_NUMBER";
export type TemplateStatus = "SUBMITTED" | "IN_PROGRESS" | "APPROVED" | "REJECTED";

export interface TemplateFile {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface TemplateButton {
  type: ButtonType;
  text: string;
  url: string;
  phone_number: string;
}

export interface MessageTemplate {
  _id: string;
  name: string;
  category: TemplateCategory;
  language: string;
  header: { format: HeaderFormat; text: string; image: TemplateFile | null };
  body: string;
  footer: string;
  buttons: TemplateButton[];
  samples: { header: string[]; body: string[] };
  status: TemplateStatus;
  /** What the FlintBox team said when they reviewed it. */
  review_note: string;
  reviewed_at: string | null;
  /** The client has asked us to take this template down (also on Meta). */
  delete_requested: boolean;
  delete_requested_at: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A template as the platform panel sees it: the same fields plus its client. */
export interface AdminTemplate extends MessageTemplate {
  client: { tenant_id: string; name: string; slug: string; category: string };
  reviewed_by: string;
}

export interface TemplateCounts {
  SUBMITTED: number;
  IN_PROGRESS: number;
  APPROVED: number;
  REJECTED: number;
  DELETE_REQUESTED: number;
}

export const CATEGORIES: { value: TemplateCategory; label: string; hint: string }[] = [
  { value: "MARKETING", label: "Marketing", hint: "Offers, launches, invitations" },
  { value: "UTILITY", label: "Utility", hint: "Order, booking and account updates" },
  { value: "AUTHENTICATION", label: "Authentication", hint: "One-time passcodes" },
];

export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "en_US", label: "English (US)" },
  { value: "en_GB", label: "English (UK)" },
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ta", label: "Tamil" },
  { value: "te", label: "Telugu" },
  { value: "mr", label: "Marathi" },
  { value: "gu", label: "Gujarati" },
];

export const STATUS_LABEL: Record<TemplateStatus, string> = {
  SUBMITTED: "Waiting for review",
  IN_PROGRESS: "In progress",
  APPROVED: "Approved",
  REJECTED: "Needs changes",
};

/** Shared badge styling, so the client panel and the admin panel agree. */
export const STATUS_STYLE: Record<TemplateStatus, string> = {
  SUBMITTED: "border-border bg-muted/40 text-muted-foreground",
  IN_PROGRESS: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300",
  APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
  REJECTED: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
};

// Meta's own limits, so a template that passes here passes there.
export const LIMITS = {
  name: 60,
  headerText: 60,
  body: 1024,
  footer: 60,
  buttonText: 25,
  buttons: 3,
  imageBytes: 5 * 1024 * 1024,
};

export const NAME_RE = /^[a-z0-9_]+$/;

/** Variable numbers used in a piece of text, in order of appearance. */
export function variablesIn(value: string): number[] {
  const found: number[] = [];
  const re = /\{\{\s*(\d+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value || ""))) found.push(Number(m[1]));
  return found;
}

/** How many variables a piece of text needs samples for: the highest number used. */
export const variableCount = (value: string) => {
  const used = variablesIn(value);
  return used.length ? Math.max(...used) : 0;
};

/** Swap {{1}}, {{2}} … for their sample values, for the preview. */
export function renderWithSamples(value: string, samples: string[]): string {
  return (value || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (whole, n) => {
    const sample = samples[Number(n) - 1];
    return sample && sample.trim() ? sample : whole;
  });
}

/**
 * The same rules Meta applies, checked as you type so problems show up here
 * rather than after a rejected submission.
 */
export function checkTemplateText(
  value: string,
  label: string,
  { allowStartEnd = true }: { allowStartEnd?: boolean } = {}
): string | null {
  const used = variablesIn(value);
  if (!used.length) return null;

  const highest = Math.max(...used);
  const missing: string[] = [];
  for (let i = 1; i <= highest; i++) if (!used.includes(i)) missing.push(`{{${i}}}`);
  if (missing.length)
    return `${label}: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} missing — variables must run from {{1}} with no gaps.`;

  if (/\}\}\s*\{\{/.test(value)) return `${label}: put some text between two variables.`;
  if (!allowStartEnd) {
    const trimmed = value.trim();
    if (/^\{\{\s*\d+\s*\}\}/.test(trimmed)) return `${label} cannot start with a variable.`;
    if (/\{\{\s*\d+\s*\}\}$/.test(trimmed)) return `${label} cannot end with a variable.`;
  }
  return null;
}

export const fileUrl = (f: TemplateFile) => (f.url.startsWith("http") ? f.url : `${API}${f.url}`);

// ── API ──────────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error || `Request failed (${res.status})`, res.status);
  return body as T;
}

export const listTemplates = () =>
  call<{ templates: MessageTemplate[] }>("/templates").then((b) =>
    Array.isArray(b?.templates) ? b.templates : []
  );

export const createTemplate = (form: FormData) =>
  call<{ template: MessageTemplate }>("/templates", { method: "POST", body: form }).then((b) => b.template);

export const updateTemplate = (id: string, form: FormData) =>
  call<{ template: MessageTemplate }>(`/templates/${id}`, { method: "PATCH", body: form }).then((b) => b.template);

/**
 * Asks the FlintBox team to take a template down. It is not deleted here: an
 * approved template also lives on Meta, so the team removes it there first.
 */
export const requestTemplateDeletion = (id: string) =>
  call<{ template: MessageTemplate }>(`/templates/${id}`, { method: "DELETE" }).then((b) => b.template);

// ── Platform panel ───────────────────────────────────────────────────────────
// Cross-client; the server allows these only for the FlintBox admin account.

export const listTemplateRequests = () =>
  call<{ templates: AdminTemplate[]; counts: TemplateCounts }>("/admin/templates").then((b) => ({
    templates: Array.isArray(b?.templates) ? b.templates : [],
    counts: b?.counts ?? { SUBMITTED: 0, IN_PROGRESS: 0, APPROVED: 0, REJECTED: 0, DELETE_REQUESTED: 0 },
  }));

export const reviewTemplate = (id: string, status: TemplateStatus, review_note = "") =>
  call<{ template: AdminTemplate }>(`/admin/templates/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, review_note }),
  }).then((b) => b.template);

/**
 * Settles a client's removal request: approve once the template has been
 * deleted on Meta, or decline to keep it and drop the request.
 */
export const resolveTemplateDeletion = (id: string, approve: boolean) =>
  call<{ deleted?: boolean; template?: AdminTemplate }>(`/admin/templates/${id}/deletion`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve }),
  });
