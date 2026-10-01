const mongoose = require("mongoose");
const Project = require("../models/Project");
const {
  MAX_IMAGES,
  SINGLE_FILE_FIELDS,
  toFileRef,
  discardUploads,
  removeStoredFiles,
} = require("../services/projectFiles");

// Every handler here runs inside the tenant context (requireAuthTenant), so the
// tenant plugin scopes each Project query to the logged-in client on its own.

const MAX_UNITS_PER_PROJECT = 2000;
const MAX_UNITS_PER_REQUEST = 500;
const STATUSES = ["available", "sold"];

class ValidationError extends Error {}
const bad = (message) => { throw new ValidationError(message); };

const text = (v, label, max) => {
  const s = v === null || v === undefined ? "" : String(v).trim();
  if (s.length > max) bad(`${label} must be ${max} characters or fewer`);
  return s;
};

// "" / null → null. Commas are allowed so "45,00,000" works.
const num = (v, label, { integer = false, min = 0 } = {}) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v).replace(/,/g, "").trim());
  if (!Number.isFinite(n)) bad(`${label} must be a number`);
  if (integer && !Number.isInteger(n)) bad(`${label} must be a whole number`);
  if (n < min) bad(`${label} cannot be less than ${min}`);
  return n;
};

const UNIT_FIELDS = {
  unit_no: (v) => {
    const s = text(v, "Unit no", 40);
    if (!s) bad("Unit no is required");
    return s;
  },
  block:        (v) => text(v, "Block", 40),
  floor:        (v) => num(v, "Floor", { integer: true, min: -5 }),
  type:         (v) => text(v, "Type", 40),
  carpet_area:  (v) => num(v, "Carpet area"),
  builtup_area: (v) => num(v, "Built-up area"),
  plot_area:    (v) => text(v, "Plot area", 40),
  facing:       (v) => text(v, "Facing", 40),
  price:        (v) => num(v, "Price"),
  status: (v) => {
    const s = v === null || v === undefined || v === "" ? "available" : String(v).trim().toLowerCase();
    if (!STATUSES.includes(s)) bad(`Status must be one of: ${STATUSES.join(", ")}`);
    return s;
  },
};

// partial: only the fields present in `raw` (for edits); otherwise every field.
const parseUnit = (raw, { partial = false } = {}) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) bad("Each unit must be an object");
  const out = {};
  for (const [field, parse] of Object.entries(UNIT_FIELDS)) {
    if (partial && !(field in raw)) continue;
    out[field] = parse(raw[field]);
  }
  return out;
};

const unitKey = (block, unitNo) => `${String(block).toLowerCase()}|${String(unitNo).toLowerCase()}`;
const describeUnit = (u) => (u.block ? `${u.block} / ${u.unit_no}` : u.unit_no);

const serialize = (p) => {
  const units = (p.units || []).map(({ key, ...u }) => ({ ...u, _id: String(u._id) }));
  return {
    _id: String(p._id),
    project_id: p.project_id,
    name: p.name,
    rera_number: p.rera_number || "",
    images: p.images || [],
    floor_plan: p.floor_plan || null,
    structural_design: p.structural_design || null,
    brochure: p.brochure || null,
    units,
    unit_count: units.length,
    sold_count: units.filter((u) => u.status === "sold").length,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
};

const fail = (res, err, label) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err && err.code === 11000 && err.keyPattern && "name" in err.keyPattern)
    return res.status(409).json({ error: "You already have a project with this name" });
  console.error(`[${label}] ERROR:`, err && err.message);
  return res.status(500).json({ error: "Something went wrong saving the project" });
};

// GET /projects
const listProjects = async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 }).lean();
    return res.json({ projects: projects.map(serialize) });
  } catch (err) {
    return fail(res, err, "GET /projects");
  }
};

