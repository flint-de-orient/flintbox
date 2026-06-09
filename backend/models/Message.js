const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const messageSchema = new mongoose.Schema({
  tenant_id: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  email:     { type: String, required: true, trim: true },
  name:      { type: String, required: true, trim: true },
  sender:    { type: String, enum: ["user", "ai"], required: true },
  message:   { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
});

messageSchema.index({ tenant_id: 1, email: 1, timestamp: 1 });
messageSchema.plugin(tenantPlugin);

module.exports = mongoose.model("Message", messageSchema, "messages");
