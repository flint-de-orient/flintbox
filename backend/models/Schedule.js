const mongoose = require("mongoose");

const scheduleSchema = new mongoose.Schema(
  {
    name:          { type: String, required: true },
    dob:           { type: String, default: "" },
    gender:        { type: String, default: "" },
    phone:         { type: String, required: true },
    email:         { type: String, default: "" },
    address:       { type: String, default: "" },
    pincode:       { type: String, default: "" },
    course:        { type: String, default: "" },
    qualification: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Schedule || mongoose.model("Schedule", scheduleSchema, "shedule");
