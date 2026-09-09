const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// A doctor's availability block for one CHAMBER: bookable slots run from startTime
// to endTime every slotMinutes. It applies EITHER on a specific `date` (one-off)
// OR every week on a `weekday` (recurring, e.g. every Saturday). The public booking
// page expands these into individual time slots and removes ones already taken.
const slotSettingSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug: { type: String, default: "", index: true },
    chamber:     { type: String, required: true, trim: true }, // clinic / chamber name
    date:        { type: String, default: "" },                // "YYYY-MM-DD" for a one-off block
    weekday:     { type: Number, default: null },              // 0=Sun .. 6=Sat for a weekly recurring block
    startTime:   { type: String, required: true },             // "10:00" (24h)
    endTime:     { type: String, required: true },             // "18:00" (24h)
    slotMinutes: { type: Number, default: 30 },                // slot length in minutes
  },
  { timestamps: true }
);

slotSettingSchema.index({ tenant_id: 1, chamber: 1, date: 1 });
slotSettingSchema.index({ tenant_id: 1, chamber: 1, weekday: 1 });
slotSettingSchema.plugin(tenantPlugin);

module.exports = mongoose.models.SlotSetting || mongoose.model("SlotSetting", slotSettingSchema, "slot_settings");
