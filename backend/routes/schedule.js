const express  = require("express");
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const router   = express.Router();

// Public form. Tenant comes from tenant_slug in the body (the form sends it,
// derived from the per-tenant link e.g. /schedule?tenant=nawjan). No login.
router.post("/", resolveInboundTenant(null), async (req, res) => {
    const { name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project, status } = req.body;
  // Only name + phone are universally required (easymakan site-visit form has no email/course).
  if (!name || !phone)
    return res.status(400).json({ error: "name and phone are required" });
  try {
    // tenant_id stamped by tenantPlugin from the resolved context;
    // tenant_slug stored too (resolved tenant on req.tenant, e.g. "nawjan").
    const entry = await Schedule.create({
      name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project,
      // Only an admin adding a past walk-in sends this; the public form never does.
      status: status === "Completed" ? "Completed" : "Pending",
      tenant_slug: req.tenant?.slug || req.body.tenant_slug || "",
    });
    // Tell every open dashboard for this tenant, so the notification bell picks
    // a new booking up without waiting for its next poll.
    const io = req.app.get("io");
    if (io && req.tenant?._id) {
      io.to(`tenant:${String(req.tenant._id)}`).emit("schedule_booked", {
        _id: entry._id, name: entry.name, phone: entry.phone,
        project: entry.project, visit_date: entry.visit_date, visit_time: entry.visit_time,
      });
    }

    console.log("[POST /api/schedule] Saved:", entry._id);
    return res.status(201).json({ message: "Application saved", data: entry });
  } catch (err) {
    console.error("[POST /api/schedule] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to save application" });
  }
});

// GET /api/schedule/reminders — site visits booked for around now (±2 days),
// so the notification bell can surface the ones happening today. The window is
// wide on purpose: the caller decides what counts as "today" in ITS OWN
// timezone. visit_date is stored as ISO "YYYY-MM-DD", so a string range works.
// Declared before any /:id route so "reminders" isn't read as an id.
router.get("/reminders", requireAuthTenant, async (req, res) => {
  try {
    const day = (offset) => {
      const d = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const entries = await Schedule.find({ visit_date: { $gte: day(-2), $lte: day(2) } })
      .select("name phone project visit_date visit_time status")
      .sort({ visit_date: 1 })
      .lean();
    return res.json(entries);
  } catch (err) {
    return res.status(500).json({ error: err.message });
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
  "name", "phone", "project", "visit_date", "visit_time", "status",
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
  if ("status" in updates && !["Pending", "Completed"].includes(updates.status))
    return res.status(400).json({ error: "status must be Pending or Completed" });

  try {
    const updated = await Schedule.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Booking not found" });

    // If the running process compiled the Schedule schema BEFORE status existed,
    // mongoose strips it from the $set in strict mode and still resolves fine —
    // the edit would look saved but never reach Mongo. Say so instead.
    if ("status" in updates && updated.status !== updates.status) {
      console.error("[PATCH /api/schedule] status was dropped — stale Schedule schema; restart the server.");
      return res.status(500).json({ error: "Status did not save. Restart the backend so it picks up the status field." });
    }

    // An edited visit date/time changes what the bell should show.
    const io = req.app.get("io");
    if (io && req.tenant?._id) {
      io.to(`tenant:${String(req.tenant._id)}`).emit("schedule_booked", {
        _id: updated._id, name: updated.name, phone: updated.phone,
        project: updated.project, visit_date: updated.visit_date, visit_time: updated.visit_time,
      });
    }

    console.log("[PATCH /api/schedule] Updated:", updated._id);
    return res.json(updated);
  } catch (err) {
    console.error("[PATCH /api/schedule] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update booking" });
  }
});

module.exports = router;
