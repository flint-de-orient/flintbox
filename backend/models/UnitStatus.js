const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// Full real-estate unit inventory (flats + plots), per tenant.
// Seeded from the project detail sheets; `sold` is toggled by the tenant admin
// from the Listings page. One document per unit.
const unitStatusSchema = new mongoose.Schema(
  {
    tenant_id:    { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug:  { type: String, default: "", index: true },

    // ── Identity ──
    project:      { type: String, required: true }, // slug: "aponjon" | "4th-avenue" | "green-vista"
    project_name: { type: String, default: "" },
    block:        { type: String, default: "" },    // "A".."F", or "—" for a single tower
    floor:        { type: Number, default: null },  // flats only
    unit:         { type: String, required: true }, // flat/plot identifier
    type:         { type: String, default: "" },    // "2BHK" | "3BHK" | "Commercial" | "Comm./Resid."
    sold:         { type: Boolean, default: false },

    // ── Areas (flats) ──
    carpet:        { type: String, default: "" },
    covered:       { type: String, default: "" },
    super_builtup: { type: String, default: "" },

    // ── Areas (plots) ──
    plot_area_decimal: { type: Number, default: null },
    plot_area_sqft:    { type: String, default: "" },

    // ── Pricing ──
    facing:                { type: String, default: "" }, // PLC / facing
    rate_per_decimal:      { type: Number, default: null },
    base_price:            { type: Number, default: null },
    price_value:           { type: Number, default: null }, // all-inclusive numeric
    price:                 { type: String, default: "" },   // formatted display price
    price_without_parking: { type: Number, default: null },
    car_parking:           { type: Number, default: null },
    govt_deposit:          { type: Number, default: null },
    extra_charges:         { type: Number, default: null },

    // ── Project-level info carried on each unit ──
    structure:  { type: String, default: "" },
    specs:      { type: String, default: "" },
    distances:  { type: String, default: "" },
    location:   { type: String, default: "" },
    developer:  { type: String, default: "" },
    amenities:  { type: String, default: "" },
    images:     { type: [String], default: [] },
  },
  { timestamps: true }
);

// One document per unit within a tenant.
unitStatusSchema.index({ tenant_id: 1, project: 1, block: 1, unit: 1 }, { unique: true });

unitStatusSchema.plugin(tenantPlugin);

module.exports = mongoose.models.UnitStatus || mongoose.model("UnitStatus", unitStatusSchema, "unit_status");
