/**
 * Seed the easymakan unit inventory into per-project collections:
 *   4th-avenue  → collection "4th_avenue"
 *   aponjon     → collection "aponjon"
 *   green-vista → collection "green_vista"
 *
 * Source of truth: backend/data/easymakan-units.json (generated from the three
 * project detail sheets).
 *
 * Usage:
 *   node scripts/seedEasymakanUnits.js            # keep existing `sold` flags
 *   node scripts/seedEasymakanUnits.js --reset    # wipe this tenant's rows first
 *
 * Safe to re-run: upserts every unit, refreshing details. Without --reset the
 * existing `sold` value is preserved (only set on insert). Also removes this
 * tenant's rows from the old single `unit_status` collection.
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const TENANT_SLUG = "easymakan";
const RESET = process.argv.includes("--reset");

const PROJECT_COLLECTION = {
  "4th-avenue":  "4th_avenue",
  "aponjon":     "aponjon",
  "green-vista": "green_vista",
};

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

  // Group by project.
  const byProject = {};
  for (const u of units) (byProject[u.project] ??= []).push(u);

  const now = new Date();

  for (const [slug, rows] of Object.entries(byProject)) {
    const collName = PROJECT_COLLECTION[slug];
    if (!collName) {
      console.warn(`  ⚠ unknown project "${slug}" — skipped`);
      continue;
    }
    const col = db.collection(collName);
    await col.createIndex({ tenant_id: 1, block: 1, unit: 1 }, { unique: true });

    if (RESET) {
      const { deletedCount } = await col.deleteMany({ tenant_id: tenantId });
      if (deletedCount) console.log(`  ✔ ${collName}: cleared ${deletedCount} existing rows`);
    }

    const ops = rows.map((u) => {
      const { project, block, unit, sold, ...rest } = u;
      return {
        updateOne: {
          filter: { tenant_id: tenantId, block, unit },
          update: {
            $set: { ...rest, project, tenant_slug: TENANT_SLUG, updatedAt: now },
            $setOnInsert: { tenant_id: tenantId, block, unit, sold: !!sold, createdAt: now },
          },
          upsert: true,
        },
      };
    });

    const res = await col.bulkWrite(ops, { ordered: false });
    const total = await col.countDocuments({ tenant_id: tenantId });
    const soldN = await col.countDocuments({ tenant_id: tenantId, sold: true });
    console.log(`  ✔ ${collName.padEnd(12)} upserted=${res.upsertedCount} total=${total} sold=${soldN}`);
  }

  // Migrate away from the old single collection (remove this tenant's rows).
  const legacy = await db.collection("unit_status").deleteMany({ tenant_id: tenantId });
  if (legacy.deletedCount) console.log(`✔ removed ${legacy.deletedCount} rows from legacy unit_status`);

  await mongoose.disconnect();
  console.log("\n✔ done");
}

main().catch((err) => {
  console.error("✖ seed failed:", err.message);
  process.exit(1);
});
