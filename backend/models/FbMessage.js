const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const fbMessageSchema = new mongoose.Schema({
  tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  sender_id: { type: String, required: true, trim: true },
  name:      { type: String, default: "", trim: true },
  sender:    { type: String, enum: ["user", "ai"], required: true },
  message:   { type: String, default: "" },
  image:     { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
}, { collection: "fb_messages" });

fbMessageSchema.index({ tenant_id: 1, sender_id: 1, timestamp: 1 });
fbMessageSchema.plugin(tenantPlugin);

module.exports = mongoose.model("FbMessage", fbMessageSchema);
