/**
 * Seed the easymakan unit inventory (flats + plots) into the `unit_status` collection.
 *
 * Source of truth: backend/data/easymakan-units.json — generated from the three
 * project detail sheets (Aponjon_Details, 4th Avenue Details, Green_Vista_Details).
 *
 * Usage:
 *   node scripts/seedEasymakanUnits.js            # keep existing `sold` flags
 *   node scripts/seedEasymakanUnits.js --reset    # wipe this tenant's rows first
 *
 * Safe to re-run: upserts every unit, refreshing details. Without --reset the
 * existing `sold` value is preserved (only set on insert).
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const TENANT_SLUG = "easymakan";
const RESET = process.argv.includes("--reset");

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI missing in backend/.env");

  await mongoose.connect(uri, { dbName: process.env.MONGO_DB || "flintbox" });
  const db = mongoose.connection.db;
  console.log(`✔ connected to ${db.databaseName}`);

  const tenant = await db.collection("tenants").findOne({ slug: TENANT_SLUG });
  if (!tenant) throw new Error(`Tenant "${TENANT_SLUG}" not found in tenants collection`);
  const tenantId = tenant._id;
  console.log(`✔ tenant "${TENANT_SLUG}" → ${tenantId}`);

  const units = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "data", "easymakan-units.json"), "utf8")
  );
  console.log(`✔ loaded ${units.length} units from data/easymakan-units.json`);

  const col = db.collection("unit_status");

  if (RESET) {
    const { deletedCount } = await col.deleteMany({ tenant_id: tenantId });
    console.log(`✔ --reset: removed ${deletedCount} existing rows for this tenant`);
  }

  const now = new Date();
  const ops = units.map((u) => {
    const { project, block, unit, sold, ...rest } = u;
    return {
      updateOne: {
        filter: { tenant_id: tenantId, project, block, unit },
        update: {
          $set: { ...rest, tenant_slug: TENANT_SLUG, updatedAt: now },
          // `sold` only on insert, so admin toggles are never clobbered by a re-seed.
          $setOnInsert: { tenant_id: tenantId, project, block, unit, sold: !!sold, createdAt: now },
        },
        upsert: true,
      },
    };
  });

  const res = await col.bulkWrite(ops, { ordered: false });
  console.log(`✔ upserted=${res.upsertedCount} modified=${res.modifiedCount} matched=${res.matchedCount}`);

  // ── Verify ──
  const total = await col.countDocuments({ tenant_id: tenantId });
  const byProject = await col
    .aggregate([
      { $match: { tenant_id: tenantId } },
      { $group: { _id: "$project", total: { $sum: 1 }, sold: { $sum: { $cond: ["$sold", 1, 0] } } } },
      { $sort: { _id: 1 } },
    ])
    .toArray();

  console.log(`\n── unit_status (tenant: ${TENANT_SLUG}) ──`);
  byProject.forEach((p) => console.log(`  ${p._id.padEnd(13)} total=${String(p.total).padStart(3)}  sold=${p.sold}`));
  console.log(`  ${"TOTAL".padEnd(13)} total=${String(total).padStart(3)}`);

  await mongoose.disconnect();
  console.log("\n✔ done");
}

main().catch((err) => {
  console.error("✖ seed failed:", err.message);
  process.exit(1);
});
