/**
 * Signal extraction for lead scoring — the one part that needs a model.
 *
 * The model's ONLY job is to read a conversation and fill in a fixed schema.
 * It never sees the point values and is never asked for a score: the arithmetic
 * lives in config/leadScoring.js, where it is testable and free to re-run.
 *
 * Uses the Gemini REST API directly (no SDK) — the backend already has zero AI
 * dependencies and this keeps it that way.
 *   POST https://generativelanguage.googleapis.com/v1beta/interactions
 */

const {
  BUYING_INTENT_POINTS, EVALUATION_CRITERIA, VISIT_STAGES, NEGATIVE_POINTS,
} = require("../config/leadScoring");

const { readUsage } = require("./aiUsage");

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_MODEL = "gemini-3.6-flash";

// The action vocabulary is derived from the scoring tables, so a weight added
// there is automatically offered to the model — the two can't drift apart.
const ACTION_KEYS = [
  ...new Set([
    ...Object.keys(BUYING_INTENT_POINTS),
    ...EVALUATION_CRITERIA.flatMap((c) => c.actions),
    "comparing_alternatives",   // scores nothing, but drives intent level L3
  ]),
].sort();

const VISIT_STAGE_KEYS = VISIT_STAGES.map((s) => s.key);
const NEGATIVE_KEYS = Object.keys(NEGATIVE_POINTS);
const OVERRIDE_KEYS = [
  "explicit_visit_intent", "visit_booked", "visit_completed",
  "not_interested", "bought_elsewhere", "fundamental_mismatch", "human_handoff",
];

// Constrains the reply to exactly the shape scoreLead() consumes. Enums do the
// heavy lifting: the model picks from a closed list rather than inventing keys.
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    configuration:     { type: "string", description: "Configuration the customer wants, e.g. 2BHK, 3BHK, or empty if unstated" },
    configuration_fit: { type: "string", enum: ["available", "flexible", "unavailable", "unknown"] },
    purpose:           { type: "string", enum: ["family", "investment", "unknown"] },
    budget:            { type: "string", description: "Budget the customer stated, verbatim, or empty" },
    budget_fit:        { type: "string", enum: ["comfortable", "higher", "slightly_below_willing", "unknown", "below_unwilling", "incompatible"] },
    size_preference:   { type: "string", description: "Requested sqft range, or empty" },
    size_fit:          { type: "string", enum: ["available", "nearby_ok", "none", "unknown"] },
    actions:           { type: "array", items: { type: "string", enum: ACTION_KEYS } },
    visit_stages:      { type: "array", items: { type: "string", enum: VISIT_STAGE_KEYS } },
    negatives:         { type: "array", items: { type: "string", enum: NEGATIVE_KEYS } },
    overrides:         { type: "array", items: { type: "string", enum: OVERRIDE_KEYS } },
    key_objections:    { type: "array", items: { type: "string" } },
    last_customer_intent: { type: "string", description: "One short phrase for what the customer most recently wanted" },
  },
  required: [
    "configuration_fit", "purpose", "budget_fit", "size_fit",
    "actions", "visit_stages", "negatives", "overrides", "last_customer_intent",
  ],
};

const INSTRUCTIONS = `You read a WhatsApp conversation between a real-estate sales assistant and a prospective buyer, and report what the CUSTOMER did. You do not score anything and you do not rate the lead — you only record observations.

Messages may be in English, Hindi, Bengali, or a romanised mix of them ("bandho koro" = stop, "bolo" = tell me). Read all of them.

Rules:

- Report only what the customer actually said or did. Never infer an action from what the assistant offered — a brochure the assistant sent unprompted is not a brochure request.
- "actions" is a set. List each action once no matter how many times it was asked.
- Browsing is not a high-intent action. "Show me your 2BHK", "tell me about Aponjon", "what projects do you have" are general_enquiry or tell_me_about. Use "unit_availability" only when they ask about a SPECIFIC unit or whether particular units are still free ("is flat 302 available?", "how many 3BHKs are left on the 5th floor?"). Use "total_cost" only when they ask for an all-inclusive or final figure, not when a price list was simply shown to them.
- A greeting is not an action. "hi", "hello", "hii", "yo", "jio", "template" and similar carry no intent at all — record nothing for them, however many times they are sent.
- "visit_stages" records how far the site-visit conversation progressed: engaged_positively (reacted positively to a visit suggestion), day_type (chose weekday or weekend), specific_day (named a day), time_window (named a time), name_provided (gave their name for the visit), confirmed (agreed to the final visit details). List every stage actually reached.
- Set the "explicit_visit_intent" override when the customer spontaneously asked to visit ("can I come Sunday?", "I want to see the property"), rather than agreeing to a visit the assistant proposed.
- Set "visit_booked" only when a day AND a time were chosen and the customer agreed.
- Set "not_interested" for a clear stop ("stop", "bandho koro", "not interested", "no need"), and "bought_elsewhere" if they bought another property.
- Set "fundamental_mismatch" when the requirement cannot be met at all — wrong configuration, a budget that cannot reach the project, an unacceptable location.
- Set "human_handoff" when they asked for a call, a salesperson, a negotiation, unit blocking, or asked a complex financing question.
- budget_fit: use "slightly_below_willing" when they started below the range but agreed to stretch — that is a good lead, not a bad one. Use "unknown" when budget never came up.
- Use "unknown" rather than guessing whenever the conversation does not say.
- key_objections: short phrases for concerns they raised (e.g. "possession too late", "price above budget").

Return only the structured object.`;

