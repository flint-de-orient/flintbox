const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const ToggledNumber = require("../models/ToggledNumber");

const router = express.Router();

// All routes are authenticated and auto-scoped to the caller's tenant. No role
// check — every logged-in user can flip the switch.
router.use(requireAuthTenant);

// GET /toggled-numbers → [{ number, enabled }, …] for this tenant. Only numbers
// that have been flipped at least once appear; anything missing is ON, which is
// the default.
router.get("/", async (req, res) => {
  try {
    const rows = await ToggledNumber.find().select("number enabled -_id").lean();
    res.json(rows.map((r) => ({ number: r.number, enabled: r.enabled !== false })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /toggled-numbers { number, enabled } → set the switch. Upsert, so the row
// is created on the first flip and updated on every one after.
router.put("/", async (req, res) => {
  const number = String(req.body?.number ?? "").trim();
  if (!number) return res.status(400).json({ error: "number is required" });
  if (typeof req.body?.enabled !== "boolean")
    return res.status(400).json({ error: "enabled must be a boolean" });

  const enabled = req.body.enabled;
  try {
    await ToggledNumber.updateOne(
      { number },
      { $set: { enabled }, $setOnInsert: { number } },
      { upsert: true }
    );
    console.log(`[PUT /toggled-numbers] ${number} → ${enabled ? "ON" : "OFF"}`);
    res.json({ number, enabled });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
