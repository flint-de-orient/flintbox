const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// One scored lead per contact per tenant.
//
// `signals` is the important field: it holds what the model extracted from the
// conversation, and every numeric field below is derived from it by
// config/leadScoring.js. Retuning the scheme means re-running the scorer over
// stored signals — no conversations re-read, no extraction cost.
const leadScoreSchema = new mongoose.Schema(
  {
    tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    channel:   { type: String, default: "whatsapp", index: true },
    contactId: { type: String, required: true, trim: true },  // WhatsApp number
    contactName: { type: String, default: "" },

    lead_score:  { type: Number, default: 0, min: 0, max: 100, index: true },
    temperature: { type: String, enum: ["COLD", "WARM", "HOT", "PRIORITY_HOT", "CLOSED"], default: "COLD", index: true },
    crm_label:   { type: String, enum: ["COLD", "WARM", "HOT", "CLOSED"], default: "COLD", index: true },
    priority_hot: { type: Boolean, default: false },

    project_fit_score:      { type: Number, default: 0 },
    buying_intent_score:    { type: Number, default: 0 },
    trust_evaluation_score: { type: Number, default: 0 },
    visit_commitment_score: { type: Number, default: 0 },
    negative_adjustment:    { type: Number, default: 0 },

    configuration:   { type: String, default: "" },
    purpose:         { type: String, default: "" },
    budget:          { type: String, default: "" },
    size_preference: { type: String, default: "" },

    intent_level:  { type: String, default: "L1_CURIOUS" },
    visit_intent:  { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "LOW" },
    visit_status:  { type: String, enum: ["NOT_STARTED", "DISCUSSING", "SCHEDULED", "BOOKED", "VISITED"], default: "NOT_STARTED" },
    fit_status:    { type: String, enum: ["OK", "LOW"], default: "OK" },
    stage:         { type: String, default: "active" },
    human_handoff: { type: Boolean, default: false },

    key_objections:       { type: [String], default: [] },
    last_customer_intent: { type: String, default: "" },
    next_best_action:     { type: String, default: "" },

    // Raw extraction output — the input to scoreLead().
    signals: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Provenance, so a re-score can be told from a re-extraction.
    extraction_model:   { type: String, default: "" },
    messages_analysed:  { type: Number, default: 0 },
    last_message_at:    { type: Date, default: null },
    scored_at:          { type: Date, default: null },
  },
  { timestamps: true, collection: "lead_scores" }
);

leadScoreSchema.index({ tenant_id: 1, channel: 1, contactId: 1 }, { unique: true });
leadScoreSchema.plugin(tenantPlugin);

module.exports = mongoose.models.LeadScore || mongoose.model("LeadScore", leadScoreSchema);
