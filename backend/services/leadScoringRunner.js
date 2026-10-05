/**
 * Keeps lead scores current as conversations happen.
 *
 * Design constraints, because this runs on a live site:
 *
 *  1. NEVER block or fail a message save. Scoring is scheduled after the
 *     message is stored and the response has gone out; every error is logged
 *     and swallowed. A scoring outage must not cost a customer message.
 *  2. Collapse bursts. A customer sending five rapid messages triggers ONE
 *     extraction, not five — each new message resets a short debounce timer.
 *  3. Floor the rate per contact, so a very chatty thread can't run up cost.
 *  4. Catch what the hook misses. n8n can insert into wp_messages directly,
 *     bypassing the API — a periodic sweep re-scores any contact whose newest
 *     message is newer than its score.
 */

const mongoose = require("mongoose");
const { runWithTenant } = require("../config/tenantContext");
const { scoreLead } = require("../config/leadScoring");
const { extractSignals } = require("../services/geminiLeadSignals");
const { recordUsage } = require("../services/aiUsage");
const LeadScore = require("../models/LeadScore");
const WpMessage = require("../models/WpMessage");
const Tenant = require("../models/Tenant");

const num = (name, fallback) => Number(process.env[name]) || fallback;

// Quiet period before scoring a contact — long enough to absorb a burst of
// messages, short enough that the sales team sees a fresh score quickly.
const DEBOUNCE_MS   = num("LEAD_SCORE_DEBOUNCE_MS", 20_000);
// Never re-score the same contact more often than this, whatever they send.
const MIN_INTERVAL_MS = num("LEAD_SCORE_MIN_INTERVAL_MS", 120_000);
// Cap the transcript so one very long thread can't dominate cost.
const MAX_MESSAGES  = num("LEAD_SCORE_MAX_MESSAGES", 150);
// Safety net for messages written straight into Mongo.
const SWEEP_MIN     = num("LEAD_SCORE_SWEEP_MIN", 15);
const SWEEP_BATCH   = num("LEAD_SCORE_SWEEP_BATCH", 25);

const enabled = () =>
  process.env.LEAD_SCORING_ENABLED !== "false" && !!process.env.GEMINI_API_KEY;

// Whether a given client wants scoring at all, cached briefly: this is checked
// on every message, and the answer changes about once a quarter.
const TENANT_FLAG_TTL_MS = 5 * 60_000;
const tenantFlags = new Map();   // tenantId → { enabled, readAt }

async function scoringEnabledFor(tenantId) {
  const key = String(tenantId);
  const cached = tenantFlags.get(key);
  if (cached && Date.now() - cached.readAt < TENANT_FLAG_TTL_MS) return cached.enabled;
  try {
    const tenant = await Tenant.findById(key).select("lead_scoring_enabled slug").lean();
    const on = !tenant ? false : tenant.lead_scoring_enabled !== false;
    tenantFlags.set(key, { enabled: on, readAt: Date.now() });
    return on;
  } catch (err) {
    console.warn("[lead-score] could not read the client's setting:", err.message);
    return false;        // when in doubt, spend nothing
  }
}

/** Forget the cached answer for one client, after the admin panel changes it. */
const forgetTenantFlag = (tenantId) => tenantFlags.delete(String(tenantId));

// key → { timer, lastRunAt, running }
const pending = new Map();
const keyOf = (tenantId, number) => `${tenantId}:${number}`;

/**
 * Ask for a contact to be re-scored soon. Cheap, synchronous, never throws —
 * safe to call from a request handler.
 */
function scheduleScoring(tenantId, number, { delayMs = DEBOUNCE_MS } = {}) {
  try {
    if (!enabled() || !tenantId || !number) return;
    const key = keyOf(tenantId, number);
    const entry = pending.get(key) ?? { timer: null, lastRunAt: 0, running: false };

    // Burst collapsing: a newer message replaces the queued run.
    if (entry.timer) clearTimeout(entry.timer);

    // Rate floor: if we scored this contact recently, wait out the remainder.
    const sinceLast = Date.now() - entry.lastRunAt;
    const wait = Math.max(delayMs, MIN_INTERVAL_MS - sinceLast);

    entry.timer = setTimeout(() => {
      pending.get(key)?.timer && (pending.get(key).timer = null);
      scoreContact(tenantId, number).catch((err) =>
        console.warn(`[lead-score] ${number}: ${err.message}`)
      );
    }, wait);
    entry.timer.unref?.();
    pending.set(key, entry);
  } catch (err) {
    console.warn("[lead-score] schedule failed:", err.message);
  }
}

/**
 * Extract signals for one contact's conversation and store the score.
 * Runs inside the tenant context so every query is scoped correctly.
 */
