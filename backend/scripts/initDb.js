// One-time helper: connect to the database in MONGO_URI and make sure every
// model's collection + indexes exist. Collections are created eagerly so they
// show up in the new database even before any document is written.
//
// Usage:  node scripts/initDb.js
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");

// Load every model so their schemas (and pinned collection names) register.
const models = [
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
    await mongoose.connect(process.env.MONGO_URI);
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
      // Build the indexes declared on the schema (e.g. unique email, number+timestamp).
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
