const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// A WhatsApp message template, shaped the way Meta's template manager shapes one:
// an optional header, a body carrying {{1}}-style variables, an optional footer,
// and up to three buttons. Stored per client in the `templates` collection.

const fileSchema = new mongoose.Schema(
  {
    url:  { type: String, required: true },
    name: { type: String, default: "" },
    mime: { type: String, default: "" },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const buttonSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["QUICK_REPLY", "URL", "PHONE_NUMBER"], required: true },
    text: { type: String, required: true, trim: true },   // the label, max 25 chars
    url:          { type: String, default: "", trim: true }, // URL buttons
    phone_number: { type: String, default: "", trim: true }, // call buttons
  },
  { _id: false }
);

const templateSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug: { type: String, default: "", index: true },

    // Meta's own naming rule: lowercase letters, digits and underscores.
    name:     { type: String, required: true, trim: true },
    category: { type: String, enum: ["MARKETING", "UTILITY", "AUTHENTICATION"], default: "MARKETING" },
    language: { type: String, default: "en", trim: true },

    header: {
      format: { type: String, enum: ["NONE", "TEXT", "IMAGE"], default: "NONE" },
      text:   { type: String, default: "", trim: true },
      image:  { type: fileSchema, default: null },
    },

    body:   { type: String, required: true },  // may contain {{1}}, {{2}} …
    footer: { type: String, default: "", trim: true },

    buttons: { type: [buttonSchema], default: [] },

    // Example values for each variable — what the preview shows, and what Meta
    // asks for when a template is submitted.
    samples: {
      header: { type: [String], default: [] },
      body:   { type: [String], default: [] },
    },

    // Review state, driven by the FlintBox team from the admin panel. A client
    // submits; the team marks it in progress, then approved or rejected.
    status: {
      type: String,
      enum: ["SUBMITTED", "IN_PROGRESS", "APPROVED", "REJECTED"],
      default: "SUBMITTED",
      index: true,
    },
    review_note: { type: String, default: "" },   // what the team told the client
    reviewed_at: { type: Date, default: null },
    reviewed_by: { type: String, default: "" },

    // A client cannot remove a template on its own: an approved one also lives
    // on Meta, so deleting here alone would leave the two out of step. Asking
    // raises this flag, and the team deletes it on Meta and then for good.
    delete_requested:    { type: Boolean, default: false, index: true },
    delete_requested_at: { type: Date, default: null },
  },
  { timestamps: true, collection: "templates" }
);

// Lookup by name within a client. NOT unique: a client may keep several
// templates under one name — a seasonal rewrite, one per language — and tell
// them apart by what is inside. (Meta itself wants one name per WhatsApp
// account, so two templates sharing a name cannot both live there.)
templateSchema.index({ tenant_id: 1, name: 1 });

templateSchema.plugin(tenantPlugin);

module.exports = mongoose.model("Template", templateSchema);
