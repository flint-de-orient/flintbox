const mongoose = require("mongoose");

const instaMessageSchema = new mongoose.Schema({
  sender_id: { type: String, required: true, trim: true },
  name:      { type: String, default: "", trim: true },
  sender:    { type: String, enum: ["user", "ai"], required: true },
  message:   { type: String, default: "" },
  image:     { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
}, { collection: "insta_messages" });

instaMessageSchema.index({ sender_id: 1, timestamp: 1 });

module.exports = mongoose.model("InstaMessage", instaMessageSchema);
