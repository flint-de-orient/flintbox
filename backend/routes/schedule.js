const express  = require("express");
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

module.exports = router;
