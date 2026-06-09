const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const userSessionSchema = new mongoose.Schema(
  {
    tenant_id:    { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    number:       { type: String, required: true, trim: true },
    name:         { type: String, default: "", trim: true },
    sessionData:  { type: mongoose.Schema.Types.Mixed, default: {} },
    lastActivity: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "user_sessions" }
);

// number is unique PER TENANT (two tenants may legitimately have the same number).
userSessionSchema.index({ tenant_id: 1, number: 1 }, { unique: true });
userSessionSchema.plugin(tenantPlugin);

module.exports = mongoose.model("UserSession", userSessionSchema);
