const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const LeadScore = require("../models/LeadScore");

const router = express.Router();

// Authenticated and auto-scoped to the caller's tenant.
router.use(requireAuthTenant);

// GET /lead-scores[?temperature=HOT&channel=whatsapp&min=55&limit=200]
// Hottest first — the list a salesperson wants to work down.
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.channel) filter.channel = String(req.query.channel);
    if (req.query.temperature) {
      // Accepts HOT / WARM / COLD / CLOSED (crm_label) or PRIORITY_HOT.
      const wanted = String(req.query.temperature).toUpperCase();
      if (wanted === "PRIORITY_HOT") filter.temperature = "PRIORITY_HOT";
      else filter.crm_label = wanted;
    }
    if (req.query.min) filter.lead_score = { $gte: Number(req.query.min) || 0 };
    if (req.query.handoff === "true") filter.human_handoff = true;

    const limit = Math.min(Number(req.query.limit) || 500, 2000);
    const rows = await LeadScore.find(filter)
      .select("-signals -__v")   // signals are for re-scoring, not for the UI
      .sort({ lead_score: -1, updatedAt: -1 })
      .limit(limit)
      .lean();

    return res.json(rows);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /lead-scores/summary — counts per band, for a dashboard tile.
router.get("/summary", async (req, res) => {
  try {
    const rows = await LeadScore.aggregate([
      { $group: { _id: "$crm_label", count: { $sum: 1 }, avg: { $avg: "$lead_score" } } },
    ]);
    const summary = { HOT: 0, WARM: 0, COLD: 0, CLOSED: 0 };
    for (const row of rows) if (row._id in summary) summary[row._id] = row.count;
    const priority = await LeadScore.countDocuments({ temperature: "PRIORITY_HOT" });
    const handoff  = await LeadScore.countDocuments({ human_handoff: true });
    return res.json({ ...summary, PRIORITY_HOT: priority, human_handoff: handoff });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /lead-scores/:channel/:contactId — one lead, including the raw signals
// so you can see exactly which observations produced the score.
router.get("/:channel/:contactId", async (req, res) => {
  try {
    const row = await LeadScore.findOne({
      channel: String(req.params.channel),
      contactId: decodeURIComponent(req.params.contactId).trim(),
    }).select("-__v").lean();
    if (!row) return res.status(404).json({ error: "Not scored yet" });
    return res.json(row);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
