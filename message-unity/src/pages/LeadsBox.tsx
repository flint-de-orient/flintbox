import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Building2, Check, Plus, X } from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { cn } from "@/lib/utils";
import { isSiteVisitTenant } from "@/lib/tenant";
import { toast } from "sonner";
import ProjectDialog, { ProjectDialogTab } from "@/components/listings/ProjectDialog";
import { HousesIcon } from "@/components/icons/HousesIcon";
import { PageHeading } from "@/components/layout/PageHeading";
import { FilePlusIcon } from "@/components/icons/FilePlusIcon";
import {
  ApiError, Project, UnitStatus, compareUnits, fileUrl, formatPrice, listProjects, updateUnit,
} from "@/lib/projects";

const API = "/api-backend";

interface ChannelCard {
  label: string;
  route: string;
  apiUrl: string;
  icon: React.ReactNode;
  bg: string;
  iconBg: string;
  border: string;
  countColor: string;
}

const channels: ChannelCard[] = [
  {
    label: "Facebook Leads",
    route: "/leads/facebook",
    apiUrl: `${API}/fb/conversations`,
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 sm:h-8 sm:w-8">
        <path d="M12 2.04C6.5 2.04 2 6.53 2 12.06C2 17.06 5.66 21.21 10.44 21.96V14.96H7.9V12.06H10.44V9.85C10.44 7.34 11.93 5.96 14.22 5.96C15.31 5.96 16.45 6.15 16.45 6.15V8.62H15.19C13.95 8.62 13.56 9.39 13.56 10.18V12.06H16.34L15.89 14.96H13.56V21.96C18.34 21.21 22 17.06 22 12.06C22 6.53 17.5 2.04 12 2.04Z" />
      </svg>
    ),
    bg: "from-slate-50 to-slate-100",
    iconBg: "bg-slate-200 text-slate-600",
    border: "border-slate-200",
    countColor: "text-slate-700",
  },
  {
    label: "Instagram Leads",
    route: "/leads/instagram",
    apiUrl: `${API}/insta/conversations`,
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 sm:h-8 sm:w-8">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    ),
    bg: "from-slate-50 to-slate-100",
    iconBg: "bg-slate-200 text-slate-600",
    border: "border-slate-200",
    countColor: "text-slate-700",
  },
  {
    label: "WhatsApp Leads",
    route: "/leads/whatsapp",
    apiUrl: `${API}/wp/conversations`,
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 sm:h-8 sm:w-8">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
      </svg>
    ),
    bg: "from-slate-50 to-slate-100",
    iconBg: "bg-slate-200 text-slate-600",
    border: "border-slate-200",
    countColor: "text-slate-700",
  },
  {
    label: "Email Leads",
    route: "/leads/email",
    apiUrl: `${API}/conversations`,
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6 sm:h-8 sm:w-8">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
      </svg>
    ),
    bg: "from-slate-50 to-slate-100",
    iconBg: "bg-slate-200 text-slate-600",
    border: "border-slate-200",
    countColor: "text-slate-700",
  },
];

// ── Easymakan Listings ──
// The full unit inventory (flats + plots) lives in MongoDB (`unit_status`),
// seeded from the project detail sheets. Nothing is hardcoded here.
interface Unit {
  _id: string;
  project: string;        // slug: "aponjon" | "4th-avenue" | "green-vista"
  project_name: string;
  block: string;          // "A".."F", or "—" for a single tower
  floor: number | null;
  unit: string;
  type: string;           // "2BHK" | "3BHK" | "Commercial" | "Comm./Resid."
  sold: boolean;
  carpet?: string;
  covered?: string;
  super_builtup?: string;
  plot_area_decimal?: number | null;
  plot_area_sqft?: string;
  facing?: string;
  price?: string;
  base_price?: number | null;
  amenities?: string;
  plot_area?: string;
  // Set on rows from the `projects` collection (projects added on this page).
  source?: "project";
  projectId?: string;
  unitId?: string;
}

const SINGLE_TOWER = "—";
const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean)));
// The Floor column already shows the floor, so drop the "(Floor N)" suffix from the label.
const shortUnit = (unit: string) => unit.replace(/\s*\(Floor\s*\d+\)$/i, "");

