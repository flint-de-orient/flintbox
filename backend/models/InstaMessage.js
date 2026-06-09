const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const instaMessageSchema = new mongoose.Schema({
  tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  sender_id: { type: String, required: true, trim: true },
  name:      { type: String, default: "", trim: true },
  sender:    { type: String, enum: ["user", "ai"], required: true },
  message:   { type: String, default: "" },
  image:     { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
}, { collection: "insta_messages" });

instaMessageSchema.index({ tenant_id: 1, sender_id: 1, timestamp: 1 });
instaMessageSchema.plugin(tenantPlugin);

module.exports = mongoose.model("InstaMessage", instaMessageSchema);
