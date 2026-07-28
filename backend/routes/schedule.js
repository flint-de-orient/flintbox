const express  = require("express");
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const router   = express.Router();

// Public form. Tenant comes from tenant_slug in the body (the form sends it,
// derived from the per-tenant link e.g. /schedule?tenant=nawjan). No login.
router.post("/", resolveInboundTenant(null), async (req, res) => {
    const { name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project } = req.body;
  // Only name + phone are universally required (easymakan site-visit form has no email/course).
  if (!name || !phone)
    return res.status(400).json({ error: "name and phone are required" });
  try {
    // tenant_id stamped by tenantPlugin from the resolved context;
    // tenant_slug stored too (resolved tenant on req.tenant, e.g. "nawjan").
    const entry = await Schedule.create({
      name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project,
      tenant_slug: req.tenant?.slug || req.body.tenant_slug || "",
    });
    console.log("[POST /api/schedule] Saved:", entry._id);
    return res.status(201).json({ message: "Application saved", data: entry });
  } catch (err) {
    console.error("[POST /api/schedule] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to save application" });
  }
});

// Admin view (Schedule Leads) — authenticated, auto-scoped to the admin's tenant.
router.get("/", requireAuthTenant, async (req, res) => {
  try {
    const entries = await Schedule.find().sort({ createdAt: -1 });
    return res.json(entries);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Fields the admin table is allowed to edit. Anything else (tenant_id,
// tenant_slug, timestamps) is off-limits so a client can't move a booking
// across tenants or forge its "Booked On" time.
const EDITABLE = [
  "name", "phone", "project", "visit_date", "visit_time",
  "dob", "gender", "email", "address", "pincode", "course", "qualification",
];

// PATCH /api/schedule/:id → edit one booking. Authenticated; the tenant plugin
// scopes the query, so an admin can only ever touch their own tenant's rows.
router.patch("/:id", requireAuthTenant, async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id))
    return res.status(400).json({ error: "Invalid id" });

  const body = req.body || {};
  const updates = {};
  for (const key of EDITABLE) {
    if (key in body) updates[key] = String(body[key] ?? "").trim();
  }
  if (!Object.keys(updates).length)
    return res.status(400).json({ error: "No editable fields provided" });

  // name and phone are required on the model — never let an edit blank them.
  if ("name" in updates && !updates.name)
    return res.status(400).json({ error: "name cannot be empty" });
  if ("phone" in updates && !updates.phone)
    return res.status(400).json({ error: "phone cannot be empty" });

  try {
    const updated = await Schedule.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Booking not found" });
    console.log("[PATCH /api/schedule] Updated:", updated._id);
    return res.json(updated);
  } catch (err) {
    console.error("[PATCH /api/schedule] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update booking" });
  }
});

module.exports = router;
