/**
 * Checks config/leadScoring.js against the worked examples in
 * Flintbox_Lead_Credit_Score_Assignment_Scheme.md (§9) and the override rules
 * (§6). No database, no API key, no network — run it any time you change a
 * weight:
 *
 *   node scripts/testLeadScoring.js
 */
const assert = require("assert");
const { scoreLead } = require("../config/leadScoring");

let passed = 0;
const check = (name, fn) => {
  try { fn(); passed++; console.log(`  ✔ ${name}`); }
  catch (err) { console.error(`  ✘ ${name}\n      ${err.message}`); process.exitCode = 1; }
};

// A fully-qualified profile: 2BHK available + family + comfortable budget +
// size available = the "starting fit 30" the examples build on.
const FIT_30 = {
  configuration_fit: "available",
  purpose: "family",
  budget_fit: "comfortable",
  size_fit: "available",
};

console.log("Dimension caps");
check("project fit maxes at 30", () => {
  assert.strictEqual(scoreLead(FIT_30).project_fit_score, 30);
});
check("buying intent is capped at 25 even when every intent fires", () => {
  const r = scoreLead({ actions: Object.keys(require("../config/leadScoring").BUYING_INTENT_POINTS) });
  assert.strictEqual(r.buying_intent_score, 25);
});
check("evaluation is capped at 15", () => {
  const r = scoreLead({ actions: ["brochure", "location", "floor_plan", "rera", "possession", "construction_status", "developer_credibility", "loan_emi", "payment_plan"] });
  assert.strictEqual(r.trust_evaluation_score, 15);
});
check("possession and construction_status award the evaluation criterion once", () => {
  const one  = scoreLead({ actions: ["possession"] }).trust_evaluation_score;
  const both = scoreLead({ actions: ["possession", "construction_status"] }).trust_evaluation_score;
  assert.strictEqual(one, 3);
  assert.strictEqual(both, 3);
});
check("a confirmed visit scores the full 30", () => {
  assert.strictEqual(scoreLead({ visit_stages: ["confirmed"] }).visit_commitment_score, 30);
});

// NOTE on the §9 examples: their arithmetic omits Dimension C entirely — every
// worked total is fit + intent + visit, with no evaluation points, even where
// the customer clearly performed evaluation actions (Example B asks RERA and
// possession, both §4 criteria). The tables in §2-§5 and the §13 formula are
// the spec, so the engine awards C and lands 1-12 points above the examples.
// What matters is that the CLASSIFICATION is unchanged in all four cases —
// the assertions below pin the label, and the total to the tables.
console.log("\n§9 worked examples");
check("A — information seeker: WARM (32 with evaluation, doc says 31)", () => {
  const r = scoreLead({ ...FIT_30, actions: ["brochure"] });
  assert.strictEqual(r.lead_score, 32);         // 30 fit + 1 intent + 1 evaluation
  assert.strictEqual(r.temperature, "WARM");
});
check("B — serious researcher: WARM (50 with evaluation, doc says 42)", () => {
  // intent: price 2 + carpet 3 + location 2 + rera 2 + possession 3 = 12  → doc's 42
  // evaluation: location 2 + rera 3 + possession 3 = 8, which the doc omits
  const r = scoreLead({ ...FIT_30, actions: ["price", "carpet_area", "location", "rera", "possession"] });
  assert.strictEqual(r.project_fit_score + r.buying_intent_score, 42);
  assert.strictEqual(r.trust_evaluation_score, 8);
  assert.strictEqual(r.lead_score, 50);
  assert.strictEqual(r.temperature, "WARM");
});
check("C — strong buyer crosses 55 into HOT", () => {
  const r = scoreLead({
    ...FIT_30,
    actions: ["price", "carpet_area", "location", "rera", "loan_emi", "unit_availability", "negotiable_price"],
    visit_stages: ["day_type"],
  });
  assert.ok(r.lead_score >= 55, `expected >= 55, got ${r.lead_score}`);
  assert.strictEqual(r.temperature, "HOT");
});
check("D — full visit progression reaches PRIORITY_HOT", () => {
  const r = scoreLead({
    ...FIT_30,
    actions: ["price", "carpet_area", "location", "rera", "loan_emi", "unit_availability", "negotiable_price"],
    visit_stages: ["confirmed"],
  });
  assert.ok(r.lead_score >= 75, `expected >= 75, got ${r.lead_score}`);
  assert.strictEqual(r.temperature, "PRIORITY_HOT");
});
check("E — a direct visit request is HOT even on a thin profile", () => {
  // "Can I come Sunday around 4 PM?" as the first meaningful message.
  const r = scoreLead({ budget_fit: "unknown", overrides: ["explicit_visit_intent"] });
  assert.ok(r.lead_score < 55, `score should be low, got ${r.lead_score}`);
  assert.strictEqual(r.temperature, "HOT");
  assert.strictEqual(r.visit_intent, "HIGH");
});

