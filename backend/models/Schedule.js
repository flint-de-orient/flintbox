const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const scheduleSchema = new mongoose.Schema(
  {
    tenant_id:     { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug:   { type: String, default: "", index: true },
    name:          { type: String, required: true },
    dob:           { type: String, default: "" },
    gender:        { type: String, default: "" },
    phone:         { type: String, required: true },
    email:         { type: String, default: "" },
    address:       { type: String, default: "" },
    pincode:       { type: String, default: "" },
    course:        { type: String, default: "" },
    qualification: { type: String, default: "" },
    visit_date:    { type: String, default: "" }, // easymakan site-visit booking
    visit_time:    { type: String, default: "" },
    project:       { type: String, default: "" }, // easymakan project of interest
    // doctor tenant: the chamber/clinic the appointment is booked at. Empty for
    // every other tenant, which is what keeps the slot lookups below tenant-safe.
    chamber:       { type: String, default: "" },
    // easymakan site-visit follow-up: has the visit actually happened?
    status:        { type: String, enum: ["Pending", "Completed"], default: "Pending" },
  },
  { timestamps: true }
);

scheduleSchema.plugin(tenantPlugin);

module.exports = mongoose.models.Schedule || mongoose.model("Schedule", scheduleSchema, "shedule");
