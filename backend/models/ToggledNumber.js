const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// The header switch state for one WhatsApp number.
//
// ON is the DEFAULT, so a number with no row here is on. A row is written the
// first time someone flips the switch, and `enabled` carries the state from then
// on. An external consumer (n8n) reads it as:
//
//     no row, or enabled: true   → this person is ON
//     enabled: false             → this person is OFF
const toggledNumberSchema = new mongoose.Schema(
  {
    tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    number:    { type: String, required: true, trim: true },
    enabled:   { type: Boolean, default: true },
  },
  { timestamps: true, collection: "toggled_numbers" }
);

// One row per number per tenant — the upsert on switch-on relies on this.
toggledNumberSchema.index({ tenant_id: 1, number: 1 }, { unique: true });
toggledNumberSchema.plugin(tenantPlugin);

module.exports = mongoose.models.ToggledNumber || mongoose.model("ToggledNumber", toggledNumberSchema);
