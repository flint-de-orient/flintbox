import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, Check, ExternalLink, FileText, ImagePlus, Loader2, Plus, Trash2, Undo2, Upload, X,
} from "lucide-react";
import { SquarePenIcon } from "@/components/icons/SquarePenIcon";
import { SavePlusIcon } from "@/components/icons/SavePlusIcon";
import { HousePlusIcon } from "@/components/icons/HousePlusIcon";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  DOC_FIELDS, MAX_IMAGES, Project, ProjectFile, UnitDraft, DocField,
  acceptFor, addUnit, checkFile, compareUnits, createProject, draftFromUnit, emptyUnitDraft,
  fileHint, fileUrl, formatBytes, formatPrice, unitLabel, updateProject, updateUnit,
} from "@/lib/projects";

export type ProjectDialogTab = "details" | "units";

interface Props {
  /** null → create a new project. */
  project: Project | null;
  initialTab?: ProjectDialogTab;
  /** Open straight into editing this unit. */
  focusUnitId?: string | null;
  onClose: () => void;
  /** Called with the server's copy after every successful save. */
  onSaved: (project: Project) => void;
}

const inputCls =
  "h-9 w-full rounded-md border border-border bg-background px-2.5 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring disabled:opacity-60";
const labelCls = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";
const ghostBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50";
const primaryBtn =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-60";
const outlineBtn =
  "inline-flex h-10 items-center justify-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60";

const TYPE_SUGGESTIONS = ["1BHK", "2BHK", "3BHK", "4BHK", "Studio", "Duplex", "Villa", "Plot", "Shop", "Office"];
const FACING_SUGGESTIONS = ["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"];

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs font-medium text-red-600" role="alert">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {message}
    </p>
  );
}

// A button that opens a file picker. The input is reset after each pick so
// choosing the same file again still fires onChange.
function FilePickButton({
  accept, multiple, disabled, className, children, onPick,
}: {
  accept: string; multiple?: boolean; disabled?: boolean; className: string;
  children: React.ReactNode; onPick: (files: FileList) => void;
}) {
  return (
    <label className={cn(className, disabled ? "pointer-events-none opacity-50" : "cursor-pointer")}>
      {children}
      <input
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.files?.length) onPick(e.target.files);
          e.target.value = "";
        }}
      />
    </label>
  );
}

