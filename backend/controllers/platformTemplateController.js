const mongoose = require("mongoose");
const Template = require("../models/Template");
const Tenant = require("../models/Tenant");
const { removeStoredImage } = require("../services/templateFiles");

// Template verification for the platform panel. Everything here runs UNSCOPED
// (see requirePlatformAdmin), so it reads every client's templates — which is
// the point: the FlintBox team reviews them before they go to Meta.

const REVIEW_STATUSES = ["SUBMITTED", "IN_PROGRESS", "APPROVED", "REJECTED"];

/**
 * Nudges the client's panel: its notification bell and template list refetch
 * on this, so a decision shows up without a reload. Best effort — a missing
 * socket must never fail the review itself.
 */
const notifyClient = (req, template) => {
  try {
    const io = req.app.get("io");
    if (!io || !template || !template.tenant_id) return;
    io.to(`tenant:${String(template.tenant_id)}`).emit("template_reviewed", {
      _id: String(template._id),
      name: template.name,
      status: template.status,
    });
  } catch (err) {
    console.error("[template notify] ERROR:", err.message);
  }
};

const serialize = (t, tenant) => ({
  _id: String(t._id),
  client: {
    tenant_id: String(t.tenant_id),
    name: tenant ? tenant.name : "Unknown client",
    slug: tenant ? tenant.slug : t.tenant_slug || "",
    category: tenant ? tenant.category || "" : "",
  },
  name: t.name,
  category: t.category,
  language: t.language,
  header: {
    format: (t.header && t.header.format) || "NONE",
    text: (t.header && t.header.text) || "",
    image: (t.header && t.header.image) || null,
  },
  body: t.body,
  footer: t.footer || "",
  buttons: t.buttons || [],
  samples: {
    header: (t.samples && t.samples.header) || [],
    body: (t.samples && t.samples.body) || [],
  },
  status: t.status,
  review_note: t.review_note || "",
  reviewed_at: t.reviewed_at || null,
  reviewed_by: t.reviewed_by || "",
  delete_requested: !!t.delete_requested,
  delete_requested_at: t.delete_requested_at || null,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

// GET /admin/templates — every client's templates, newest request first.
const listAllTemplates = async (req, res) => {
  try {
    const [templates, tenants] = await Promise.all([
      Template.find().sort({ updatedAt: -1 }).lean(),
      Tenant.find().select("name slug category").lean(),
    ]);
    // Rows written straight into Mongo can carry a string tenant_id, so key on
    // the string form of both sides.
    const byId = new Map(tenants.map((t) => [String(t._id), t]));

    const counts = { SUBMITTED: 0, IN_PROGRESS: 0, APPROVED: 0, REJECTED: 0, DELETE_REQUESTED: 0 };
    for (const t of templates) {
      if (counts[t.status] !== undefined) counts[t.status] += 1;
      if (t.delete_requested) counts.DELETE_REQUESTED += 1;
    }

    return res.json({
      templates: templates.map((t) => serialize(t, byId.get(String(t.tenant_id)))),
      counts,
    });
  } catch (err) {
    console.error("[GET /admin/templates] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load templates" });
  }
};

// PATCH /admin/templates/:id — move one through review.
// body: { status, review_note? }
const reviewTemplate = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: "Template not found" });

  const status = String((req.body && req.body.status) || "").toUpperCase();
  if (!REVIEW_STATUSES.includes(status))
    return res.status(400).json({ error: `Status must be one of: ${REVIEW_STATUSES.join(", ")}` });

  const note = String((req.body && req.body.review_note) || "").trim().slice(0, 500);
  if (status === "REJECTED" && !note)
    return res.status(400).json({ error: "Say why it was rejected so the client can fix it" });

  try {
    const template = await Template.findOneAndUpdate(
      { _id: id },
      {
        $set: {
          status,
          review_note: note,
          reviewed_at: new Date(),
          reviewed_by: (req.user && req.user.name) || "FlintBox team",
        },
      },
      { new: true }
    ).lean();
    if (!template) return res.status(404).json({ error: "Template not found" });

    const tenant = await Tenant.findById(template.tenant_id).select("name slug category").lean();
    notifyClient(req, template);
    console.log(`[PATCH /admin/templates] "${template.name}" (${tenant ? tenant.slug : "?"}) → ${status}`);
    return res.json({ template: serialize(template, tenant) });
  } catch (err) {
    console.error("[PATCH /admin/templates/:id] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update the template" });
  }
};

// PATCH /admin/templates/:id/deletion — settle a client's removal request.
// body: { approve: true }  → the template is gone for good (delete it on Meta first)
//       { approve: false } → the request is dropped and the template stays
const resolveDeletion = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: "Template not found" });

  const approve = req.body && req.body.approve === true;

  try {
    const template = await Template.findOne({ _id: id }).lean();
    if (!template) return res.status(404).json({ error: "Template not found" });
    if (!template.delete_requested)
      return res.status(400).json({ error: "This client has not asked for the template to be removed" });

    if (!approve) {
      const kept = await Template.findOneAndUpdate(
        { _id: id },
        { $set: { delete_requested: false, delete_requested_at: null } },
        { new: true }
      ).lean();
      const tenant = await Tenant.findById(kept.tenant_id).select("name slug category").lean();
      notifyClient(req, kept);
      console.log(`[PATCH /admin/templates/:id/deletion] kept "${kept.name}"`);
      return res.json({ template: serialize(kept, tenant) });
    }

    await Template.deleteOne({ _id: id });
    // The row goes first; a leftover image is tidier than a template that
    // survives because its image could not be reached.
    if (template.header && template.header.image) await removeStoredImage(template.header.image.url);
    notifyClient(req, template);
    console.log(`[PATCH /admin/templates/:id/deletion] deleted "${template.name}"`);
    return res.json({ deleted: true, _id: String(template._id) });
  } catch (err) {
    console.error("[PATCH /admin/templates/:id/deletion] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to settle the removal request" });
  }
};

module.exports = { listAllTemplates, reviewTemplate, resolveDeletion };
