const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema({
  contactId:  { type: String, required: true },
  channel:    { type: String, required: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

assignmentSchema.index({ contactId: 1, channel: 1 }, { unique: true });

module.exports = mongoose.model("Assignment", assignmentSchema);
