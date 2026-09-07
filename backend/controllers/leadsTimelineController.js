const WpMessage    = require("../models/WpMessage");
const FbMessage    = require("../models/FbMessage");
const InstaMessage = require("../models/InstaMessage");
const Message      = require("../models/Message"); // email
const LeadScore    = require("../models/LeadScore");
const Schedule     = require("../models/Schedule");

// Channels, and the field on each that identifies the contact.
const CHANNELS = [
  { channel: "whatsapp",  label: "WhatsApp",  Model: WpMessage,    key: "number"    },
  { channel: "facebook",  label: "Facebook",  Model: FbMessage,    key: "sender_id" },
  { channel: "instagram", label: "Instagram", Model: InstaMessage, key: "sender_id" },
  { channel: "email",     label: "Email",     Model: Message,      key: "email"     },
];

// The bands the chart stacks. Anything else (CLOSED, or a lead the scorer has
// not reached yet) falls into OTHER so the stack always sums to the real total.
const BANDS = ["COLD", "WARM", "HOT", "PRIORITY_HOT"];

// Rolling ranges, counted back from today.
const RANGES = {
  month: { months: 0,  groupBy: "day"   }, // the current calendar month
  "6m":  { months: 6,  groupBy: "month" },
  "12m": { months: 12, groupBy: "month" },
};
// How many calendar years back may be asked for by name (range=2025).
const YEARS_BACK = 5;
const GROUPS = ["day", "month", "quarter", "year"];

const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── Bucketing ──────────────────────────────────────────────────────────────
// Buckets are built from a local-time calendar walk, so an empty period still
// appears as a zero column instead of silently collapsing the axis.
function bucketsFor(from, to, groupBy) {
  const out = [];
  // Start on the boundary of the period `from` falls in. Walking from a date
  // mid-period (e.g. October, for a 3-year range grouped by year) would step
  // past `to` before reaching the current period and drop it off the chart.
  const cur = startOfPeriod(from, groupBy);
  while (cur <= to) {
    out.push(bucketOf(cur, groupBy));
    if (groupBy === "day")        cur.setDate(cur.getDate() + 1);
    else if (groupBy === "month") cur.setMonth(cur.getMonth() + 1);
    else if (groupBy === "quarter") cur.setMonth(cur.getMonth() + 3);
    else                          cur.setFullYear(cur.getFullYear() + 1);
  }
  // A calendar walk can repeat a bucket (e.g. two months inside one quarter).
  const seen = new Set();
  return out.filter((b) => (seen.has(b.key) ? false : seen.add(b.key)));
}

// First instant of the period `d` falls in.
function startOfPeriod(d, groupBy) {
  const y = d.getFullYear(), m = d.getMonth();
  if (groupBy === "day")     return new Date(y, m, d.getDate());
  if (groupBy === "month")   return new Date(y, m, 1);
  if (groupBy === "quarter") return new Date(y, Math.floor(m / 3) * 3, 1);
  return new Date(y, 0, 1);
}

