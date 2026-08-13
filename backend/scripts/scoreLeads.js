/**
 * Score every WhatsApp contact's conversation history — the backfill for chats
 * that happened before scoring existed.
 *
 * Usage:
 *   node scripts/scoreLeads.js --dry              # extract + score, write nothing
 *   node scripts/scoreLeads.js --limit 5          # try a handful first
 *   node scripts/scoreLeads.js --number 9174...   # one contact
 *   node scripts/scoreLeads.js --tenant easymakan # one tenant
 *   node scripts/scoreLeads.js --rescore          # re-run the tables over STORED
 *                                                 # signals — no API calls, free
 *   node scripts/scoreLeads.js                    # everything not yet scored
 *   node scripts/scoreLeads.js --force            # re-extract even if scored
 *
 * --rescore is the one to reach for after changing a weight in
 * config/leadScoring.js: it re-derives every score from signals already on
 * disk, so retuning the scheme costs nothing.
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const { scoreLead } = require("../config/leadScoring");
const { extractSignals } = require("../services/geminiLeadSignals");

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};

const DRY      = flag("dry");
const FORCE    = flag("force");
const RESCORE  = flag("rescore");
const LIMIT    = Number(value("limit")) || 0;
const ONE      = value("number");
const TENANT   = value("tenant");
const BAD = ["", "null", "undefined", "Null", "NULL", "Undefined", "UNDEFINED"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI missing in backend/.env");
  if (!RESCORE && !process.env.GEMINI_API_KEY)
    throw new Error("GEMINI_API_KEY missing in backend/.env (or use --rescore to re-score stored signals)");

  await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || "flintbox" });
  const db = mongoose.connection.db;
  console.log(`✔ connected to ${db.databaseName}${DRY ? "  (DRY RUN — nothing will be written)" : ""}`);

  const scores = db.collection("lead_scores");
  if (!DRY) await scores.createIndex({ tenant_id: 1, channel: 1, contactId: 1 }, { unique: true });

  const tenantFilter = TENANT ? { slug: TENANT } : {};
  const tenants = await db.collection("tenants").find(tenantFilter).toArray();
  if (!tenants.length) throw new Error(TENANT ? `No tenant with slug "${TENANT}"` : "No tenants found");

  let scored = 0, skipped = 0, failed = 0;

  for (const tenant of tenants) {
    console.log(`\n── ${tenant.slug} ──`);

    if (RESCORE) {
      // Re-derive from stored signals. No model, no cost.
      const rows = await scores.find({ tenant_id: tenant._id }).toArray();
      for (const row of rows) {
        const result = scoreLead(row.signals || {});
        if (!DRY) await scores.updateOne({ _id: row._id }, { $set: { ...result, scored_at: new Date(), updatedAt: new Date() } });
        scored++;
        console.log(`   ${row.contactId.padEnd(16)} ${String(result.lead_score).padStart(3)}  ${result.temperature}`);
      }
      continue;
    }

    // Contacts to score: distinct numbers this tenant has messaged with.
    const match = { tenant_id: tenant._id, number: { $exists: true, $nin: [null, ...BAD] } };
    if (ONE) match.number = ONE;
    const contacts = await db.collection("wp_messages").aggregate([
      { $match: match },
      { $addFields: { number: { $trim: { input: "$number" } } } },
      { $match: { number: { $nin: BAD }, $expr: { $regexMatch: { input: "$number", regex: /\d/ } } } },
      { $group: { _id: "$number", name: { $last: "$name" }, lastAt: { $max: "$timestamp" }, count: { $sum: 1 } } },
      { $sort: { lastAt: -1 } },
    ], { allowDiskUse: true }).toArray();

    console.log(`   ${contacts.length} contact(s) with message history`);

    for (const contact of contacts) {
      if (LIMIT && scored >= LIMIT) break;

      const existing = await scores.findOne({ tenant_id: tenant._id, channel: "whatsapp", contactId: contact._id });
      if (existing && !FORCE) {
        // Already scored, and nothing new since — leave it alone.
        const lastSeen = existing.last_message_at ? new Date(existing.last_message_at).getTime() : 0;
        if (lastSeen >= new Date(contact.lastAt).getTime()) { skipped++; continue; }
      }

      const messages = await db.collection("wp_messages")
        .find({ tenant_id: tenant._id, number: contact._id })
        .sort({ timestamp: 1 })
        .project({ sender: 1, message: 1, image: 1, _id: 0 })
        .toArray();

      try {
        const { signals, model } = await extractSignals(messages);
        const result = scoreLead(signals);

        console.log(
          `   ${contact._id.padEnd(16)} ${String(result.lead_score).padStart(3)}  ` +
          `${result.temperature.padEnd(12)} ${result.intent_level.padEnd(22)} ${result.next_best_action}`
        );

        if (!DRY) {
          await scores.updateOne(
            { tenant_id: tenant._id, channel: "whatsapp", contactId: contact._id },
            {
              $set: {
                ...result,
                contactName: contact.name || "",
                signals,
                extraction_model: model,
                messages_analysed: messages.length,
                last_message_at: contact.lastAt ? new Date(contact.lastAt) : null,
                scored_at: new Date(),
                updatedAt: new Date(),
              },
              $setOnInsert: {
                tenant_id: tenant._id, channel: "whatsapp",
                contactId: contact._id, createdAt: new Date(),
              },
            },
            { upsert: true }
          );
        }
        scored++;
        await sleep(250);   // stay well inside API rate limits on a long backfill
      } catch (err) {
        failed++;
        console.warn(`   ${contact._id.padEnd(16)} FAILED: ${err.message}`);
      }
    }
  }

  console.log(
    `\n${DRY ? "DRY RUN — nothing written. " : ""}` +
    `${scored} scored, ${skipped} already up to date, ${failed} failed.`
  );
  await mongoose.disconnect();
}

main().catch((err) => { console.error("ERROR:", err.message); process.exit(1); });
