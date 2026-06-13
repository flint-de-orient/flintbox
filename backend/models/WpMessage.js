const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const wpMessageSchema = new mongoose.Schema({
  tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  number:    { type: String, required: true, trim: true },
  name:      { type: String, default: "", trim: true },
  sender:    { type: String, enum: ["user", "ai"], required: true },
  message:   { type: String, default: "" },
  image:     { type: String, default: null },
  button_text: { type: String, default: "" },
  button_url:  { type: String, default: "" },
  timestamp: { type: Date, default: Date.now },
});

wpMessageSchema.index({ tenant_id: 1, number: 1, timestamp: 1 });
wpMessageSchema.plugin(tenantPlugin);

module.exports = mongoose.model("WpMessage", wpMessageSchema, "wp_messages");
