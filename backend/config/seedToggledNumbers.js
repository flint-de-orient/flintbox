const mongoose = require("mongoose");

// Give every WhatsApp number already in the database a toggled_numbers row, for
// every tenant. New numbers get theirs when their first message is saved (see
// controllers/wpMessagesController.js) — this covers the ones that pre-date it,
// which is what makes a fresh deploy self-seeding.
//
// Idempotent by design: $setOnInsert only, so a number switched OFF keeps
// enabled:false and is never turned back on by a re-run or a server restart.

const BAD = ["", "null", "undefined", "Null", "NULL", "Undefined", "UNDEFINED"];
const BATCH = 1000;

async function seedToggledNumbers({ dry = false, verbose = false } = {}) {
  const db = mongoose.connection.db;
  const tenants = await db.collection("tenants").find({}).toArray();
  const toggles = db.collection("toggled_numbers");
  const now = new Date();

  // Creates the collection on a database that has never seen it, and makes the
  // upsert filters below index-backed instead of a scan per number — the
  // difference between seconds and minutes once a tenant has thousands.
  if (!dry) await toggles.createIndex({ tenant_id: 1, number: 1 }, { unique: true });

  let scanned = 0;
  let inserted = 0;

  for (const tenant of tenants) {
    // Trimmed and digit-checked the same way the conversation list builds
    // itself, so the rows line up with what the inbox actually shows.
    const numbers = await db.collection("wp_messages").aggregate([
      { $match: { tenant_id: tenant._id, number: { $exists: true, $nin: [null, ...BAD] } } },
      { $addFields: { number: { $trim: { input: "$number" } } } },
      { $match: { number: { $nin: BAD }, $expr: { $regexMatch: { input: "$number", regex: /\d/ } } } },
      { $group: { _id: "$number" } },
    ], { allowDiskUse: true }).toArray();   // a tenant with a huge history can exceed the 100MB group limit

    const existing = new Set(
      (await toggles.find({ tenant_id: tenant._id }).project({ number: 1 }).toArray())
        .map((r) => r.number)
    );
    const missing = numbers.map((n) => n._id).filter((n) => !existing.has(n));
    scanned += numbers.length;

    if (verbose) {
      console.log(
        `   ${tenant.slug}: ${numbers.length} number(s), ${existing.size} already have a row, ` +
        `${missing.length} to insert`
      );
      for (const n of missing) console.log(`     + ${n}`);
    }

    if (!missing.length || dry) continue;

    // Chunked so a tenant with tens of thousands of numbers doesn't build one
    // enormous write payload.
    for (let i = 0; i < missing.length; i += BATCH) {
      const result = await toggles.bulkWrite(
        missing.slice(i, i + BATCH).map((number) => ({
          updateOne: {
            filter: { tenant_id: tenant._id, number },
            update: { $setOnInsert: { tenant_id: tenant._id, number, enabled: true, createdAt: now, updatedAt: now } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
      inserted += result.upsertedCount ?? 0;
    }
  }

  return { tenants: tenants.length, scanned, inserted };
}

module.exports = { seedToggledNumbers };
