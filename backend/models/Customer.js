const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// An EXISTING customer of the client — not a fresh lead.
//
// Rows arrive three ways: added by hand, bulk-imported from a spreadsheet, or
// carried over automatically when a contact is marked "closed won" in Contacts.
// `customer_id` is the same identity the inbox uses (a 12-digit WhatsApp number
// like 919876543210), so a customer can be opened straight in the chat.

// One note on a customer's timeline. Same shape as ContactStatus notes, so the
// two read the same way. `type` is a plain field name here, hence its own schema.
const noteSchema = new mongoose.Schema(
  {
    text:   { type: String, default: "" },
    author: { type: String, default: "" },
    at:     { type: Date, default: Date.now },
    type:   { type: String, default: "message" }, // call | message | email
  },
  { _id: false }
);

const customerSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug: { type: String, default: "", index: true },

    channel:       { type: String, enum: ["whatsapp", "facebook", "instagram", "email"], default: "whatsapp", index: true },
    customer_name: { type: String, default: "", trim: true },
    customer_id:   { type: String, required: true, trim: true }, // WhatsApp number / handle / email

    email:   { type: String, default: "", trim: true, lowercase: true },
    company: { type: String, default: "", trim: true },

    note:  { type: String, default: "" },        // the one-line note from the form or import
    notes: { type: [noteSchema], default: [] },  // everything added afterwards

    // Where the row came from, so an import can be told from a won deal.
    source: { type: String, enum: ["manual", "import", "won"], default: "manual", index: true },
  },
  { timestamps: true, collection: "customers" }
);

// One row per identity per channel, within a tenant.
customerSchema.index({ tenant_id: 1, channel: 1, customer_id: 1 }, { unique: true });

customerSchema.plugin(tenantPlugin);

module.exports = mongoose.model("Customer", customerSchema);
