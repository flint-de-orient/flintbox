/**
 * Lead Credit Score — the 100-point scheme from
 * Flintbox_Lead_Credit_Score_Assignment_Scheme.md.
 *
 * This file is deliberately PURE: no database, no network, no AI. It turns a
 * bag of observed signals into a score. Everything the model is asked to do
 * lives in services/geminiLeadSignals.js, which only ever produces the signal
 * object this file consumes.
 *
 * That split is what makes the scheme cheap to tune: change a weight here and
 * re-run scoreLead() over the stored signals — no conversations re-read, no
 * API calls, no cost.
 *
 *   PROJECT FIT 30 + BUYING INTENT 25 + EVALUATION 15 + VISIT 30 = 100
 */

// ── Dimension A — Project & Requirement Fit (max 30) ────────────────────────

const CONFIGURATION_POINTS = {
  available:   5,   // requested configuration exists in the project
  flexible:    3,   // undecided but compatible with what's available
  unavailable: 0,
};

// Investment buyers are NOT penalised — both purposes score full marks.
const PURPOSE_POINTS = { family: 5, investment: 5 };

const BUDGET_POINTS = {
  comfortable:            15,
  higher:                 13,  // above range — upgrade potential
  slightly_below_willing:  8,  // below, but agreed to stretch after seeing prices
  unknown:                 5,
  below_unwilling:         0,
  incompatible:            0,
};

const SIZE_POINTS = { available: 5, nearby_ok: 3, none: 0 };

// ── Dimension B — Buying Intent (max 25) ────────────────────────────────────
// One point value per observed action. Actions are a SET, so asking the same
// thing three times scores once — the scheme's "never score the same event
// twice" rule holds structurally rather than by remembering to apply it.

const BUYING_INTENT_POINTS = {
  // Low intent
  general_enquiry: 1,
  brochure:        1,
  amenities:       1,
  location:        2,
  tell_me_about:   1,
  // Price sits between low and medium: an important signal, but many enquiries
  // ask price and vanish, so it must not carry a lead on its own.
  price:           2,
  // Medium intent
  floor_plan:          3,
  carpet_area:         3,
  possession:          3,
  rera:                2,
  construction_status: 3,
  loan_emi:            3,
  // High intent
  unit_availability: 4,
  specific_floor:    4,
  facing:            3,
  total_cost:        4,
  booking_amount:    5,
  negotiable_price:  4,
};

// ── Dimension C — Project Evaluation / Trust (max 15) ───────────────────────
// Criteria, not actions: several actions can satisfy one criterion, and it is
// awarded once. Asking both "when is possession?" and "what's the construction
// status?" is one evaluation signal worth 3, not two worth 6.

const EVALUATION_CRITERIA = [
  { key: "brochure",                points: 1, actions: ["brochure"] },
  { key: "location_map",            points: 2, actions: ["location"] },
  { key: "floor_plan",              points: 2, actions: ["floor_plan"] },
  { key: "rera",                    points: 3, actions: ["rera"] },
  { key: "possession_construction", points: 3, actions: ["possession", "construction_status"] },
  { key: "developer_credibility",   points: 2, actions: ["developer_credibility"] },
  { key: "payment_loan",            points: 2, actions: ["loan_emi", "payment_plan"] },
];  // 1 + 2 + 2 + 3 + 3 + 2 + 2 = 15

// ── Dimension D — Site-Visit Commitment (max 30) ────────────────────────────
// Progressive: reaching a later stage implies the earlier ones. A customer who
// opens with "Can I come Sunday at 4?" has effectively engaged, picked a day
// and picked a time, and must not score less than one walked through the flow.

const VISIT_STAGES = [
  { key: "engaged_positively", points: 5 },
  { key: "day_type",           points: 5 },   // weekday / weekend
  { key: "specific_day",       points: 5 },
  { key: "time_window",        points: 5 },
  { key: "name_provided",      points: 3 },
  { key: "confirmed",          points: 7 },
];  // 5 + 5 + 5 + 5 + 3 + 7 = 30

// ── Negative signals (§7) ───────────────────────────────────────────────────
// Applied to the total, not to a dimension — a hard blocker should pull the
// whole lead down rather than just the dimension it showed up in.

const NEGATIVE_POINTS = {
  budget_unaffordable:      -20,
  location_unacceptable:    -15,
  timeline_over_2_years:    -15,
  visit_cancelled:           -8,
  no_response_after_followup: -3,
};

// ── Temperature, intent level, overrides ────────────────────────────────────

const TEMPERATURE = {
  COLD: "COLD", WARM: "WARM", HOT: "HOT", PRIORITY_HOT: "PRIORITY_HOT", CLOSED: "CLOSED",
};

const TEMPERATURE_RANK = { CLOSED: -1, COLD: 0, WARM: 1, HOT: 2, PRIORITY_HOT: 3 };

