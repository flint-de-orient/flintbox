const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// One note in a lead's follow-up timeline. Declared as its own schema so the
// field literally named "type" (call/message/email) isn't mistaken by Mongoose
// for a SchemaType declaration.
const noteSchema = new mongoose.Schema(
  {
    text:   { type: String, default: "" },
    author: { type: String, default: "" },
    at:     { type: Date },
    type:   { type: String, default: "message" }, // call | message | email
    // When the contact asked to be called back. Optional — `at` is when the note
    // was written, this is a future appointment.
    followUpAt: { type: Date, default: null },
  },
  { _id: false }
);

// Tracks a contact's follow-up state (per channel, per tenant).
const contactStatusSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    channel:     { type: String, required: true },
    contactId:   { type: String, required: true }, // e.g. the WhatsApp number
    contactName: { type: String, default: "" },    // shown on call-back reminders
    contacted:   { type: Boolean, default: false },
    contactedAt: { type: Date, default: null },
    contactedBy: { type: String, default: "" },
    status:      { type: String, enum: ["not_contacted", "contacted", "closed_won", "closed_lost"], default: "not_contacted" },
    note:        { type: String, default: "" }, // legacy single note (kept for back-compat)
    notes:       { type: [noteSchema], default: [] },
  },
  { timestamps: true, collection: "contact_status" }
);

contactStatusSchema.index({ tenant_id: 1, channel: 1, contactId: 1 }, { unique: true });
contactStatusSchema.plugin(tenantPlugin);

module.exports = mongoose.model("ContactStatus", contactStatusSchema);
