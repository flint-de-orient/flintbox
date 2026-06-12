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
      .select("channel contactId contacted contactedAt contactedBy -_id");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /contact-status — mark a contact contacted / not contacted (upsert)
// body: { channel, contactId, contacted, contactedBy? }
router.post("/", async (req, res) => {
  try {
    const { channel, contactId, contacted } = req.body;
    if (!channel || !contactId)
      return res.status(400).json({ error: "channel and contactId are required" });

    const isContacted = !!contacted;
    const doc = await ContactStatus.findOneAndUpdate(
      { channel, contactId },
      {
        $set: {
          contacted:   isContacted,
          contactedAt: isContacted ? new Date() : null,
          contactedBy: isContacted ? String(req.body.contactedBy || "").trim() : "",
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