function temperatureFromScore(score) {
  if (score >= 75) return TEMPERATURE.PRIORITY_HOT;
  if (score >= 55) return TEMPERATURE.HOT;
  if (score >= 30) return TEMPERATURE.WARM;
  return TEMPERATURE.COLD;
}

// Three-label CRM view, with 75+ kept as the internal PRIORITY_HOT flag.
function crmLabel(temperature) {
  if (temperature === TEMPERATURE.CLOSED) return "CLOSED";
  if (temperature === TEMPERATURE.PRIORITY_HOT || temperature === TEMPERATURE.HOT) return "HOT";
  if (temperature === TEMPERATURE.WARM) return "WARM";
  return "COLD";
}

// L5 means the customer is acting on a purchase — asking what it costs to
// book, or negotiating. It deliberately EXCLUDES unit_availability and
// total_cost: "show me your 2BHKs" and "what's the all-in price?" are still
// research, and §8 Rule 3 is explicit that price alone does not make a lead
// hot. Treating a browse as transaction-ready was how a 15-point COLD lead
// ended up labelled Transaction Ready.
const TRANSACTION_READY = ["booking_amount", "negotiable_price", "specific_floor"];
const RESEARCHING       = ["floor_plan", "carpet_area", "possession", "rera", "construction_status", "loan_emi", "price", "total_cost", "unit_availability", "payment_plan", "developer_credibility"];

// Intent level is deliberately SEPARATE from the numeric score: a 42 that is
// planning a visit deserves more attention than a 48 that is still comparing.
function intentLevel({ actions, visitStageIndex, overrides }) {
  if (overrides.has("visit_booked") || TRANSACTION_READY.some((a) => actions.has(a)))
    return "L5_TRANSACTION_READY";
  if (visitStageIndex >= 0 || overrides.has("explicit_visit_intent"))
    return "L4_PLANNING_VISIT";
  if (actions.has("comparing_alternatives"))
    return "L3_COMPARING";
  if (RESEARCHING.some((a) => actions.has(a)))
    return "L2_RESEARCHING";
  return "L1_CURIOUS";
}

// §12 — one next action per lead, most specific first.
function nextBestAction({ actions, visitStageIndex, overrides, fitStatus, temperature, buyingIntent }) {
  if (temperature === TEMPERATURE.CLOSED)          return "Stop selling — lead is closed";
  if (overrides.has("human_handoff"))              return "Immediate human handoff";
  if (overrides.has("visit_booked"))               return "Human handoff + send visit reminder";
  if (visitStageIndex >= 3)                        return "Confirm the visit details";
  if (visitStageIndex === 2)                       return "Ask for a time window";
  if (visitStageIndex === 1)                       return "Ask for a specific day";
  if (overrides.has("explicit_visit_intent"))      return "Schedule the visit now — customer asked";
  if (fitStatus === "LOW")                         return "Nurture or stop — requirement does not fit";
  if (actions.has("comparing_alternatives"))       return "Give a factual comparison against alternatives";
  if (buyingIntent >= 12)                          return "Seed a site visit";
  if (actions.has("rera") || actions.has("possession") || actions.has("construction_status"))
    return "Resolve the trust concern (RERA / possession)";
  if (actions.has("floor_plan"))                   return "Send the layout + explain what to evaluate on site";
  if (actions.has("location"))                     return "Give location + establish commute relevance";
  if (actions.has("price") || actions.has("total_cost"))
    return "Give price and connect it to their requirement";
  if (buyingIntent > 0)                            return "Provide relevant project information";
  return "Automated nurture";
}

const asSet = (v) => new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/**
 * Turn extracted signals into a scored lead.
 *
 * @param {object} signals
 * @param {string} [signals.configuration_fit]  available | flexible | unavailable
 * @param {string} [signals.purpose]            family | investment
 * @param {string} [signals.budget_fit]         comfortable | higher | slightly_below_willing | unknown | below_unwilling | incompatible
 * @param {string} [signals.size_fit]           available | nearby_ok | none
 * @param {string[]} [signals.actions]          observed question/action keys (deduped set)
 * @param {string[]} [signals.visit_stages]     stages reached in the visit flow
 * @param {string[]} [signals.negatives]        negative signal keys
 * @param {string[]} [signals.overrides]        explicit_visit_intent | visit_booked | not_interested |
 *                                              bought_elsewhere | fundamental_mismatch | human_handoff
 */
