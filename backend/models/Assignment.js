const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const assignmentSchema = new mongoose.Schema({
  tenant_id:  { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  contactId:  { type: String, required: true },
  channel:    { type: String, required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

// A contact is assigned at most once per channel, scoped to its tenant.
assignmentSchema.index({ tenant_id: 1, contactId: 1, channel: 1 }, { unique: true });
assignmentSchema.plugin(tenantPlugin);

module.exports = mongoose.model("Assignment", assignmentSchema);