export default function ProjectDialog({ project, initialTab = "details", focusUnitId = null, onClose, onSaved }: Props) {
  const [current, setCurrent] = useState<Project | null>(project);
  const [tab, setTab] = useState<ProjectDialogTab>(project ? initialTab : "details");

  // ── Details state ──
  const [name, setName] = useState(project?.name ?? "");
  const [rera, setRera] = useState(project?.rera_number ?? "");
  const [newImages, setNewImages] = useState<File[]>([]);
  const [removed, setRemoved] = useState<string[]>([]); // urls of saved files to drop
  const [newDocs, setNewDocs] = useState<Partial<Record<DocField, File>>>({});
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  // ── Unit state ──
  const focusUnit = project?.units.find((u) => u._id === focusUnitId) ?? null;
  const [editingUnitId, setEditingUnitId] = useState<string | null>(focusUnit?._id ?? null);
  const [unitDraft, setUnitDraft] = useState<UnitDraft>(focusUnit ? draftFromUnit(focusUnit) : emptyUnitDraft());
  const [savingUnit, setSavingUnit] = useState(false);
  const [unitError, setUnitError] = useState("");
  const unitNoRef = useRef<HTMLInputElement>(null);

  const busy = savingDetails || savingUnit;

  const keptImages = (current?.images ?? []).filter((i) => !removed.includes(i.url));
  const imageRoom = MAX_IMAGES - keptImages.length - newImages.length;

  // Local previews for images not uploaded yet.
  const newImageUrls = useMemo(() => newImages.map((f) => URL.createObjectURL(f)), [newImages]);
  useEffect(() => () => newImageUrls.forEach((u) => URL.revokeObjectURL(u)), [newImageUrls]);

  const detailsDirty =
    name.trim() !== (current?.name ?? "") ||
    rera.trim() !== (current?.rera_number ?? "") ||
    newImages.length > 0 ||
    removed.length > 0 ||
    Object.keys(newDocs).length > 0;

  const sortedUnits = useMemo(() => [...(current?.units ?? [])].sort(compareUnits), [current]);
  const soldCount = current?.units.filter((u) => u.status === "sold").length ?? 0;

  const requestClose = () => {
    if (busy) return;
    if (detailsDirty && !window.confirm("You have unsaved project details. Close without saving?")) return;
    onClose();
  };

  const adopt = (saved: Project) => {
    setCurrent(saved);
    onSaved(saved);
  };

  // ── Files ──
  const pickImages = (list: FileList) => {
    const valid: File[] = [];
    for (const f of Array.from(list)) {
      const problem = checkFile(f, "images");
      if (problem) toast.error(problem);
      else valid.push(f);
    }
    if (valid.length > imageRoom)
      toast.error(`A project can have ${MAX_IMAGES} images — ${valid.length - Math.max(imageRoom, 0)} not added`);
    const take = valid.slice(0, Math.max(imageRoom, 0));
    if (take.length) setNewImages((prev) => [...prev, ...take]);
  };

  const pickDoc = (field: DocField, list: FileList) => {
    const file = list[0];
    const problem = checkFile(file, field);
    if (problem) return toast.error(problem);
    setNewDocs((d) => ({ ...d, [field]: file }));
  };

  const undoDoc = (field: DocField) =>
    setNewDocs((d) => {
      const next = { ...d };
      delete next[field];
      return next;
    });

  const toggleRemoved = (url: string) =>
    setRemoved((r) => (r.includes(url) ? r.filter((x) => x !== url) : [...r, url]));

  // ── Save details ──
  const saveDetails = async () => {
    setDetailsError("");
    if (!name.trim()) return setDetailsError("Project name is required.");
    if (current && !detailsDirty) return toast.info("No changes to save");
    // Restoring a removed image could push the total over the cap.
    if (imageRoom < 0) return setDetailsError(`A project can have at most ${MAX_IMAGES} images.`);

    const form = new FormData();
    form.append("name", name.trim());
    form.append("rera_number", rera.trim());
    if (removed.length) form.append("remove", JSON.stringify(removed));
    newImages.forEach((f) => form.append("images", f));
    for (const { key } of DOC_FIELDS) {
      const f = newDocs[key];
      if (f) form.append(key, f);
    }

    setSavingDetails(true);
    try {
      const saved = current ? await updateProject(current.project_id, form) : await createProject(form);
      const wasNew = !current;
      adopt(saved);
      setName(saved.name);
      setRera(saved.rera_number);
      setNewImages([]);
      setRemoved([]);
      setNewDocs({});
      if (wasNew) {
        toast.success(`${saved.name} created — now add its units`);
        setTab("units");
        setTimeout(() => unitNoRef.current?.focus(), 60);
      } else {
        toast.success("Project details saved");
      }
    } catch (e) {
      setDetailsError(errorText(e));
    } finally {
      setSavingDetails(false);
    }
  };

  // ── Units ──
  const setUnitField = (k: keyof UnitDraft, v: string) => setUnitDraft((d) => ({ ...d, [k]: v }));

  const startUnitEdit = (unitId: string) => {
    const u = current?.units.find((x) => x._id === unitId);
    if (!u) return;
    setEditingUnitId(u._id);
    setUnitDraft(draftFromUnit(u));
    setUnitError("");
    setTimeout(() => unitNoRef.current?.focus(), 30);
  };

  const cancelUnitEdit = () => {
    setEditingUnitId(null);
    setUnitDraft(emptyUnitDraft());
    setUnitError("");
  };

  const submitUnit = async () => {
    if (!current || savingUnit) return;
    setUnitError("");
    if (!unitDraft.unit_no.trim()) {
      unitNoRef.current?.focus();
      return setUnitError("Unit no is required.");
    }
    const label = unitLabel({ block: unitDraft.block.trim(), unit_no: unitDraft.unit_no.trim() });
    setSavingUnit(true);
    try {
      if (editingUnitId) {
        adopt(await updateUnit(current.project_id, editingUnitId, unitDraft));
        toast.success(`Unit ${label} updated`);
        cancelUnitEdit();
      } else {
        adopt(await addUnit(current.project_id, unitDraft));
        toast.success(`Unit ${label} added`);
        // Keep block / floor / type / facing etc. — the next unit is usually a
        // neighbour — and clear only the unit number.
        setUnitDraft((d) => ({ ...d, unit_no: "" }));
        unitNoRef.current?.focus();
      }
    } catch (e) {
      setUnitError(errorText(e));
    } finally {
      setSavingUnit(false);
    }
  };

  const unitInput = (label: string, k: keyof UnitDraft, opts: { numeric?: boolean; list?: string; placeholder?: string } = {}) => (
    <div>
      <label className={labelCls} htmlFor={`unit-${k}`}>{label}</label>
      <input
        id={`unit-${k}`}
        ref={k === "unit_no" ? unitNoRef : undefined}
        className={inputCls}
        inputMode={opts.numeric ? "decimal" : undefined}
        list={opts.list}
        placeholder={opts.placeholder}
        value={unitDraft[k]}
        disabled={savingUnit}
        onChange={(e) => setUnitField(k, e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitUnit(); } }}
      />
    </div>
  );

  // ── Render helpers ──
  const docRow = (field: DocField, label: string) => {
    const saved: ProjectFile | null = current?.[field] ?? null;
    const pending = newDocs[field];
    const markedForRemoval = !!saved && removed.includes(saved.url);

    return (
      <div key={field} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-background px-3 py-2.5">
        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{label}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {pending ? (
              <span className="text-primary">New: {pending.name} · {formatBytes(pending.size)}</span>
            ) : saved ? (
              <span className={cn(markedForRemoval && "line-through")}>{saved.name || "Uploaded file"} · {formatBytes(saved.size)}</span>
            ) : (
              fileHint(field)
            )}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {pending ? (
            <button type="button" className={ghostBtn} onClick={() => undoDoc(field)} disabled={savingDetails}>
              <Undo2 className="h-3.5 w-3.5" /> Undo
            </button>
          ) : markedForRemoval ? (
            <button type="button" className={ghostBtn} onClick={() => toggleRemoved(saved!.url)} disabled={savingDetails}>
              <Undo2 className="h-3.5 w-3.5" /> Keep
            </button>
          ) : (
            <>
              {saved && (
                <a href={fileUrl(saved)} target="_blank" rel="noreferrer" className={ghostBtn}>
                  <ExternalLink className="h-3.5 w-3.5" /> View
                </a>
              )}
              <FilePickButton
                accept={acceptFor(field)}
                className={ghostBtn}
                disabled={savingDetails}
                onPick={(files) => pickDoc(field, files)}
              >
                <Upload className="h-3.5 w-3.5" /> {saved ? "Replace" : "Upload"}
              </FilePickButton>
              {saved && (
                <button
                  type="button"
                  className={cn(ghostBtn, "hover:text-red-600")}
                  onClick={() => toggleRemoved(saved.url)}
                  disabled={savingDetails}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const title = current ? current.name : "Add project";

  return (
    <Dialog open onOpenChange={(open) => { if (!open) requestClose(); }}>
      <DialogContent
        className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="space-y-1 border-b border-border px-6 pb-3 pt-5 text-left">
          <DialogTitle className="pr-8 text-lg">{title}</DialogTitle>
          <DialogDescription className="text-xs">
            {current ? (
              <>
                <span className="font-mono">{current.project_id}</span>
                {current.rera_number && <> · RERA {current.rera_number}</>}
                {" · "}{current.units.length} {current.units.length === 1 ? "unit" : "units"}
              </>
            ) : (
              "Add the project's details and files, then add its units one by one."
            )}
          </DialogDescription>

          <div className="flex gap-1 pt-2" role="tablist">
            {(["details", "units"] as const).map((t) => {
              const disabled = t === "units" && !current;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  disabled={disabled}
                  title={disabled ? "Save the project first" : undefined}
                  onClick={() => setTab(t)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    tab === t ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {t === "details" ? "Project details" : `Units${current ? ` (${current.units.length})` : ""}`}
                </button>
              );
            })}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {tab === "details" ? (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls} htmlFor="project-name">Project name *</label>
                  <input
                    id="project-name"
                    className={inputCls}
                    placeholder="e.g. Green Vista Phase 2"
                    maxLength={120}
                    value={name}
                    disabled={savingDetails}
                    onChange={(e) => setName(e.target.value)}
                    autoFocus={!current}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="project-rera">RERA number</label>
                  <input
                    id="project-rera"
                    className={`${inputCls} font-mono`}
                    placeholder="e.g. WBRERA/P/NOR/2024/001234"
                    maxLength={60}
                    value={rera}
                    disabled={savingDetails}
                    onChange={(e) => setRera(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span className={cn(labelCls, "mb-0")}>Project images · up to {MAX_IMAGES}</span>
                  <span className="text-[11px] text-muted-foreground">{fileHint("images")} each</span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {(current?.images ?? []).map((img) => {
                    const gone = removed.includes(img.url);
                    return (
                      <div key={img.url} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted">
                        <img src={fileUrl(img)} alt={img.name} className={cn("h-full w-full object-cover", gone && "opacity-30 grayscale")} />
                        <button
                          type="button"
                          onClick={() => toggleRemoved(img.url)}
                          disabled={savingDetails || (gone && imageRoom <= 0)}
                          title={gone ? "Keep this image" : "Remove this image"}
                          className="absolute right-1.5 top-1.5 inline-flex h-7 items-center gap-1 rounded-md bg-background/90 px-2 text-[11px] font-medium shadow-sm transition-colors hover:bg-background disabled:opacity-50"
                        >
                          {gone ? <><Undo2 className="h-3 w-3" /> Keep</> : <X className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                  {newImages.map((f, i) => (
                    <div key={newImageUrls[i]} className="relative aspect-[4/3] overflow-hidden rounded-lg border-2 border-primary/40 bg-muted">
                      <img src={newImageUrls[i]} alt={f.name} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">New</span>
                      <button
                        type="button"
                        onClick={() => setNewImages((prev) => prev.filter((_, j) => j !== i))}
                        disabled={savingDetails}
                        title="Don't add this image"
                        className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md bg-background/90 shadow-sm hover:bg-background"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {imageRoom > 0 && (
                    <FilePickButton
                      accept={acceptFor("images")}
                      multiple
                      disabled={savingDetails}
                      onPick={pickImages}
                      className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                    >
                      <ImagePlus className="h-5 w-5" />
                      Add image
                    </FilePickButton>
                  )}
                </div>
              </div>

              <div>
                <span className={labelCls}>Documents</span>
                <div className="space-y-2">{DOC_FIELDS.map((d) => docRow(d.key, d.label))}</div>
              </div>

              <FormError message={detailsError} />
            </div>
          ) : current ? (
            <div className="space-y-5">
              <section className="rounded-xl border border-border bg-muted/30 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {editingUnitId ? `Edit unit ${unitLabel({ block: unitDraft.block, unit_no: unitDraft.unit_no }) || ""}` : "Add a unit"}
                  </h3>
                  {!editingUnitId && (
                    <span className="hidden text-[11px] text-muted-foreground sm:inline">
                      Press Enter to add · block, floor and type stay filled for the next one
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-5">
                  {unitInput("Unit no *", "unit_no", { placeholder: "e.g. 402" })}
                  {unitInput("Block", "block", { placeholder: "e.g. A" })}
                  {unitInput("Floor", "floor", { numeric: true, placeholder: "e.g. 4" })}
                  {unitInput("Type", "type", { list: "unit-type-options", placeholder: "e.g. 3BHK" })}
                  {unitInput("Facing", "facing", { list: "unit-facing-options", placeholder: "e.g. East" })}
                  {unitInput("Carpet (sq.ft)", "carpet_area", { numeric: true })}
                  {unitInput("Built-up (sq.ft)", "builtup_area", { numeric: true })}
                  {unitInput("Plot area", "plot_area", { placeholder: "e.g. 3 katha" })}
                  {unitInput("Price (₹)", "price", { numeric: true, placeholder: "e.g. 4500000" })}
                  <div>
                    <label className={labelCls} htmlFor="unit-status">Status</label>
                    <select
                      id="unit-status"
                      className={inputCls}
                      value={unitDraft.status}
                      disabled={savingUnit}
                      onChange={(e) => setUnitField("status", e.target.value)}
                    >
                      <option value="available">Available</option>
                      <option value="sold">Sold</option>
                    </select>
                  </div>
                </div>
                <datalist id="unit-type-options">{TYPE_SUGGESTIONS.map((t) => <option key={t} value={t} />)}</datalist>
                <datalist id="unit-facing-options">{FACING_SUGGESTIONS.map((t) => <option key={t} value={t} />)}</datalist>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  <div className="mr-auto"><FormError message={unitError} /></div>
                  {editingUnitId && (
                    <button type="button" className={cn(outlineBtn, "h-9 px-4")} onClick={cancelUnitEdit} disabled={savingUnit}>
                      Cancel
                    </button>
                  )}
                  <button type="button" className={cn(primaryBtn, "h-9 px-[14px]")} onClick={submitUnit} disabled={savingUnit}>
                    {savingUnit ? <Loader2 className="h-4 w-4 animate-spin" /> : editingUnitId ? <Check className="h-4 w-4" /> : <HousePlusIcon className="h-[18px] w-[18px]" />}
                    {editingUnitId ? "Save unit" : "Add unit"}
                  </button>
                </div>
              </section>

              <section>
                <p className="mb-2 text-sm text-muted-foreground">
                  {current.units.length} {current.units.length === 1 ? "unit" : "units"}
                  {" · "}<span className="font-medium text-red-600">{soldCount} sold</span>
                  {" · "}<span className="font-medium text-emerald-600">{current.units.length - soldCount} available</span>
                </p>
                {sortedUnits.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                    No units yet. Add the first one above.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-xs">
                      <thead className="bg-secondary/50 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <tr>
                          {["Unit", "Block", "Floor", "Type", "Carpet", "Built-up", "Plot", "Facing", "Price", "Status", ""].map((h) => (
                            <th key={h} className="whitespace-nowrap px-2.5 py-2 text-left font-semibold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {sortedUnits.map((u) => (
                          <tr key={u._id} className={cn(editingUnitId === u._id && "bg-primary/5")}>
                            <td className="whitespace-nowrap px-2.5 py-2 font-medium">{u.unit_no}</td>
                            <td className="px-2.5 py-2">{u.block || "—"}</td>
                            <td className="px-2.5 py-2 text-muted-foreground">{u.floor ?? "—"}</td>
                            <td className="px-2.5 py-2">{u.type || "—"}</td>
                            <td className="px-2.5 py-2 text-muted-foreground">{u.carpet_area ?? "—"}</td>
                            <td className="px-2.5 py-2 text-muted-foreground">{u.builtup_area ?? "—"}</td>
                            <td className="px-2.5 py-2 text-muted-foreground">{u.plot_area || "—"}</td>
                            <td className="px-2.5 py-2 text-muted-foreground">{u.facing || "—"}</td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-muted-foreground">{formatPrice(u.price) || "—"}</td>
                            <td className="px-2.5 py-2">
                              <span className={cn("font-semibold", u.status === "sold" ? "text-red-600" : "text-emerald-600")}>
                                {u.status === "sold" ? "Sold" : "Available"}
                              </span>
                            </td>
                            <td className="px-1.5 py-1 text-right">
                              <button
                                type="button"
                                onClick={() => startUnitEdit(u._id)}
                                disabled={savingUnit}
                                title="Edit this unit"
                                aria-label={`Edit unit ${unitLabel(u)}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                              >
                                <SquarePenIcon className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-3">
          <button type="button" className={outlineBtn} onClick={requestClose} disabled={busy}>
            {tab === "units" ? "Done" : "Cancel"}
          </button>
          {tab === "details" && (
            <button type="button" className={primaryBtn} onClick={saveDetails} disabled={savingDetails}>
              {savingDetails ? <Loader2 className="h-4 w-4 animate-spin" /> : <SavePlusIcon className="h-[18px] w-[18px]" />}
              {savingDetails ? "Uploading…" : current ? "Save details" : "Create project"}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
