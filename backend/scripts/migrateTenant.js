// Backfill tenant_id onto all existing documents and rebuild indexes for
// multi-tenancy. SAFE: never deletes data; idempotent (only fills missing
// tenant_id). Run against the existing `flintbox` database BEFORE serving traffic
// with the new tenant-scoped models.
//
//   1. Confirm TARGET_TENANT_SLUG below.
//   2. node scripts/migrateTenant.js
//
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const { runUnscoped } = require("../config/tenantContext");

// ── CONFIRM BEFORE RUNNING ─────────────────────────────────────────────────
// All existing (untagged) documents are assigned to this tenant.
const TARGET_TENANT_SLUG = "nawjan";
// ───────────────────────────────────────────────────────────────────────────

const Tenant = require("../models/Tenant");
const { seedTenants } = require("../config/seedTenants");

// Every tenant-scoped model. Order doesn't matter for backfill.
const SCOPED_MODELS = [
  require("../models/User"),
  require("../models/WpMessage"),
  require("../models/FbMessage"),
  require("../models/InstaMessage"),
  require("../models/Message"),
  require("../models/Schedule"),
  require("../models/Assignment"),
  require("../models/UserSession"),
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || "flintbox" });
    console.log(`✅ Connected → ${mongoose.connection.host} / ${mongoose.connection.db.databaseName}`);

    // runUnscoped: this maintenance script may touch any tenant's data. (The
    // backfill itself uses the native driver, which bypasses the plugin, but we
    // keep the whole body unscoped as a safety belt for any Mongoose calls.)
    await runUnscoped(async () => {
      await seedTenants();
      const tenant = await Tenant.findOne({ slug: TARGET_TENANT_SLUG });
      if (!tenant) throw new Error(`Target tenant "${TARGET_TENANT_SLUG}" not found`);
      console.log(`→ Assigning existing untagged data to tenant "${tenant.slug}" (${tenant._id})\n`);

      for (const Model of SCOPED_MODELS) {
        const coll = Model.collection.collectionName;

        // 1) Backfill tenant_id where missing. MUST run before building the new
        //    unique compound indexes, or many null tenant_id keys would collide.
        //    Native driver call → not intercepted by tenantPlugin.
        const r = await Model.collection.updateMany(
          { tenant_id: { $exists: false } },
          { $set: { tenant_id: tenant._id } }
        );
        console.log(`  · ${coll}: backfilled ${r.modifiedCount}/${r.matchedCount} docs`);

        // 2) Drop stale single-field indexes and build the new {tenant_id, ...}
        //    compound indexes. syncIndexes() reconciles collection ↔ schema and
        //    does NOT touch documents.
        await Model.syncIndexes();
        console.log(`  · ${coll}: indexes synced`);
      }
    });

    console.log("\n✅ Migration complete. No data was deleted.");
    process.exit(0);
  } catch (err) {
    console.error("❌ migrateTenant failed:", err.message);
    process.exit(1);
  }
})();
