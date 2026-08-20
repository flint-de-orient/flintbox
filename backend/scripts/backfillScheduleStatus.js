// Give every existing site-visit booking an explicit status. New bookings get
// "Pending" from the schema default, but rows written before the field existed
// have no status at all — they only LOOK pending in the admin table. This puts
// the real value in the database so filters and exports see it too.
//
// SAFE: never deletes data; idempotent (only fills a missing status, and never
// touches a booking that already has one).
//
//   node scripts/backfillScheduleStatus.js
//
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const { runUnscoped } = require("../config/tenantContext");
const Schedule = require("../models/Schedule");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || "flintbox" });
    console.log(`✅ Connected → ${mongoose.connection.host} / ${mongoose.connection.db.databaseName}`);

    // This is maintenance across every tenant's bookings, so it runs unscoped.
    // The update itself uses the native driver, which bypasses tenantPlugin.
    await runUnscoped(async () => {
      const coll = Schedule.collection.collectionName;
      const r = await Schedule.collection.updateMany(
        { $or: [{ status: { $exists: false } }, { status: null }, { status: "" }] },
        { $set: { status: "Pending" } }
      );
      console.log(`  · ${coll}: set status="Pending" on ${r.modifiedCount}/${r.matchedCount} bookings`);

      const completed = await Schedule.collection.countDocuments({ status: "Completed" });
      const pending   = await Schedule.collection.countDocuments({ status: "Pending" });
      console.log(`  · ${coll}: now ${pending} pending, ${completed} completed`);
    });

    console.log("\n✅ Backfill complete. No data was deleted.");
    process.exit(0);
  } catch (err) {
    console.error("❌ backfillScheduleStatus failed:", err.message);
    process.exit(1);
  }
})();