async function scoreContact(tenantId, number) {
  const key = keyOf(tenantId, number);
  const entry = pending.get(key) ?? { timer: null, lastRunAt: 0, running: false };
  if (entry.running) return null;          // already in flight

  // The one gate both paths pass through — the live hook and the sweep.
  if (!(await scoringEnabledFor(tenantId))) return null;

  entry.running = true;
  pending.set(key, entry);

  try {
    return await runWithTenant(tenantId, async () => {
      // Newest first, capped, then put back in order for the model: the cap
      // must drop the OLDEST messages, never the latest ones.
      const newest = await WpMessage.find({ number })
        .sort({ timestamp: -1 })
        .limit(MAX_MESSAGES)
        .select("sender message image timestamp name -_id")
        .lean();
      const messages = newest.reverse();

      if (!messages.length) return null;

      const previous = await LeadScore.findOne({ channel: "whatsapp", contactId: number }).lean();

      let signals, model, usage;
      try {
        ({ signals, model, usage } = await extractSignals(messages));
      } catch (err) {
        // A rejected call still says something about this client's account.
        await recordUsage({ feature: "lead_score", model: process.env.GEMINI_MODEL || "", failed: true });
        throw err;
      }
      // Only a real call is billed; a conversation with nothing in it is not.
      if (usage) await recordUsage({ feature: "lead_score", model, usage });
      const merged = mergeSignals(previous?.signals, signals);
      const result = scoreLead(merged);

      const last = messages[messages.length - 1];
      await LeadScore.updateOne(
        { channel: "whatsapp", contactId: number },
        {
          $set: {
            ...result,
            contactName: last?.name || previous?.contactName || "",
            signals: merged,
            extraction_model: model,
            messages_analysed: messages.length,
            last_message_at: last?.timestamp ?? null,
            scored_at: new Date(),
          },
          $setOnInsert: { channel: "whatsapp", contactId: number },
        },
        { upsert: true }
      );

      console.log(`[lead-score] ${number} → ${result.lead_score} ${result.temperature} (${result.intent_level})`);
      return result;
    });
  } finally {
    const e = pending.get(key) ?? {};
    e.running = false;
    e.lastRunAt = Date.now();
    pending.set(key, e);
  }
}

/**
 * Merge a fresh extraction over the stored one.
 *
 * Observed actions are MONOTONIC — once a customer has asked about RERA they
 * have asked about it, and a later extraction working from a truncated
 * transcript must not erase that. Enums (fit, budget, latest intent) describe
 * the current state, so the newest reading wins.
 */
function mergeSignals(previous, next) {
  if (!previous) return next;
  const union = (a, b) => [...new Set([...(a ?? []), ...(b ?? [])])];
  return {
    ...previous,
    ...next,
    actions:      union(previous.actions, next.actions),
    visit_stages: union(previous.visit_stages, next.visit_stages),
    overrides:    union(previous.overrides, next.overrides),
    negatives:    union(previous.negatives, next.negatives),
    key_objections: union(previous.key_objections, next.key_objections).slice(0, 10),
  };
}

/**
 * Re-score contacts whose newest message post-dates their score. Covers
 * messages inserted straight into Mongo (n8n), a scoring outage, and anything
 * the debounce dropped on a restart.
 */
async function sweepStaleScores({ limit = SWEEP_BATCH } = {}) {
  if (!enabled()) return { scanned: 0, scored: 0 };
  const db = mongoose.connection.db;
  // Clients with scoring switched off are not even looked at.
  const tenants = await db
    .collection("tenants")
    .find({ lead_scoring_enabled: { $ne: false } })
    .project({ _id: 1, slug: 1 })
    .toArray();

  let scored = 0;
  for (const tenant of tenants) {
    // Newest message per number for this tenant.
    const latest = await db.collection("wp_messages").aggregate([
      { $match: { tenant_id: tenant._id, number: { $exists: true, $nin: [null, ""] } } },
      { $group: { _id: { $trim: { input: "$number" } }, lastAt: { $max: "$timestamp" } } },
      { $sort: { lastAt: -1 } },
      { $limit: 500 },
    ], { allowDiskUse: true }).toArray();

    if (!latest.length) continue;

    const existing = await db.collection("lead_scores")
      .find({ tenant_id: tenant._id, channel: "whatsapp" })
      .project({ contactId: 1, last_message_at: 1 })
      .toArray();
    const scoredAt = new Map(existing.map((r) => [r.contactId, r.last_message_at?.getTime?.() ?? 0]));

    for (const row of latest) {
      if (scored >= limit) break;
      const newest = new Date(row.lastAt).getTime();
      if (!Number.isFinite(newest)) continue;
      if ((scoredAt.get(row._id) ?? 0) >= newest) continue;   // already current

      try {
        await scoreContact(tenant._id, row._id);
        scored++;
        await new Promise((r) => setTimeout(r, 250));   // stay inside rate limits
      } catch (err) {
        console.warn(`[lead-score sweep] ${row._id}: ${err.message}`);
      }
    }
  }
  return { scored };
}

/** Called once from server.js after listen. */
function startLeadScoring() {
  if (!enabled()) {
    console.log("ℹ️  Lead scoring idle (set GEMINI_API_KEY in backend/.env to enable)");
    return;
  }
  console.log(`✅ Lead scoring active (debounce ${DEBOUNCE_MS / 1000}s, sweep every ${SWEEP_MIN}m)`);
  if (SWEEP_MIN > 0) {
    const run = () =>
      sweepStaleScores()
        .then(({ scored }) => { if (scored) console.log(`[lead-score sweep] ${scored} contact(s) re-scored`); })
        .catch((err) => console.warn("[lead-score sweep] failed:", err.message));
    setTimeout(run, 60_000).unref?.();                       // once shortly after boot
    setInterval(run, SWEEP_MIN * 60_000).unref?.();
  }
}

module.exports = { scheduleScoring, scoreContact, sweepStaleScores, startLeadScoring, mergeSignals, forgetTenantFlag };
