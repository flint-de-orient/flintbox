const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// What each client's AI work costs, kept one row per client per day per model.
//
// Rolled up rather than logged per call on purpose: a busy client makes
// thousands of calls a month, and the only questions anyone asks of this are
// "how much did this client use" and "how did that change" — both of which a
// daily total answers, at a fraction of the storage.
const aiUsageSchema = new mongoose.Schema(
  {
    tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },

    // Calendar day in the server's timezone, as YYYY-MM-DD — what the panel
    // groups by, and readable in the database without date maths.
    day: { type: String, required: true, index: true },

    // Which feature spent it. Only lead scoring today; anything added later
    // lands beside it instead of blurring into one number.
    feature: { type: String, default: "lead_score", index: true },
    model:   { type: String, default: "" },

    calls:         { type: Number, default: 0 },
    input_tokens:  { type: Number, default: 0 },
    output_tokens: { type: Number, default: 0 },
    total_tokens:  { type: Number, default: 0 },
    // Calls the provider rejected — they cost nothing but say something is wrong.
    failures:      { type: Number, default: 0 },
  },
  { timestamps: true, collection: "ai_usage" }
);

// One row per client per day per feature per model; the writer upserts on it.
aiUsageSchema.index({ tenant_id: 1, day: 1, feature: 1, model: 1 }, { unique: true });

aiUsageSchema.plugin(tenantPlugin);

module.exports = mongoose.model("AiUsage", aiUsageSchema);
