/**
 * Backfill the toggled_numbers collection so EVERY WhatsApp number already in
 * the database has a row, for every tenant (nawjan, easymakan, …).
 *
 * The server runs this automatically on boot (see server.js), so a fresh deploy
 * seeds itself. This script is for running it by hand — e.g. to preview with
 * --dry, or after importing messages straight into Mongo.
 *
 * Usage:
 *   node scripts/seedToggledNumbers.js --dry    # report only, writes nothing
 *   node scripts/seedToggledNumbers.js          # insert the missing rows
 *
 * Safe to re-run: inserts with $setOnInsert only, so a number someone has
 * already switched OFF keeps enabled:false instead of being turned back on.
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const { seedToggledNumbers } = require("../config/seedToggledNumbers");

const DRY = process.argv.includes("--dry");

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI missing in backend/.env");

  await mongoose.connect(uri, { dbName: process.env.MONGO_DB || "flintbox" });
  console.log(`✔ connected to ${mongoose.connection.db.databaseName}${DRY ? "  (DRY RUN — nothing will be written)" : ""}`);

  const { tenants, scanned, inserted } = await seedToggledNumbers({ dry: DRY, verbose: true });
  console.log(
    DRY
      ? `\nDRY RUN — nothing written. ${scanned} number(s) across ${tenants} tenant(s).`
      : `\n✅ done — ${inserted} row(s) inserted, ${scanned} number(s) across ${tenants} tenant(s).`
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("ERROR:", err.message);
  process.exit(1);
});