function conversationToText(messages) {
  return messages
    .map((m) => {
      const who = m.sender === "user" ? "Customer" : "Assistant";
      const text = String(m.message ?? "").trim();
      const extra = !text && m.image ? "[sent an image]" : "";
      return `${who}: ${text || extra}`;
    })
    .filter((line) => line.length > "Customer: ".length)
    .join("\n");
}

/**
 * Extract signals from one contact's conversation.
 * @param {Array<{sender:string, message:string, image?:string}>} messages chronological
 * @returns {Promise<{signals:object, model:string, usage:object}>}
 */
async function extractSignals(messages, { apiKey = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || DEFAULT_MODEL, signal } = {}) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in backend/.env");

  const transcript = conversationToText(messages);
  if (!transcript.trim()) {
    // Nothing the customer said — score it as an untouched lead rather than
    // paying for a call that has nothing to read.
    return { signals: emptySignals(), model: "none", usage: null };
  }

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal,
    body: JSON.stringify({
      model,
      input: `${INSTRUCTIONS}\n\n--- CONVERSATION ---\n${transcript}`,
      // Customer conversations — don't leave a copy on the provider's side.
      store: false,
      generation_config: {
        // Extraction must be repeatable: the same conversation should not score
        // 48 on one run and 61 on the next.
        temperature: 0,
        thinking_level: "low",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: RESPONSE_SCHEMA,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${body.slice(0, 300)}`);
  }

  const payload = await res.json();
  const text = (payload?.steps ?? [])
    .flatMap((step) => step?.content ?? [])
    .filter((block) => block?.type === "text")
    .map((block) => block.text)
    .join("");

  if (!text.trim()) throw new Error("Gemini returned no text content");

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Gemini returned non-JSON: ${text.slice(0, 200)}`);
  }

  // What it cost, so the platform panel can show usage per client.
  return { signals: normalise(parsed), model, usage: readUsage(payload) };
}

const emptySignals = () => ({
  configuration: "", configuration_fit: "unknown",
  purpose: "unknown", budget: "", budget_fit: "unknown",
  size_preference: "", size_fit: "unknown",
  actions: [], visit_stages: [], negatives: [], overrides: [],
  key_objections: [], last_customer_intent: "",
});

// The schema constrains the model, but a malformed reply must never reach the
// scorer — anything unrecognised is dropped rather than scored as zero-value.
function normalise(raw = {}) {
  const keep = (value, allowed) =>
    [...new Set((Array.isArray(value) ? value : []).filter((v) => allowed.includes(v)))];
  const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

  return {
    configuration:     String(raw.configuration ?? "").slice(0, 60),
    configuration_fit: oneOf(raw.configuration_fit, ["available", "flexible", "unavailable"], undefined),
    purpose:           oneOf(raw.purpose, ["family", "investment"], undefined),
    budget:            String(raw.budget ?? "").slice(0, 120),
    budget_fit:        oneOf(raw.budget_fit, ["comfortable", "higher", "slightly_below_willing", "unknown", "below_unwilling", "incompatible"], "unknown"),
    size_preference:   String(raw.size_preference ?? "").slice(0, 120),
    size_fit:          oneOf(raw.size_fit, ["available", "nearby_ok", "none"], undefined),
    actions:       keep(raw.actions, ACTION_KEYS),
    visit_stages:  keep(raw.visit_stages, VISIT_STAGE_KEYS),
    negatives:     keep(raw.negatives, NEGATIVE_KEYS),
    overrides:     keep(raw.overrides, OVERRIDE_KEYS),
    key_objections: (Array.isArray(raw.key_objections) ? raw.key_objections : [])
      .filter((s) => typeof s === "string").slice(0, 10).map((s) => s.slice(0, 120)),
    last_customer_intent: String(raw.last_customer_intent ?? "").slice(0, 200),
  };
}

module.exports = { extractSignals, conversationToText, ACTION_KEYS, RESPONSE_SCHEMA, emptySignals };
