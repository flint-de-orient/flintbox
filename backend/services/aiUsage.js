const AiUsage = require("../models/AiUsage");

/**
 * Records what a model call cost, against the client that caused it.
 *
 * Every provider spells its usage block differently, and the shape changes
 * between API versions, so read defensively: an unrecognised reply must leave
 * the call counted with zero tokens rather than throw inside a scoring run.
 */

const firstNumber = (...values) => {
  for (const v of values) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return 0;
};

/** Pull input/output/total tokens out of whatever the provider returned. */
function readUsage(payload) {
  const u = payload?.usage ?? payload?.usage_metadata ?? payload?.usageMetadata ?? payload?.meta?.usage ?? {};
  const input = firstNumber(u.input_tokens, u.inputTokens, u.prompt_tokens, u.promptTokenCount, u.prompt_token_count);
  const output = firstNumber(
    u.output_tokens, u.outputTokens, u.completion_tokens, u.candidatesTokenCount, u.candidates_token_count
  );
  const total = firstNumber(u.total_tokens, u.totalTokens, u.totalTokenCount, u.total_token_count) || input + output;
  return { input_tokens: input, output_tokens: output, total_tokens: total };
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
