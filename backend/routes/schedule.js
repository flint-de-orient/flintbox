const express  = require("express");
const mongoose = require("mongoose");
const Schedule = require("../models/Schedule");
const SlotSetting = require("../models/SlotSetting");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const router   = express.Router();

// ── Chamber slot helpers (doctor tenant) ─────────────────────────────────────
// Only the /chambers, /availability and /settings routes below use these. Every
// other tenant's bookings carry no chamber, so nothing here touches them.
const toMinutes = (t) => {
  const [h, m] = String(t || "").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const minutesToLabel = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${ampm}`;
};
// Expand a setting (start→end every slotMinutes) into slot labels like "10:30 AM".
const expandSlots = ({ startTime, endTime, slotMinutes }) => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  const step = slotMinutes > 0 ? slotMinutes : 30;
  const out = [];
  for (let t = start; t < end; t += step) out.push({ mins: t, label: minutesToLabel(t) });
  return out;
};

// Public form. Tenant comes from tenant_slug in the body (the form sends it,
// derived from the per-tenant link e.g. /schedule?tenant=nawjan). No login.
router.post("/", resolveInboundTenant(null), async (req, res) => {
    const { name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project, chamber, status } = req.body;
  // Only name + phone are universally required (easymakan site-visit form has no email/course).
  if (!name || !phone)
    return res.status(400).json({ error: "name and phone are required" });
  try {
    // Doctor tenant only: two patients must not hold the same chamber + date +
    // time. Tenants that send no chamber skip this entirely, so their booking
    // behaviour is unchanged.
    if (chamber && visit_date && visit_time) {
      const clash = await Schedule.findOne({ chamber, visit_date, visit_time }).lean();
      if (clash) return res.status(409).json({ error: "That slot was just booked. Please pick another time." });
    }
    // tenant_id stamped by tenantPlugin from the resolved context;
    // tenant_slug stored too (resolved tenant on req.tenant, e.g. "nawjan").
    const entry = await Schedule.create({
      name, dob, gender, phone, email, address, pincode, course, qualification, visit_date, visit_time, project, chamber,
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

// ── Doctor tenant: chamber availability ──────────────────────────────────────
// All four routes below are scoped to the caller's tenant (public ones via
// resolveInboundTenant + tenant_slug, admin ones via the auth middleware), so a
// clinic's chambers are never visible to another tenant.

// Public: chambers the doctor has configured any availability for.
router.get("/chambers", resolveInboundTenant(null), async (req, res) => {
  try {
    const settings = await SlotSetting.find({}, "chamber").lean();
    const chambers = [...new Set(settings.map((s) => s.chamber).filter(Boolean))].sort();
    return res.json({ chambers });
  } catch (err) {
    console.error("[GET /api/schedule/chambers] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load chambers" });
  }
});

// Public: availability for a chamber + date = configured slots minus booked ones.
// Matches one-off blocks on this exact date AND weekly blocks for its weekday.
router.get("/availability", resolveInboundTenant(null), async (req, res) => {
  const { date, chamber } = req.query;
  if (!date || !chamber) return res.status(400).json({ error: "date and chamber are required" });
  try {
    const [y, mo, d] = String(date).split("-").map(Number);
    const weekday = new Date(y, (mo || 1) - 1, d || 1).getDay(); // 0=Sun .. 6=Sat
    const settings = await SlotSetting.find({ chamber, $or: [{ date }, { weekday }] }).lean();
    // Merge + de-dupe all slots configured for this chamber/date.
    const map = new Map();
    settings.forEach((s) => expandSlots(s).forEach((slot) => map.set(slot.mins, slot.label)));
    const allSlots = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([mins, label]) => ({ mins, label }));

    const booked = (await Schedule.find({ visit_date: date, chamber }, "visit_time").lean())
      .map((e) => e.visit_time).filter(Boolean);

    const slots = allSlots.map((s) => ({ time: s.label, mins: s.mins, booked: booked.includes(s.label) }));
    return res.json({ slots, booked });
  } catch (err) {
    console.error("[GET /api/schedule/availability] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load availability" });
  }
});

// Admin: list the tenant's configured availability blocks.
router.get("/settings", requireAuthTenant, async (req, res) => {
  try {
    const settings = await SlotSetting.find().sort({ date: 1, chamber: 1, startTime: 1 });
    return res.json(settings);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Admin: add availability. A chamber block can hold several time ranges (e.g.
// 8–12 AM and 2–5 PM) and applies EITHER every week on the given `weekdays`
// (recurring) OR on a single `date`. Each (weekday|date) × range becomes its own
// document; /availability merges them back together for any matching date.
router.post("/settings", requireAuthTenant, async (req, res) => {
  const { chamber, date, slotMinutes } = req.body;

  let ranges = Array.isArray(req.body.ranges) ? req.body.ranges : null;
  if (!ranges && req.body.startTime && req.body.endTime)
    ranges = [{ startTime: req.body.startTime, endTime: req.body.endTime }];

  const weekdays = Array.isArray(req.body.weekdays)
    ? [...new Set(req.body.weekdays.map(Number).filter((d) => d >= 0 && d <= 6))]
    : [];
  const useWeekly = weekdays.length > 0;

  if (!chamber || !Array.isArray(ranges) || ranges.length === 0 || (!useWeekly && !date))
    return res.status(400).json({ error: "chamber, day(s) and at least one time range are required" });

  for (const r of ranges) {
    if (!r || !r.startTime || !r.endTime)
      return res.status(400).json({ error: "each time range needs a start and end time" });
    if (toMinutes(r.endTime) <= toMinutes(r.startTime))
      return res.status(400).json({ error: "each end time must be after its start time" });
  }

  try {
    const step = Number(slotMinutes) || 30;
    const slug = req.tenant?.slug || "";
    const base = (extra, r) => ({
      chamber: String(chamber).trim(),
      startTime: r.startTime,
      endTime: r.endTime,
      slotMinutes: step,
      tenant_slug: slug,
      ...extra,
    });
    const docs = useWeekly
      ? weekdays.flatMap((wd) => ranges.map((r) => base({ weekday: wd, date: "" }, r)))
      : ranges.map((r) => base({ date, weekday: null }, r));
    const created = await SlotSetting.insertMany(docs);
    return res.status(201).json({ message: "Slot settings saved", data: created });
  } catch (err) {
    console.error("[POST /api/schedule/settings] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to save slot setting" });
  }
});

router.delete("/settings/:id", requireAuthTenant, async (req, res) => {
  try {
    const deleted = await SlotSetting.findOneAndDelete({ _id: req.params.id });
    if (!deleted) return res.status(404).json({ error: "Setting not found" });
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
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
  "name", "phone", "project", "visit_date", "visit_time", "status", "chamber",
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
    // Doctor tenant: an edit must not move a booking onto a slot another patient
    // already holds. Only applies once a chamber is involved.
    const chamber = "chamber" in updates ? updates.chamber : undefined;
    if (chamber && updates.visit_date && updates.visit_time) {
      const clash = await Schedule.findOne({
        _id: { $ne: id }, chamber, visit_date: updates.visit_date, visit_time: updates.visit_time,
      }).lean();
      if (clash) return res.status(409).json({ error: "That slot is already booked. Pick another time." });
    }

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

// DELETE /api/schedule/:id → cancel a booking. Authenticated; the tenant plugin
// scopes the query, so an admin can only ever cancel their own tenant's rows.
router.delete("/:id", requireAuthTenant, async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id))
    return res.status(400).json({ error: "Invalid id" });
  try {
    const booking = await Schedule.findOne({ _id: id });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    // A finished consultation / visit is a record of something that happened —
    // it can be reopened by editing its status, but not deleted outright.
    if (booking.status === "Completed")
      return res.status(409).json({ error: "Completed appointments can't be cancelled" });
    await booking.deleteOne();
    return res.json({ success: true });
  } catch (err) {
    console.error("[DELETE /api/schedule/:id] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to cancel booking" });
  }
});

module.exports = router;
