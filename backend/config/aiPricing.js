/**
 * What a model call costs, so the platform panel can show money and not just
 * tokens.
 *
 * Rates are NOT hardcoded: providers change them, and a stale number printed
 * as a cost is worse than no number at all. They come from the server's .env,
 * per model, in the billing currency of your own account:
 *
 *   AI_PRICE_GEMINI_3_6_FLASH_INPUT=0.30     # per 1M input tokens
 *   AI_PRICE_GEMINI_3_6_FLASH_OUTPUT=2.50    # per 1M output tokens
 *   AI_PRICE_DEFAULT_INPUT=0.30              # any model with no entry of its own
 *   AI_PRICE_DEFAULT_OUTPUT=2.50
 *   AI_CURRENCY=USD
 *
 * With nothing set, every cost is reported as unpriced and the panel says so
 * rather than showing a made-up zero.
 */

const PER_TOKENS = 1_000_000;

/** gemini-3.6-flash → GEMINI_3_6_FLASH */
const priceEnvKey = (model) =>
  String(model || "").toUpperCase().replace(/[^A-Z0-9]/g, "_");

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** The per-1M-token rates for one model, or nulls when none are configured. */
function rateFor(model) {
  const key = priceEnvKey(model);
  const input =
    num(process.env[`AI_PRICE_${key}_INPUT`]) ?? num(process.env.AI_PRICE_DEFAULT_INPUT);
  const output =
    num(process.env[`AI_PRICE_${key}_OUTPUT`]) ?? num(process.env.AI_PRICE_DEFAULT_OUTPUT);
  return { input, output };
}

/** True once at least one rate is configured, anywhere. */
const pricingConfigured = () =>
  Object.keys(process.env).some((k) => k.startsWith("AI_PRICE_") && num(process.env[k]) !== null);

const currency = () => process.env.AI_CURRENCY || "USD";

/**
 * Cost of one usage row.
 *
 * Returns null when that model has no rate, so a caller can tell "free" from
 * "we do not know". When the provider reported a total but no input/output
 * split, the total is priced at the input rate and flagged approximate —
 * output is a small share of a scoring call, so the figure is close, and
 * saying "about" beats showing nothing.
 */
function costOf({ model, input_tokens = 0, output_tokens = 0, total_tokens = 0 }) {
  const { input, output } = rateFor(model);
  if (input === null && output === null) return null;

  const split = input_tokens + output_tokens;
  if (split > 0) {
    return {
      amount: ((input ?? 0) * input_tokens + (output ?? 0) * output_tokens) / PER_TOKENS,
      approximate: false,
    };
  }
  if (total_tokens > 0) {
    return { amount: ((input ?? output) * total_tokens) / PER_TOKENS, approximate: true };
  }
  return { amount: 0, approximate: false };
}

module.exports = { priceEnvKey, rateFor, costOf, currency, pricingConfigured };
