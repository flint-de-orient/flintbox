const mongoose = require("mongoose");

const userSessionSchema = new mongoose.Schema(
  {
    number:       { type: String, required: true, trim: true, unique: true, index: true },
    name:         { type: String, default: "", trim: true },
    sessionData:  { type: mongoose.Schema.Types.Mixed, default: {} },
    lastActivity: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "user_sessions" }
);

module.exports = mongoose.model("UserSession", userSessionSchema);
