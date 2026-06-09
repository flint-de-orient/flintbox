const express     = require("express");
const UserSession = require("../models/UserSession");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");

const router = express.Router();

// User-sessions is an n8n-facing store (bot conversational state). It is not part
// of the frontend, so it resolves tenant the inbound way: n8n must send the tenant
// via x-tenant-id header or ?tenant_slug= (GET) / tenant_slug in body (POST/PATCH).
router.use(resolveInboundTenant(null));

const decodeNumber = (raw) => decodeURIComponent(String(raw || "").trim()).trim();

// GET /user-sessions — list all for this tenant (newest activity first)
router.get("/", async (req, res) => {
  try {
    const sessions = await UserSession.find().sort({ lastActivity: -1 });
    return res.json(sessions);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /user-sessions/:number — fetch one
router.get("/:number", async (req, res) => {
  try {
    const number = decodeNumber(req.params.number);
    if (!number) return res.status(400).json({ error: "number is required" });

    const session = await UserSession.findOne({ number });
    if (!session) return res.status(404).json({ error: "Session not found" });

    return res.json(session);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /user-sessions — upsert by number (replaces sessionData)
router.post("/", async (req, res) => {
  try {
    const number = decodeNumber(req.body.number);
    if (!number) return res.status(400).json({ error: "number is required" });

    const update = {
      number,
      lastActivity: new Date(),
    };
    if (req.body.name !== undefined)        update.name = String(req.body.name).trim();
    if (req.body.sessionData !== undefined) update.sessionData = req.body.sessionData;

    // tenant_id is injected into the filter by the plugin; the upsert inherits it.
    const session = await UserSession.findOneAndUpdate(
      { number },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.status(201).json({ success: true, data: session });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /user-sessions/:number — partial update (merges sessionData keys)
router.patch("/:number", async (req, res) => {
  try {
    const number = decodeNumber(req.params.number);
    if (!number) return res.status(400).json({ error: "number is required" });

    const session = await UserSession.findOne({ number });
    if (!session) return res.status(404).json({ error: "Session not found" });

    if (req.body.name !== undefined) session.name = String(req.body.name).trim();
    if (req.body.sessionData && typeof req.body.sessionData === "object") {
      session.sessionData = { ...(session.sessionData || {}), ...req.body.sessionData };
      session.markModified("sessionData");
    }
    session.lastActivity = new Date();

    await session.save();
    return res.json({ success: true, data: session });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /user-sessions/:number — remove a session
router.delete("/:number", async (req, res) => {
  try {
    const number = decodeNumber(req.params.number);
    if (!number) return res.status(400).json({ error: "number is required" });

    const result = await UserSession.deleteOne({ number });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Session not found" });

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
