const express = require("express");
const { allModels } = require("../models/projectUnits");
const requireAuthTenant = require("../middleware/tenant");

const router = express.Router();

// Fields the Listings UI is allowed to edit. Anything else (tenant_id, project
// slug, timestamps) is off-limits so a client can't move a unit across tenants.
const EDITABLE = [
  "project_name", "block", "floor", "unit", "type", "sold",
  "carpet", "covered", "super_builtup",
  "plot_area_decimal", "plot_area_sqft",
  "facing", "rate_per_decimal", "base_price", "price",
  "price_without_parking", "car_parking", "govt_deposit", "extra_charges",
  "structure", "specs", "distances", "location", "developer", "amenities",
];
const NUMERIC = new Set([
  "floor", "plot_area_decimal", "rate_per_decimal", "base_price",
  "price_without_parking", "car_parking", "govt_deposit", "extra_charges",
]);

const sortUnits = (a, b) =>
  (a.project || "").localeCompare(b.project || "") ||
  (a.block || "").localeCompare(b.block || "") ||
  (a.floor ?? 0) - (b.floor ?? 0) ||
  (a.unit || "").localeCompare(b.unit || "");

// GET /unit-status  → the full inventory for this tenant, merged across the
// per-project collections (4th_avenue, aponjon, green_vista).
router.get("/", requireAuthTenant, async (req, res) => {
  try {
    const perProject = await Promise.all(
      allModels().map((M) => M.find({}).select("-tenant_id -__v").lean())
    );
    return res.json(perProject.flat().sort(sortUnits));
  } catch (err) {
    console.error("[GET /unit-status] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load units" });
  }
});

// PATCH /unit-status/:id  → update editable field(s) of one unit. The unit may
// live in any of the per-project collections, so we try each until we hit it.
router.patch("/:id", requireAuthTenant, async (req, res) => {
  const body = req.body || {};
  const updates = {};

  for (const key of EDITABLE) {
    if (!(key in body)) continue;
    let value = body[key];
    if (NUMERIC.has(key)) {
      value = value === "" || value === null || value === undefined ? null : Number(value);
      if (value !== null && Number.isNaN(value)) {
        return res.status(400).json({ error: `${key} must be a number` });
      }
    } else if (key === "sold") {
      value = !!value;
    } else {
      value = String(value);
    }
    updates[key] = value;
  }

  if (!Object.keys(updates).length) {
    return res.status(400).json({ error: "No editable fields supplied" });
  }

  try {
    for (const M of allModels()) {
      // The tenant plugin scopes each query, so cross-tenant ids can't be reached.
      const doc = await M.findOneAndUpdate(
        { _id: req.params.id },
        { $set: updates },
        { new: true, runValidators: true }
      )
        .select("-tenant_id -__v")
        .lean();
      if (doc) return res.json({ success: true, data: doc });
    }
    return res.status(404).json({ error: "Unit not found" });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Another unit already uses that block + unit" });
    }
    console.error("[PATCH /unit-status/:id] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update unit" });
  }
});

module.exports = router;
