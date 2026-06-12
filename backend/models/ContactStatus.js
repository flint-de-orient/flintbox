const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// Tracks whether a contact has been reached out to (e.g. the team called the
// WhatsApp number). One row per contact per channel, scoped to the tenant.
const contactStatusSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    channel:     { type: String, required: true },
    contactId:   { type: String, required: true }, // e.g. the WhatsApp number
    contacted:   { type: Boolean, default: false },
    contactedAt: { type: Date, default: null },
    contactedBy: { type: String, default: "" },
  },
  { timestamps: true, collection: "contact_status" }
);

contactStatusSchema.index({ tenant_id: 1, channel: 1, contactId: 1 }, { unique: true });
contactStatusSchema.plugin(tenantPlugin);

module.exports = mongoose.model("ContactStatus", contactStatusSchema);