function scoreLead(signals = {}) {
  const actions   = asSet(signals.actions);
  const stages    = asSet(signals.visit_stages);
  const negatives = asSet(signals.negatives);
  const overrides = asSet(signals.overrides);

  // A — fit
  const configurationScore = CONFIGURATION_POINTS[signals.configuration_fit] ?? 0;
  const purposeScore       = PURPOSE_POINTS[signals.purpose] ?? 0;
  const budgetScore        = BUDGET_POINTS[signals.budget_fit] ?? BUDGET_POINTS.unknown;
  const sizeScore          = SIZE_POINTS[signals.size_fit] ?? 0;
  const projectFit = clamp(configurationScore + purposeScore + budgetScore + sizeScore, 0, 30);

  // B — buying intent, capped
  let buyingIntent = 0;
  for (const action of actions) buyingIntent += BUYING_INTENT_POINTS[action] ?? 0;
  buyingIntent = clamp(buyingIntent, 0, 25);

  // C — evaluation effort, capped. One award per criterion.
  let evaluation = 0;
  for (const criterion of EVALUATION_CRITERIA) {
    if (criterion.actions.some((a) => actions.has(a))) evaluation += criterion.points;
  }
  evaluation = clamp(evaluation, 0, 15);

  // D — visit commitment. Furthest stage reached implies every stage before it.
  let visitStageIndex = -1;
  VISIT_STAGES.forEach((stage, i) => { if (stages.has(stage.key)) visitStageIndex = Math.max(visitStageIndex, i); });
  if (overrides.has("visit_booked")) visitStageIndex = VISIT_STAGES.length - 1;
  const visitCommitment = VISIT_STAGES
    .slice(0, visitStageIndex + 1)
    .reduce((sum, stage) => sum + stage.points, 0);

  // Negatives apply to the total.
  let penalty = 0;
  for (const negative of negatives) penalty += NEGATIVE_POINTS[negative] ?? 0;

  const total = clamp(projectFit + buyingIntent + evaluation + visitCommitment + penalty, 0, 100);

  // ── Overrides (§6). The number is never the only decision mechanism. ──
  let temperature = temperatureFromScore(total);
  let visitStatus = "NOT_STARTED";
  let visitIntent = "LOW";
  let stage = "active";

  if (visitStageIndex >= 0) { visitStatus = "DISCUSSING"; visitIntent = "MEDIUM"; }
  if (visitStageIndex >= 2) visitStatus = "SCHEDULED";

  // Explicit ask beats the arithmetic — don't wait for the score to reach 55.
  if (overrides.has("explicit_visit_intent")) {
    visitIntent = "HIGH";
    if (TEMPERATURE_RANK[temperature] < TEMPERATURE_RANK.HOT) temperature = TEMPERATURE.HOT;
  }
  if (overrides.has("visit_booked")) {
    visitStatus = "BOOKED";
    visitIntent = "HIGH";
    temperature = TEMPERATURE.PRIORITY_HOT;
  }
  if (overrides.has("visit_completed")) visitStatus = "VISITED";
  // A stop request or a competing purchase closes the lead outright.
  if (overrides.has("not_interested") || overrides.has("bought_elsewhere")) {
    temperature = TEMPERATURE.CLOSED;
    stage = "dead";
  }

  const fitStatus =
    overrides.has("fundamental_mismatch") ||
    signals.configuration_fit === "unavailable" ||
    signals.budget_fit === "incompatible" ||
    signals.budget_fit === "below_unwilling"
      ? "LOW"
      : "OK";

  const level = intentLevel({ actions, visitStageIndex, overrides });

  return {
    lead_score: total,
    temperature,
    crm_label: crmLabel(temperature),
    priority_hot: temperature === TEMPERATURE.PRIORITY_HOT,

    project_fit_score:       projectFit,
    buying_intent_score:     buyingIntent,
    trust_evaluation_score:  evaluation,
    visit_commitment_score:  visitCommitment,
    negative_adjustment:     penalty,

    configuration: signals.configuration ?? null,
    purpose:       signals.purpose ?? null,
    budget:        signals.budget ?? null,
    size_preference: signals.size_preference ?? null,

    intent_level: level,
    visit_intent: visitIntent,
    visit_status: visitStatus,
    fit_status:   fitStatus,
    stage,
    human_handoff: overrides.has("human_handoff"),

    key_objections:       Array.isArray(signals.key_objections) ? signals.key_objections : [],
    last_customer_intent: signals.last_customer_intent ?? "",
    next_best_action: nextBestAction({
      actions, visitStageIndex, overrides, fitStatus, temperature, buyingIntent,
    }),
  };
}

module.exports = {
  scoreLead,
  temperatureFromScore,
  crmLabel,
  TEMPERATURE,
  // Exported so the extraction prompt and any UI stay in step with the tables.
  BUYING_INTENT_POINTS,
  EVALUATION_CRITERIA,
  VISIT_STAGES,
  NEGATIVE_POINTS,
  CONFIGURATION_POINTS,
  BUDGET_POINTS,
  SIZE_POINTS,
};