// POST /projects — multipart: name, rera_number + images (≤3), floor_plan,
// structural_design, brochure. project_id is assigned before upload (route).
const createProject = async (req, res) => {
  const files = req.files || {};
  try {
    const name = text(req.body.name, "Project name", 120);
    if (!name) bad("Project name is required");
    const rera_number = text(req.body.rera_number, "RERA number", 60);

    const ref = (f) => toFileRef(f, req.user.tenant_id, req.projectId);
    const single = (field) => (files[field] && files[field][0] ? ref(files[field][0]) : null);

    const project = await Project.create({
      project_id: req.projectId,
      tenant_slug: req.tenant.slug,
      name,
      rera_number,
      images: (files.images || []).map(ref),
      floor_plan: single("floor_plan"),
      structural_design: single("structural_design"),
      brochure: single("brochure"),
    });

    console.log(`[POST /projects] ${req.tenant.slug} created ${project.project_id} "${name}"`);
    return res.status(201).json({ project: serialize(project.toObject()) });
  } catch (err) {
    await discardUploads(files);
    return fail(res, err, "POST /projects");
  }
};

// PATCH /projects/:projectId — multipart. Any of: name, rera_number, new files,
// and `remove` (a JSON array of file urls to drop). A new floor plan /
// structural design / brochure replaces the old one.
const updateProject = async (req, res) => {
  const files = req.files || {};
  try {
    const project = await Project.findOne({ project_id: req.projectId }).lean();
    if (!project) {
      await discardUploads(files);
      return res.status(404).json({ error: "Project not found" });
    }

    const $set = {};
    if ("name" in req.body) {
      const name = text(req.body.name, "Project name", 120);
      if (!name) bad("Project name cannot be empty");
      $set.name = name;
    }
    if ("rera_number" in req.body) $set.rera_number = text(req.body.rera_number, "RERA number", 60);

    let remove = [];
    if (req.body.remove) {
      try { remove = JSON.parse(req.body.remove); } catch { bad("remove must be a JSON array of file urls"); }
      if (!Array.isArray(remove)) bad("remove must be a JSON array of file urls");
    }
    const removing = new Set(remove.map(String));
    const ref = (f) => toFileRef(f, req.user.tenant_id, req.projectId);
    const dropped = []; // urls to delete from disk once the DB write lands

    const currentImages = project.images || [];
    const addedImages = (files.images || []).map(ref);
    const removedImages = currentImages.filter((i) => removing.has(i.url));
    if (addedImages.length || removedImages.length) {
      const images = [...currentImages.filter((i) => !removing.has(i.url)), ...addedImages];
      if (images.length > MAX_IMAGES)
        bad(`A project can have at most ${MAX_IMAGES} images — remove one before adding another`);
      $set.images = images;
      dropped.push(...removedImages.map((i) => i.url));
    }

    for (const field of SINGLE_FILE_FIELDS) {
      const current = project[field];
      const uploaded = files[field] && files[field][0];
      if (uploaded) {
        $set[field] = ref(uploaded);
        if (current) dropped.push(current.url);
      } else if (current && removing.has(current.url)) {
        $set[field] = null;
        dropped.push(current.url);
      }
    }

    if (!Object.keys($set).length) bad("Nothing to update");

    // Matching on updatedAt makes this read-modify-write safe: if anything else
    // touched the project in between, nothing is overwritten.
    const updated = await Project.findOneAndUpdate(
      { _id: project._id, updatedAt: project.updatedAt },
      { $set },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      await discardUploads(files);
      return res.status(409).json({ error: "This project changed while saving — please try again" });
    }

    // Files are named after the project, so replacing a document can reuse the
    // exact name it had. Never delete a url the saved project still points at.
    const inUse = new Set([
      ...($set.images || updated.images || []).map((i) => i.url),
      ...SINGLE_FILE_FIELDS.map((f) => updated[f] && updated[f].url).filter(Boolean),
    ]);
    await removeStoredFiles(dropped.filter((url) => !inUse.has(url)));
    return res.json({ project: serialize(updated) });
  } catch (err) {
    await discardUploads(files);
    return fail(res, err, "PATCH /projects/:projectId");
  }
};