// Fields a row's pencil-edit form exposes, in table order.
type DraftKey =
  | "project_name" | "block" | "floor" | "unit" | "type"
  | "carpet" | "super_builtup" | "plot_area_decimal" | "facing" | "price";

const str = (v: string | number | null | undefined) =>
  v === null || v === undefined ? "" : String(v);
const show = (v: string | number | null | undefined, suffix = "") =>
  v === null || v === undefined || v === "" ? "—" : `${v}${suffix}`;

// Unit inventory view. The rows come from /unit-status, which is scoped to
// the logged-in tenant, so each property tenant sees only its own units.
function UnitListingsBox() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);

  // Projects this client added themselves (`projects` collection).
  const [projectDocs, setProjectDocs] = useState<Project[]>([]);
  const [projectsEnabled, setProjectsEnabled] = useState(true);
  const [dialog, setDialog] = useState<{
    key: number; project: Project | null; tab: ProjectDialogTab; focusUnitId?: string;
  } | null>(null);

  const [project, setProject] = useState("all");
  const [block, setBlock] = useState("all");
  const [unitType, setUnitType] = useState("all");
  const [confirmUnit, setConfirmUnit] = useState<Unit | null>(null);

  // Row-edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<DraftKey, string>>({} as Record<DraftKey, string>);
  const [confirmSave, setConfirmSave] = useState(false);

  // Load the inventory from the database.
  useEffect(() => {
    fetch(`${API}/unit-status`)
      .then((r) => r.json())
      .then((data: Unit[]) => setUnits(Array.isArray(data) ? data : []))
      .catch(() => toast.error("Couldn't load listings"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    listProjects()
      .then(setProjectDocs)
      .catch((err) => {
        // 403 = not a real-estate client: hide the feature rather than complain.
        if (err instanceof ApiError && err.status === 403) setProjectsEnabled(false);
        else toast.error("Couldn't load your projects");
      });
  }, []);

  const upsertProject = (p: Project) =>
    setProjectDocs((prev) =>
      prev.some((x) => x.project_id === p.project_id)
        ? prev.map((x) => (x.project_id === p.project_id ? p : x))
        : [p, ...prev]
    );

  const openProject = (project: Project | null, tab: ProjectDialogTab = "details", focusUnitId?: string) =>
    setDialog({ key: Date.now(), project, tab, focusUnitId });

  // Project units reshaped like the older rows, so one table shows both.
  const projectRows = useMemo<Unit[]>(
    () =>
      projectDocs.flatMap((p) =>
        [...p.units].sort(compareUnits).map((u) => ({
          _id: `${p.project_id}:${u._id}`,
          project: p.project_id,
          project_name: p.name,
          block: u.block || SINGLE_TOWER,
          floor: u.floor,
          unit: u.unit_no,
          type: u.type,
          sold: u.status === "sold",
          carpet: str(u.carpet_area),
          super_builtup: str(u.builtup_area),
          plot_area: u.plot_area,
          facing: u.facing,
          price: formatPrice(u.price),
          source: "project" as const,
          projectId: p.project_id,
          unitId: u._id,
        }))
      ),
    [projectDocs]
  );

  const inventory = useMemo(() => [...units, ...projectRows], [units, projectRows]);

  // Dropdown options are derived from the data itself.
  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    inventory.forEach((u) => map.set(u.project, u.project_name || u.project));
    return [...map].map(([slug, name]) => ({ slug, name }));
  }, [inventory]);

  const scoped = useMemo(
    () => (project === "all" ? inventory : inventory.filter((u) => u.project === project)),
    [inventory, project]
  );
  const blockOptions = useMemo(
    () => uniq(scoped.map((u) => u.block)).filter((b) => b !== SINGLE_TOWER).sort(),
    [scoped]
  );
  const typeOptions = useMemo(() => uniq(scoped.map((u) => u.type)).sort(), [scoped]);

  const onProjectChange = (value: string) => {
    setProject(value);
    setBlock("all");
    setUnitType("all");
  };

  const rows = useMemo(
    () =>
      scoped.filter(
        (u) => (block === "all" || u.block === block) && (unitType === "all" || u.type === unitType)
      ),
    [scoped, block, unitType]
  );

  const soldCount = rows.filter((r) => r.sold).length;

  // Persist any field change for one unit (optimistic, reverts on failure).
  const patchUnit = (id: string, updates: Partial<Unit>) => {
    const snapshot = units;
    setUnits((prev) => prev.map((x) => (x._id === id ? { ...x, ...updates } : x)));

    fetch(`${API}/unit-status/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || "Update failed");
        return body;
      })
      .then((body) => {
        // Adopt the server's normalised document (numbers coerced, etc.).
        if (body?.data) setUnits((prev) => prev.map((x) => (x._id === id ? { ...x, ...body.data } : x)));
      })
      .catch((err: Error) => {
        toast.error(err.message || "Couldn't save change");
        setUnits(snapshot);
      });
  };

  // Project units save through /projects (optimistic, reverts on failure).
  const setProjectUnitSold = (r: Unit, sold: boolean) => {
    const snapshot = projectDocs;
    const status: UnitStatus = sold ? "sold" : "available";
    setProjectDocs((prev) =>
      prev.map((p) =>
        p.project_id !== r.projectId
          ? p
          : { ...p, units: p.units.map((x) => (x._id === r.unitId ? { ...x, status } : x)) }
      )
    );
    updateUnit(r.projectId!, r.unitId!, { status })
      .then(upsertProject)
      .catch((err: Error) => {
        toast.error(err.message || "Couldn't save change");
        setProjectDocs(snapshot);
      });
  };

  const toggleSold = (u: Unit) =>
    u.source === "project" ? setProjectUnitSold(u, !u.sold) : patchUnit(u._id, { sold: !u.sold });

  // ── Row editing (pencil → edit → Save → confirm) ──
  const startEdit = (r: Unit) => {
    // Project units are edited in their project's dialog, next to the others.
    if (r.source === "project") {
      const p = projectDocs.find((x) => x.project_id === r.projectId);
      if (p) openProject(p, "units", r.unitId);
      return;
    }
    setEditingId(r._id);
    setDraft({
      project_name: str(r.project_name),
      block: str(r.block),
      floor: str(r.floor),
      unit: str(r.unit),
      type: str(r.type),
      carpet: str(r.carpet),
      super_builtup: str(r.super_builtup),
      plot_area_decimal: str(r.plot_area_decimal),
      facing: str(r.facing),
      price: str(r.price),
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft({} as Record<DraftKey, string>);
    setConfirmSave(false);
  };

  const applyEdit = () => {
    if (!editingId) return;
    const n = (v: string) => (v.trim() === "" ? null : Number(v));
    patchUnit(editingId, {
      project_name: draft.project_name.trim(),
      block: draft.block.trim(),
      floor: n(draft.floor),
      unit: draft.unit.trim(),
      type: draft.type.trim(),
      carpet: draft.carpet.trim(),
      super_builtup: draft.super_builtup.trim(),
      plot_area_decimal: n(draft.plot_area_decimal),
      facing: draft.facing.trim(),
      price: draft.price.trim(),
    });
    cancelEdit();
  };

  const editingRow = units.find((u) => u._id === editingId) ?? null;

  // A labelled field inside the edit modal.
  // NOTE: this is an inline render function (not a nested component). Defining a
  // component inside render would remount the <input> on every keystroke and drop
  // focus — the classic "have to click after each letter" bug.
  const field = (label: string, k: DraftKey, numeric = false) => (
    <div key={k}>
      <label className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</label>
      <input
        type={numeric ? "number" : "text"}
        value={draft[k] ?? ""}
        onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
        onKeyDown={(e) => { if (e.key === "Enter") setConfirmSave(true); }}
        className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring"
      />
    </div>
  );

  const selectClass =
    "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-8 pt-4 md:px-8">
        {/* The title sits in the top bar; the button stays on the page. */}
        <PageHeading
          title="Listings"
          subtitle="Filter listings by project, block and unit type. Use the pencil icon to edit a row."
        />
        <header className="flex flex-wrap items-start justify-end gap-3">
          {projectsEnabled && (
            <button
              type="button"
              onClick={() => openProject(null)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <FilePlusIcon className="h-[18px] w-[18px]" /> Add project
            </button>
          )}
        </header>

        {projectsEnabled && projectDocs.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold">Your projects</h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {projectDocs.map((p) => {
                const cover = p.images[0];
                return (
                  <div
                    key={p.project_id}
                    className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
                  >
                    {/* Cover */}
                    <div className="h-[84px] w-full bg-muted">
                      {cover ? (
                        <img src={fileUrl(cover)} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground/60">
                          <Building2 className="h-[22px] w-[22px]" />
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                      <p className="truncate text-[13px] font-semibold leading-tight" title={p.name}>{p.name}</p>
                      <p
                        className="truncate text-[11px] text-muted-foreground"
                        title={p.rera_number || p.project_id}
                      >
                        {p.rera_number ? `RERA ${p.rera_number}` : <span className="font-mono">{p.project_id}</span>}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-1.5 px-2 pb-2">
                      <button
                        type="button"
                        onClick={() => openProject(p, "details")}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-border text-[11px] font-medium transition-colors hover:bg-muted"
                      >
                        <SquarePenIcon className="h-[13px] w-[13px]" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openProject(p, "units")}
                        className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-border text-[11px] font-medium transition-colors hover:bg-muted"
                      >
                        <HousesIcon className="h-[13px] w-[13px]" /> Units
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3 dependent dropdowns in one row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Project</label>
            <select value={project} onChange={(e) => onProjectChange(e.target.value)} className={selectClass}>
              <option value="all">All</option>
              {projectOptions.map((p) => (
                <option key={p.slug} value={p.slug}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Block</label>
            <select
              value={block}
              onChange={(e) => setBlock(e.target.value)}
              disabled={blockOptions.length === 0}
              className={selectClass}
            >
              <option value="all">All</option>
              {blockOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Unit type</label>
            <select value={unitType} onChange={(e) => setUnitType(e.target.value)} className={selectClass}>
              <option value="all">All</option>
              {typeOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Results table */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading listings…" : (
              <>
                {rows.length} {rows.length === 1 ? "unit" : "units"} match your selection
                {" · "}
                <span className="font-medium text-red-600">{soldCount} sold</span>
                {" · "}
                <span className="font-medium text-emerald-600">{rows.length - soldCount} available</span>
              </>
            )}
          </p>
          <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
            <table className="w-full table-auto text-xs">
              <thead className="border-b border-border bg-secondary/50 text-[10px] uppercase tracking-wide text-foreground/80">
                <tr>
                  <th className="w-10 px-2 py-2.5 text-left font-semibold"><span className="sr-only">Edit</span></th>
                  <th className="px-2 py-2.5 text-left font-semibold">Project</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Block</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Floor</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Unit</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Type</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Carpet</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Built-up</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Plot area</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Facing</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Price</th>
                  <th className="px-2 py-2.5 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr
                    key={r._id}
                    className={cn("transition-colors hover:bg-accent/30", r.sold && "bg-red-50/60 dark:bg-red-950/20")}
                  >
                    {/* Edit (opens modal) */}
                    <td className="px-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => startEdit(r)}
                        title="Edit this row"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <SquarePenIcon className="h-3.5 w-3.5" />
                      </button>
                    </td>

                    <td className="px-2 py-2.5 font-medium leading-tight">{r.project_name}</td>
                    <td className="px-2 py-2.5">{r.block}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{show(r.floor)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5">{shortUnit(r.unit)}</td>
                    <td className="px-2 py-2.5 leading-tight">{r.type}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{show(r.carpet)}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{show(r.super_builtup)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-muted-foreground">{r.source === "project" ? show(r.plot_area) : show(r.plot_area_decimal, " dec")}</td>
                    <td className="px-2 py-2.5 leading-tight text-muted-foreground">{show(r.facing)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-muted-foreground">{show(r.price)}</td>
                    <td className="px-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => setConfirmUnit(r)}
                        title="Click to change status"
                        className={cn(
                          "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors",
                          r.sold
                            ? "border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
                            : "border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400"
                        )}
                      >
                        <span className={cn("inline-block h-1.5 w-1.5 rounded-full", r.sold ? "bg-red-500" : "bg-emerald-500")} />
                        {r.sold ? "Sold" : "Available"}
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-3 py-12 text-center text-sm text-muted-foreground">
                      No units match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {dialog && (
        <ProjectDialog
          key={dialog.key}
          project={dialog.project}
          initialTab={dialog.tab}
          focusUnitId={dialog.focusUnitId}
          onClose={() => setDialog(null)}
          onSaved={upsertProject}
        />
      )}

      {/* Edit row modal */}
      {editingRow && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={cancelEdit} />
          <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold tracking-tight">Edit listing</h3>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {editingRow.project_name}
                  {editingRow.block !== SINGLE_TOWER && ` · Block ${editingRow.block}`}
                  {` · ${shortUnit(editingRow.unit)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={cancelEdit}
                aria-label="Close"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-5 py-4 sm:grid-cols-3">
              {field("Project name", "project_name")}
              {field("Block", "block")}
              {field("Floor", "floor", true)}
              {field("Unit", "unit")}
              {field("Type", "type")}
              {field("Facing", "facing")}
              {field("Carpet (sq.ft)", "carpet")}
              {field("Super built-up", "super_builtup")}
              {field("Plot area (dec)", "plot_area_decimal", true)}
              {field("Price", "price")}
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmSave(true)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                <Check className="h-4 w-4" /> Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm row save */}
      {confirmSave && editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={() => setConfirmSave(false)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-lg">
            <h3 className="text-lg font-bold tracking-tight">Are you sure to change this data?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {editingRow.project_name}
              {editingRow.block !== SINGLE_TOWER && ` · Block ${editingRow.block}`}
              {` · ${shortUnit(editingRow.unit)}`}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSave(false)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted"
              >
                No
              </button>
              <button
                type="button"
                onClick={applyEdit}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm status change */}
      {confirmUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={() => setConfirmUnit(null)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-lg">
            <h3 className="text-lg font-bold tracking-tight">
              {confirmUnit.sold ? "Are you sure to change to Available?" : "Are you sure to change to SOLD?"}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {confirmUnit.project_name}
              {confirmUnit.block !== SINGLE_TOWER && ` · Block ${confirmUnit.block}`}
              {` · ${confirmUnit.unit}`}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUnit(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => { toggleSold(confirmUnit); setConfirmUnit(null); }}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LeadsBox() {
  const navigate = useNavigate();
  const [counts, setCounts] = useState<Record<string, number>>({});

  // Property tenants get the unit inventory instead of the channel cards.
  const showListings = isSiteVisitTenant();

  useEffect(() => {
    if (showListings) return;
    channels.forEach((ch) => {
      if (!ch.apiUrl) return;
      fetch(ch.apiUrl)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setCounts((prev) => ({ ...prev, [ch.label]: data.length }));
          }
        })
        .catch(() => {});
    });
  }, [showListings]);

  if (showListings) return <UnitListingsBox />;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
        <header>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Leads Box</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            All your leads across every channel in one place.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {channels.map((ch) => (
            <button
              key={ch.label}
              onClick={() => navigate(ch.route)}
              className={`group relative flex flex-col items-start gap-3 overflow-hidden rounded-xl border bg-gradient-to-br p-4 text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-md sm:gap-4 sm:p-6 ${ch.bg} ${ch.border}`}
            >
              {/* Icon */}
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl shadow-sm sm:h-14 sm:w-14 sm:rounded-2xl ${ch.iconBg}`}>
                {ch.icon}
              </div>

              {/* Label + count */}
              <div>
                <p className="text-xs font-medium text-gray-600 sm:text-sm">{ch.label}</p>
                <p className={`mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl ${ch.countColor}`}>
                  {counts[ch.label] ?? 0}
                </p>
                <p className="mt-1 text-[11px] text-gray-400 sm:text-xs">
                  {counts[ch.label] === 1 ? "conversation" : "conversations"}
                </p>
              </div>

              {/* Arrow */}
              <ArrowUpRight
                className={`absolute right-3 top-3 h-4 w-4 text-gray-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${ch.countColor}`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
