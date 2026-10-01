const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const ContactStatus = require("../models/ContactStatus");
const { customerFromWonContact } = require("../controllers/customerController");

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

// GET /contact-status/reminders — call-backs scheduled on notes, within a ±2 day
// window. Deliberately wide: the caller decides what is "due" and what has
// expired in ITS OWN timezone, because "until the end of that day" means the
// user's day, which the server cannot know.
// Declared before any /:param route so "reminders" isn't read as a parameter.
router.get("/reminders", async (req, res) => {
  try {
    const from = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const to   = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    const rows = await ContactStatus.find({ "notes.followUpAt": { $gte: from, $lte: to } })
      .select("channel contactId contactName notes -_id")
      .lean();

    const reminders = [];
    for (const row of rows) {
      for (const n of row.notes || []) {
        if (!n.followUpAt) continue;
        const at = new Date(n.followUpAt);
        if (isNaN(at.getTime()) || at < from || at > to) continue;   // other notes on the same contact
        reminders.push({
          channel:     row.channel,
          contactId:   row.contactId,
          contactName: row.contactName || "",
          followUpAt:  at.toISOString(),
          text:        n.text || "",
        });
      }
    }
    reminders.sort((a, b) => new Date(a.followUpAt) - new Date(b.followUpAt));
    res.json(reminders);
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
      set.notes = req.body.notes.map((n) => {
        // Ignore an unparseable follow-up rather than storing Invalid Date.
        const followUp = n.followUpAt ? new Date(n.followUpAt) : null;
        return {
          text:       String(n.text || ""),
          author:     String(n.author || ""),
          at:         n.at ? new Date(n.at) : new Date(),
          type:       String(n.type || "message"),
          followUpAt: followUp && !isNaN(followUp.getTime()) ? followUp : null,
        };
      });
    }
    if (req.body.contacted !== undefined) {
      set.contacted = !!req.body.contacted;
      set.contactedAt = req.body.contacted ? new Date() : null;
    }
    if (req.body.contactedBy !== undefined)
      set.contactedBy = String(req.body.contactedBy || "").trim();
    // Only overwrite a stored name with a real one — an empty value from a
    // caller that doesn't know the name must not wipe it.
    if (String(req.body.contactName || "").trim())
      set.contactName = String(req.body.contactName).trim();

    const doc = await ContactStatus.findOneAndUpdate(
      { channel, contactId },
      { $set: set },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    // A won deal is an existing customer from now on, so it gets a row in
    // Customers. Deliberately awaited but never allowed to fail this request.
    if (set.status === "closed_won") {
      await customerFromWonContact({
        channel,
        contactId,
        contactName: doc.contactName,
        tenantSlug: req.tenant && req.tenant.slug,
      });
    }

    // A note may carry a new call-back time; nudge every open dashboard for
    // this tenant so the bell refreshes instead of waiting for its next poll.
    const io = req.app.get("io");
    if (io && req.tenant?._id) {
      io.to(`tenant:${String(req.tenant._id)}`).emit("contact_status_updated", { channel, contactId });
    }

    res.json({ success: true, data: doc });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
