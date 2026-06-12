const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const ContactStatus = require("../models/ContactStatus");

const router = express.Router();

// All routes are authenticated and auto-scoped to the caller's tenant.
router.use(requireAuthTenant);

// GET /contact-status[?channel=whatsapp] — statuses for this tenant
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.channel) filter.channel = req.query.channel;
    const rows = await ContactStatus.find(filter)
      .select("channel contactId contacted contactedAt contactedBy status note notes -_id");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /contact-status — upsert a contact's follow-up state.
// body: { channel, contactId, status?, note?, contacted?, contactedBy? }
const ALLOWED_STATUS = ["not_contacted", "contacted", "closed_won", "closed_lost"];
router.post("/", async (req, res) => {
  try {
    const { channel, contactId } = req.body;
    if (!channel || !contactId)
      return res.status(400).json({ error: "channel and contactId are required" });

    const set = {};
    if (req.body.status !== undefined && ALLOWED_STATUS.includes(req.body.status))
      set.status = req.body.status;
    if (req.body.note !== undefined) set.note = String(req.body.note);
    if (Array.isArray(req.body.notes)) {
      set.notes = req.body.notes.map((n) => ({
        text:   String(n.text || ""),
        author: String(n.author || ""),
        at:     n.at ? new Date(n.at) : new Date(),
        type:   String(n.type || "message"),
      }));
    }
    if (req.body.contacted !== undefined) {
      set.contacted = !!req.body.contacted;
      set.contactedAt = req.body.contacted ? new Date() : null;
    }
    if (req.body.contactedBy !== undefined)
      set.contactedBy = String(req.body.contactedBy || "").trim();

    const doc = await ContactStatus.findOneAndUpdate(
      { channel, contactId },
      { $set: set },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
