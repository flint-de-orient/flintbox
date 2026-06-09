// One-time helper: connect to the `flintbox` database and make sure every model's
// collection + indexes exist. Collections are created eagerly so they show up in
// the database even before any document is written.
//
// Use this for a FRESH database. For an existing database with data, run
// scripts/migrateTenant.js instead (it backfills tenant_id before building the
// new unique compound indexes).
//
// Usage:  node scripts/initDb.js
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");

// Load every model so their schemas (and pinned collection names) register.
// Tenant first — it is the non-scoped model the others reference.
const models = [
  require("../models/Tenant"),
  require("../models/User"),
  require("../models/Message"),
  require("../models/WpMessage"),
  require("../models/FbMessage"),
  require("../models/InstaMessage"),
  require("../models/Schedule"),
  require("../models/Assignment"),
  require("../models/UserSession"),
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || "flintbox" });
    const dbName = mongoose.connection.db.databaseName;
    console.log(`✅ Connected → ${mongoose.connection.host} / ${dbName}`);

    const existing = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name);

    for (const Model of models) {
      const coll = Model.collection.collectionName;
      if (!existing.includes(coll)) {
        await mongoose.connection.db.createCollection(coll);
        console.log(`  + created collection: ${coll}`);
      } else {
        console.log(`  · already exists:     ${coll}`);
      }
      // Build the indexes declared on the schema (tenant_id-first compounds, etc.).
      await Model.createIndexes();
    }

    const after = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name).sort();
    console.log(`\n📦 Collections in "${dbName}":`, after.join(", "));
    console.log("✅ Done.");
    process.exit(0);
  } catch (err) {
    console.error("❌ initDb failed:", err.message);
    process.exit(1);
  }
})();
