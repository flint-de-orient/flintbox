// Real-estate projects a client adds from the Listings page (backend: /projects,
// stored in the `projects` collection with their units embedded).

const API = "/api-backend";

export interface ProjectFile {
  url: string;  // https://<r2-domain>/projects/... , or /uploads/projects/... on disk
  name: string; // original filename
  mime: string;
  size: number; // bytes
}

export type UnitStatus = "available" | "sold";

export interface ProjectUnit {
  _id: string;
  unit_no: string;
  block: string;
  floor: number | null;
  type: string;
  carpet_area: number | null;  // sq.ft
  builtup_area: number | null; // sq.ft
  plot_area: string;
  facing: string;
  price: number | null;        // ₹
  status: UnitStatus;
}

export interface Project {
  _id: string;
  project_id: string; // "PRJ-7K3F9Q2M"
  name: string;
  rera_number: string;
  images: ProjectFile[];
  floor_plan: ProjectFile | null;
  structural_design: ProjectFile | null;
  brochure: ProjectFile | null;
  units: ProjectUnit[];
  unit_count: number;
  sold_count: number;
  createdAt: string;
  updatedAt: string;
}

export const UNIT_FIELDS = [
  "unit_no", "block", "floor", "type", "carpet_area",
  "builtup_area", "plot_area", "facing", "price", "status",
] as const;
export type UnitField = (typeof UNIT_FIELDS)[number];

// Form state for one unit. Everything is a string while typing; the server
// parses numbers (commas allowed) and turns "" into null.
export type UnitDraft = Record<UnitField, string>;

export const emptyUnitDraft = (): UnitDraft => ({
  unit_no: "", block: "", floor: "", type: "", carpet_area: "",
  builtup_area: "", plot_area: "", facing: "", price: "", status: "available",
});

const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export const draftFromUnit = (u: ProjectUnit): UnitDraft => ({
  unit_no: u.unit_no, block: u.block, floor: s(u.floor), type: u.type,
  carpet_area: s(u.carpet_area), builtup_area: s(u.builtup_area), plot_area: u.plot_area,
  facing: u.facing, price: s(u.price), status: u.status,
});

// ── Files ────────────────────────────────────────────────────────────────────
// Mirrors the server's rules (services/projectFiles.js) so a bad file is
// rejected before it is uploaded. The server still checks everything.

export const MAX_IMAGES = 3;
const MB = 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DOC_TYPES = [...IMAGE_TYPES, "application/pdf"];

export const DOC_FIELDS = [
  { key: "floor_plan",        label: "Floor plan" },
  { key: "structural_design", label: "Structural design" },
  { key: "brochure",          label: "Brochure" },
] as const;
export type DocField = (typeof DOC_FIELDS)[number]["key"];
export type FileField = "images" | DocField;

// Caps are per file type, matching the server: PDFs 50 MB, images 20 MB.
const MAX_PDF_BYTES = 50 * MB;
const MAX_IMAGE_BYTES = 20 * MB;
const maxBytesFor = (type: string) => (type === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES);

const FILE_RULES: Record<FileField, { types: string[]; label: string }> = {
  images:            { types: IMAGE_TYPES, label: "Project image" },
  floor_plan:        { types: DOC_TYPES,   label: "Floor plan" },
  structural_design: { types: DOC_TYPES,   label: "Structural design" },
  brochure:          { types: DOC_TYPES,   label: "Brochure" },
};

export const acceptFor = (field: FileField) => FILE_RULES[field].types.join(",");

export const fileHint = (field: FileField) =>
  field === "images"
    ? `JPG, PNG or WebP · max ${MAX_IMAGE_BYTES / MB} MB`
    : `PDF up to ${MAX_PDF_BYTES / MB} MB · JPG, PNG or WebP up to ${MAX_IMAGE_BYTES / MB} MB`;

/** Why this file can't be used for `field`, or null if it's fine. */
export function checkFile(file: File, field: FileField): string | null {
  const rule = FILE_RULES[field];
  if (!rule.types.includes(file.type))
    return `${file.name}: ${rule.label.toLowerCase()} must be ${field === "images" ? "a JPG, PNG or WebP image" : "a PDF, JPG, PNG or WebP"}`;
  const maxBytes = maxBytesFor(file.type);
  if (file.size > maxBytes) return `${file.name} is over ${maxBytes / MB} MB`;
  if (file.size === 0) return `${file.name} is empty`;
  return null;
}

// R2 stores an absolute https url; disk storage stores a server path that has to
// go through the API proxy.
export const fileUrl = (f: ProjectFile) =>
  f.url.startsWith("http") ? f.url : `${API}${f.url}`;

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${Math.round(n / 1024)} KB`;
  return `${(n / MB).toFixed(1)} MB`;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatPrice = (n: number | null | undefined) => (n === null || n === undefined ? "" : inr.format(n));

export const unitLabel = (u: { block: string; unit_no: string }) =>
  u.block ? `${u.block} / ${u.unit_no}` : u.unit_no;

// Block → floor → unit no, with numbers compared as numbers ("2" before "10").
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
export const compareUnits = (a: ProjectUnit, b: ProjectUnit) =>
  natural(a.block, b.block) || (a.floor ?? -Infinity) - (b.floor ?? -Infinity) || natural(a.unit_no, b.unit_no);

// ── API ──────────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error || `Request failed (${res.status})`, res.status);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

type One = { project: Project };

export const listProjects = () =>
  call<{ projects: Project[] }>("/projects").then((b) => b.projects);

// FormData: name, rera_number, images (×3), floor_plan, structural_design, brochure.
export const createProject = (form: FormData) =>
  call<One>("/projects", { method: "POST", body: form }).then((b) => b.project);

// FormData: any of the above, plus `remove` = JSON array of file urls to drop.
export const updateProject = (projectId: string, form: FormData) =>
  call<One>(`/projects/${projectId}`, { method: "PATCH", body: form }).then((b) => b.project);

export const addUnit = (projectId: string, unit: UnitDraft) =>
  call<One>(`/projects/${projectId}/units`, json("POST", { unit })).then((b) => b.project);

export const updateUnit = (projectId: string, unitId: string, changes: Partial<UnitDraft>) =>
  call<One>(`/projects/${projectId}/units/${unitId}`, json("PATCH", changes)).then((b) => b.project);
