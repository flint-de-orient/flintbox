const AiUsage = require("../models/AiUsage");

/**
 * Records what a model call cost, against the client that caused it.
 *
 * Every provider spells its usage block differently, and the shape changes
 * between API versions, so read defensively: an unrecognised reply must leave
 * the call counted with zero tokens rather than throw inside a scoring run.
 */

const isNum = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/**
 * Which of the three figures a key is talking about, if any.
 *
 * `parent` is the key this number sits under, so both spellings work:
 *   { promptTokenCount: 2800 }        → key says "token"
 *   { tokens: { input: 2800 } }       → the parent does
 */
function classify(key, parent = "") {
  const k = String(key).toLowerCase();
  const inTokenBlock = /token/.test(k) || /token|usage/.test(String(parent).toLowerCase());
  if (!inTokenBlock) return null;
  if (/cach|reason|thought|thinking|detail|billable/.test(k)) return null;  // parts of the others
  if (/total/.test(k)) return "total";
  if (/input|prompt/.test(k)) return "input";
  if (/output|candidate|completion|response/.test(k)) return "output";
  return null;
}

/**
 * Pull input/output/total tokens out of whatever the provider returned.
 *
 * Providers keep moving these: usage, usageMetadata, meta.usage, and nested
 * objects below those. Rather than listing every spelling, walk the reply and
 * take the first number whose key says what it is — so a shape that changes
 * next month still reports, instead of silently recording zero.
 */
function readUsage(payload) {
  const found = { input: 0, output: 0, total: 0 };

  const scan = (root) => {
    const seen = new Set();
    const walk = (node, depth, parent) => {
      if (!node || typeof node !== "object" || depth > 4 || seen.has(node)) return;
      seen.add(node);
      for (const [key, value] of Object.entries(node)) {
        if (isNum(value)) {
          const kind = classify(key, parent);
          if (kind && !found[kind]) found[kind] = value;
        } else if (value && typeof value === "object") {
          walk(value, depth + 1, key);
        }
      }
    };
    walk(root, 0, "usage");
  };

  // The usage block first; if it says nothing, the whole reply — some versions
  // put the counts at the top level beside an empty usage object.
  scan(payload?.usage ?? payload?.usage_metadata ?? payload?.usageMetadata ?? payload?.meta?.usage ?? {});
  if (!found.input && !found.output && !found.total) scan(payload);

  // A provider that reports only a total still gives us something to bill
  // against; the split simply stays unknown.
  const total = found.total || found.input + found.output;
  if (process.env.AI_USAGE_DEBUG === "1") {
    console.log("[ai-usage] parsed", JSON.stringify(found), "from", JSON.stringify(payload?.usage ?? payload?.usageMetadata ?? {}).slice(0, 300));
  }
  return { input_tokens: found.input, output_tokens: found.output, total_tokens: total };
}

/** The calendar day a usage row belongs to, in the server's timezone. */
const today = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/**
 * Add one call to today's tally for the current tenant. Call it inside the
 * tenant context; it never throws, because a bookkeeping failure must not cost
 * the work it was measuring.
 */
async function recordUsage({ feature = "lead_score", model = "", usage = {}, failed = false } = {}) {
  try {
    const { input_tokens, output_tokens, total_tokens } = usage;
    await AiUsage.updateOne(
      { day: today(), feature, model },
      {
        $inc: {
          calls: failed ? 0 : 1,
          failures: failed ? 1 : 0,
          input_tokens: input_tokens || 0,
          output_tokens: output_tokens || 0,
          total_tokens: total_tokens || 0,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    console.warn("[ai-usage] could not record:", err.message);
  }
}

module.exports = { readUsage, recordUsage, today };