console.log("\n§6 overrides");
check("a booked visit is PRIORITY_HOT regardless of score", () => {
  const r = scoreLead({ budget_fit: "unknown", overrides: ["visit_booked"] });
  assert.strictEqual(r.temperature, "PRIORITY_HOT");
  assert.strictEqual(r.visit_status, "BOOKED");
  assert.strictEqual(r.visit_commitment_score, 30);
});
check("not interested closes the lead even at a high score", () => {
  const r = scoreLead({ ...FIT_30, visit_stages: ["confirmed"], overrides: ["not_interested"] });
  assert.strictEqual(r.temperature, "CLOSED");
  assert.strictEqual(r.stage, "dead");
  assert.strictEqual(r.next_best_action, "Stop selling — lead is closed");
});
check("a fundamental mismatch marks fit LOW without inflating the score", () => {
  const r = scoreLead({ configuration_fit: "unavailable", budget_fit: "incompatible", actions: ["price", "brochure", "amenities"] });
  assert.strictEqual(r.fit_status, "LOW");
  assert.strictEqual(r.next_best_action, "Nurture or stop — requirement does not fit");
});
check("human handoff outranks the score for next action", () => {
  const r = scoreLead({ ...FIT_30, overrides: ["human_handoff"] });
  assert.strictEqual(r.human_handoff, true);
  assert.strictEqual(r.next_best_action, "Immediate human handoff");
});

console.log("\n§7 negatives and §8 rules");
check("an unaffordable budget pulls the total down by 20", () => {
  const base = scoreLead({ ...FIT_30, actions: ["price"] }).lead_score;
  const hit  = scoreLead({ ...FIT_30, actions: ["price"], negatives: ["budget_unaffordable"] }).lead_score;
  assert.strictEqual(base - hit, 20);
});
check("the score never leaves 0..100", () => {
  const low  = scoreLead({ negatives: ["budget_unaffordable", "location_unacceptable", "timeline_over_2_years"] });
  const high = scoreLead({ ...FIT_30, actions: Object.keys(require("../config/leadScoring").BUYING_INTENT_POINTS), visit_stages: ["confirmed"] });
  assert.strictEqual(low.lead_score, 0);
  assert.ok(high.lead_score <= 100, `got ${high.lead_score}`);
});
check("repeating a question does not score twice (actions are a set)", () => {
  const once  = scoreLead({ actions: ["price"] }).buying_intent_score;
  const twice = scoreLead({ actions: ["price", "price"] }).buying_intent_score;
  assert.strictEqual(once, twice);
});
check("answering every question without buying behaviour stays WARM, not HOT", () => {
  // Rule 1: chatbot completion is not intent.
  const r = scoreLead({ ...FIT_30, actions: ["general_enquiry", "brochure", "amenities"] });
  assert.ok(r.lead_score < 55, `expected < 55, got ${r.lead_score}`);
  assert.strictEqual(r.temperature, "WARM");
});
check("intent level is independent of the score", () => {
  const comparing = scoreLead({ ...FIT_30, actions: ["comparing_alternatives", "price"] });
  const planning  = scoreLead({ ...FIT_30, actions: ["price"], visit_stages: ["day_type"] });
  assert.strictEqual(comparing.intent_level, "L3_COMPARING");
  assert.strictEqual(planning.intent_level, "L4_PLANNING_VISIT");
});
check("three-label CRM view folds PRIORITY_HOT into HOT", () => {
  assert.strictEqual(scoreLead({ overrides: ["visit_booked"] }).crm_label, "HOT");
  assert.strictEqual(scoreLead({ ...FIT_30, actions: ["brochure"] }).crm_label, "WARM");
  assert.strictEqual(scoreLead({}).crm_label, "COLD");
});

console.log(`\n${passed} check(s) passed${process.exitCode ? " — with failures above" : ""}.`);
