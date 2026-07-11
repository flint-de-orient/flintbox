const express = require("express");
const UnitStatus = require("../models/UnitStatus");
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

// GET /unit-status  → the full unit inventory for the logged-in tenant.
// Auto-scoped to the tenant by the Mongoose tenant plugin (via requireAuthTenant).
// Seeded from the project detail sheets by scripts/seedEasymakanUnits.js.
router.get("/", requireAuthTenant, async (req, res) => {
  try {
    const units = await UnitStatus.find({})
      .select("-tenant_id -__v")
      .sort({ project: 1, block: 1, floor: 1, unit: 1 })
      .lean();
    return res.json(units);
  } catch (err) {
    console.error("[GET /unit-status] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load units" });
  }
});

// PATCH /unit-status/:id  → update any editable field(s) of one unit.
// Body: a partial unit, e.g. { carpet: "790" } or { block: "B", unit: "BL-B 1-01" }.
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
    // The tenant plugin adds tenant_id to the filter, so a unit from another
    // tenant can never be reached by id.
    const doc = await UnitStatus.findOneAndUpdate(
      { _id: req.params.id },
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select("-tenant_id -__v")
      .lean();

    if (!doc) return res.status(404).json({ error: "Unit not found" });
    return res.json({ success: true, data: doc });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Another unit already uses that block + unit" });
    }
    console.error("[PATCH /unit-status/:id] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update unit" });
  }
});

module.exports = router;