// POST /projects/:projectId/units — JSON { unit: {...} } or { units: [...] }.
const addUnits = async (req, res) => {
  try {
    const body = req.body || {};
    const list = Array.isArray(body.units) ? body.units : body.unit ? [body.unit] : [];
    if (!list.length) bad("Send at least one unit");
    if (list.length > MAX_UNITS_PER_REQUEST) bad(`Add at most ${MAX_UNITS_PER_REQUEST} units at a time`);

    const now = new Date();
    const seen = new Set();
    const units = list.map((raw, i) => {
      let unit;
      try {
        unit = parseUnit(raw);
      } catch (e) {
        if (e instanceof ValidationError && list.length > 1) bad(`Unit ${i + 1}: ${e.message}`);
        throw e;
      }
      unit.key = unitKey(unit.block, unit.unit_no);
      if (seen.has(unit.key)) bad(`Unit ${describeUnit(unit)} is listed twice`);
      seen.add(unit.key);
      unit.createdAt = now;
      unit.updatedAt = now;
      return unit;
    });
    const keys = units.map((u) => u.key);

    // One atomic write: refuses if any key already exists or the project would
    // pass its unit cap, so concurrent adds can never create a duplicate.
    const updated = await Project.findOneAndUpdate(
      {
        project_id: req.projectId,
        "units.key": { $nin: keys },
        [`units.${MAX_UNITS_PER_PROJECT - units.length}`]: { $exists: false },
      },
      { $push: { units: { $each: units } } },
      { new: true }
    ).lean();

    if (!updated) {
      const project = await Project.findOne({ project_id: req.projectId }).lean();
      if (!project) return res.status(404).json({ error: "Project not found" });
      const existing = new Set((project.units || []).map((u) => u.key));
      const clash = units.find((u) => existing.has(u.key));
      if (clash) return res.status(409).json({ error: `Unit ${describeUnit(clash)} already exists in this project` });
      if ((project.units || []).length + units.length > MAX_UNITS_PER_PROJECT)
        return res.status(400).json({ error: `A project can hold at most ${MAX_UNITS_PER_PROJECT} units` });
      return res.status(409).json({ error: "This project changed while saving — please try again" });
    }

    return res.status(201).json({ project: serialize(updated) });
  } catch (err) {
    return fail(res, err, "POST /projects/:projectId/units");
  }
};

// PATCH /projects/:projectId/units/:unitId — JSON with any unit fields.
const updateUnit = async (req, res) => {
  const { unitId } = req.params;
  if (!mongoose.isValidObjectId(unitId)) return res.status(404).json({ error: "Unit not found" });
  const oid = new mongoose.Types.ObjectId(unitId);

  try {
    const changes = parseUnit(req.body || {}, { partial: true });
    if (!Object.keys(changes).length) bad("Nothing to update");

    const found = await Project.findOne(
      { project_id: req.projectId, "units._id": oid },
      { units: { $elemMatch: { _id: oid } } }
    ).lean();
    const current = found && found.units && found.units[0];
    if (!current) return res.status(404).json({ error: "Unit not found" });

    const next = { ...current, ...changes };
    const key = unitKey(next.block, next.unit_no);

    const $set = { "units.$[u].key": key, "units.$[u].updatedAt": new Date() };
    for (const [field, value] of Object.entries(changes)) $set[`units.$[u].${field}`] = value;

    const filter = { project_id: req.projectId, "units._id": oid };
    // Renaming block/unit_no: refuse atomically if another unit already has it.
    if (key !== current.key) filter.units = { $not: { $elemMatch: { key, _id: { $ne: oid } } } };

    const updated = await Project.findOneAndUpdate(filter, { $set }, {
      new: true,
      arrayFilters: [{ "u._id": oid }],
    }).lean();

    if (!updated) {
      if (key !== current.key)
        return res.status(409).json({ error: `Unit ${describeUnit(next)} already exists in this project` });
      return res.status(404).json({ error: "Unit not found" });
    }
    return res.json({ project: serialize(updated) });
  } catch (err) {
    return fail(res, err, "PATCH /projects/:projectId/units/:unitId");
  }
};

module.exports = { listProjects, createProject, updateProject, addUnits, updateUnit };