function bucketOf(d, groupBy) {
  const y = d.getFullYear(), m = d.getMonth();
  if (groupBy === "day")
    return { key: `${y}-${String(m + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
             label: `${d.getDate()} ${MONTH_NAMES[m]}` };
  if (groupBy === "month")
    return { key: `${y}-${String(m + 1).padStart(2, "0")}`, label: `${MONTH_NAMES[m]} ${String(y).slice(2)}` };
  if (groupBy === "quarter")
    return { key: `${y}-Q${Math.floor(m / 3) + 1}`, label: `Q${Math.floor(m / 3) + 1} ${String(y).slice(2)}` };
  return { key: String(y), label: String(y) };
}

// GET /stats/leads-timeline?range=6m&groupBy=month
//
// One row per period: how many leads first made contact in it, split by the
// temperature they carry now, plus how many registrations (nawjan) or site
// visit bookings (the property tenants) were recorded in the same period.
//
// Conversions are counted from the tenant's own registrations collection, NOT
// by matching a booking back to a messaging contact: people register by phone
// or in person without ever messaging, so requiring a match under-counts the
// real figure — it read 0 while the tenant could see an application on screen.
// Tenant scoping is injected by tenantPlugin, so this only ever sees the
// logged-in tenant's leads.
const getLeadsTimeline = async (req, res) => {
  try {
    const now = new Date();
    const thisYear = now.getFullYear();
    const asked = String(req.query.range ?? "");

    // `range` is either a rolling preset ("6m") or a single calendar year
    // ("2025"), which shows Jan–Dec of that year on its own.
    const askedYear = /^\d{4}$/.test(asked) ? Number(asked) : null;
    const isYear = askedYear !== null && askedYear <= thisYear && askedYear >= thisYear - YEARS_BACK;

    const rangeKey = isYear ? String(askedYear) : (RANGES[asked] ? asked : "12m");
    const range = isYear ? { months: 12, groupBy: "month" } : RANGES[rangeKey];
    const groupBy = GROUPS.includes(String(req.query.groupBy)) ? String(req.query.groupBy) : range.groupBy;

    let from, to;
    if (isYear) {
      from = new Date(askedYear, 0, 1);
      // The current year stops at today rather than showing empty months ahead.
      to = askedYear === thisYear
        ? new Date(thisYear, now.getMonth(), now.getDate(), 23, 59, 59, 999)
        : new Date(askedYear, 11, 31, 23, 59, 59, 999);
    } else {
      to = new Date(thisYear, now.getMonth(), now.getDate(), 23, 59, 59, 999);
      from = range.months === 0
        ? new Date(thisYear, now.getMonth(), 1)                       // this month
        : new Date(thisYear, now.getMonth() - (range.months - 1), 1); // whole months back
    }

    // 1. One row per contact per channel, with the date they first appeared.
    const perChannel = await Promise.all(CHANNELS.map(async ({ channel, Model, key }) => {
      const rows = await Model.aggregate([
        { $group: {
            _id: { $trim: { input: { $ifNull: [`$${key}`, ""] } } },
            firstTimestamp: { $min: "$timestamp" },
        } },
      ]);
      return rows
        .filter((r) => r._id && !["null", "undefined"].includes(String(r._id).toLowerCase()))
        .map((r) => ({ channel, contactId: String(r._id), first: new Date(r.firstTimestamp) }));
    }));
    const leads = perChannel.flat().filter((l) => !isNaN(l.first));

    // 2. Temperature per contact, and which contacts booked a visit.
    const scores = await LeadScore.find({}).select("channel contactId temperature visit_status").lean();
    const tempOf = new Map(scores.map((s) => [`${s.channel}::${String(s.contactId).trim()}`, s]));
    // A lead the scorer has not reached yet, or one that is closed, is "OTHER" —
    // so the bands always account for every lead rather than quietly dropping it.
    const bandOf = (lead) => {
      const score = tempOf.get(`${lead.channel}::${lead.contactId}`);
      return score && BANDS.includes(score.temperature) ? score.temperature : "OTHER";
    };

    // Registrations / bookings, dated by when each was recorded.
    const registrations = (await Schedule.find({}).select("createdAt").lean())
      .map((r) => new Date(r.createdAt))
      .filter((d) => !isNaN(d));

    // 3. Fold the leads into their periods.
    const buckets = bucketsFor(from, to, groupBy);
    const index = new Map(buckets.map((b) => [b.key, {
      ...b, total: 0, COLD: 0, WARM: 0, HOT: 0, PRIORITY_HOT: 0, OTHER: 0, converted: 0,
      // Per-channel counts for the same period, so sources can be read as a
      // trend rather than only as a running total.
      ...Object.fromEntries(CHANNELS.map((c) => [c.channel, 0])),
    }]));

    for (const lead of leads) {
      if (lead.first < from || lead.first > to) continue;
      const row = index.get(bucketOf(lead.first, groupBy).key);
      if (!row) continue;
      const band = bandOf(lead);
      row.total += 1;
      row[band] += 1;
      row[lead.channel] += 1;
    }

    // Registrations land in the period they were recorded in.
    for (const at of registrations) {
      if (at < from || at > to) continue;
      const row = index.get(bucketOf(at, groupBy).key);
      if (row) row.converted += 1;
    }

    // Where the leads of this period came from, and how good they turned out to
    // be. Every channel is listed even at zero, so a channel that produced
    // nothing is visibly nothing rather than missing.
    const inRange = leads.filter((l) => l.first >= from && l.first <= to);
    const channels = CHANNELS.map(({ channel, label }) => {
      const mine = inRange.filter((l) => l.channel === channel);
      const row = { channel, label, total: mine.length, COLD: 0, WARM: 0, HOT: 0, PRIORITY_HOT: 0, OTHER: 0 };
      for (const lead of mine) row[bandOf(lead)] += 1;
      return row;
    });

    const series = [...index.values()];
    const totals = series.reduce((a, b) => ({
      total: a.total + b.total, COLD: a.COLD + b.COLD, WARM: a.WARM + b.WARM,
      HOT: a.HOT + b.HOT, PRIORITY_HOT: a.PRIORITY_HOT + b.PRIORITY_HOT,
      OTHER: a.OTHER + b.OTHER, converted: a.converted + b.converted,
    }), { total: 0, COLD: 0, WARM: 0, HOT: 0, PRIORITY_HOT: 0, OTHER: 0, converted: 0 });

    return res.json({
      range: rangeKey,
      groupBy,
      from: from.toISOString(),
      to: to.toISOString(),
      buckets: series,
      channels,
      totals: {
        ...totals,
        conversionRate: totals.total ? Math.round((totals.converted / totals.total) * 1000) / 10 : 0,
      },
    });
  } catch (err) {
    console.error("[GET /stats/leads-timeline] ERROR:", err.message);
    return res.status(500).json({ error: err.message });
  }
};

module.exports = { getLeadsTimeline };
