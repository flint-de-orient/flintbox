const WpMessage    = require("../models/WpMessage");
const FbMessage    = require("../models/FbMessage");
const InstaMessage = require("../models/InstaMessage");
const Message      = require("../models/Message"); // email
const ContactStatus = require("../models/ContactStatus");

const CHANNELS = [
  { channel: "whatsapp",  label: "WhatsApp",  Model: WpMessage,    key: "number"    },
  { channel: "facebook",  label: "Facebook",  Model: FbMessage,    key: "sender_id" },
  { channel: "instagram", label: "Instagram", Model: InstaMessage, key: "sender_id" },
  { channel: "email",     label: "Email",     Model: Message,      key: "email"     },
];

const YEARS_BACK = 5;

// GET /stats/closed-won?year=2026
//
// Of the leads that first made contact in a given year, how many have since been
// marked Closed Won on the Contacts page, split by the channel they came from.
//
// This is a COHORT view on purpose: a lead counts in the year it arrived, not
// the year someone happened to update its status. The status has no "closed at"
// timestamp — only updatedAt, which moves whenever anyone edits a note — so
// dating a win by that would make last year's figures change silently.
const getClosedWon = async (req, res) => {
  try {
    const now = new Date();
    const thisYear = now.getFullYear();
    const asked = Number(req.query.year);
    const year = Number.isInteger(asked) && asked <= thisYear && asked >= thisYear - YEARS_BACK
      ? asked
      : thisYear;

    const from = new Date(year, 0, 1);
    const to = new Date(year, 11, 31, 23, 59, 59, 999);

    // One row per contact per channel, dated by their first message.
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
    const leads = perChannel.flat().filter((l) => !isNaN(l.first) && l.first >= from && l.first <= to);

    // The hand-set outcome, keyed the same way the Contacts page writes it.
    const statuses = await ContactStatus.find({}).select("channel contactId status").lean();
    const statusOf = new Map(statuses.map((s) => [`${s.channel}::${String(s.contactId).trim()}`, s.status]));

    const channels = CHANNELS.map(({ channel, label }) => {
      const mine = leads.filter((l) => l.channel === channel);
      let won = 0, lost = 0, open = 0;
      for (const lead of mine) {
        const status = statusOf.get(`${channel}::${lead.contactId}`);
        if (status === "closed_won") won += 1;
        else if (status === "closed_lost") lost += 1;
        else open += 1;
      }
      return {
        channel, label, leads: mine.length, won, lost, open,
        // Share of that channel's leads that were won. Decided leads are the
        // honest denominator for a "win rate", but the plain share of all leads
        // is what a reader expects from the bar, so both are returned.
        winRate: mine.length ? Math.round((won / mine.length) * 1000) / 10 : 0,
        winRateOfDecided: won + lost ? Math.round((won / (won + lost)) * 1000) / 10 : 0,
      };
    });

    const totals = channels.reduce((a, c) => ({
      leads: a.leads + c.leads, won: a.won + c.won, lost: a.lost + c.lost, open: a.open + c.open,
    }), { leads: 0, won: 0, lost: 0, open: 0 });

    return res.json({
      year,
      years: Array.from({ length: 3 }, (_, i) => thisYear - i),
      channels,
      totals: {
        ...totals,
        winRate: totals.leads ? Math.round((totals.won / totals.leads) * 1000) / 10 : 0,
        winRateOfDecided: totals.won + totals.lost
          ? Math.round((totals.won / (totals.won + totals.lost)) * 1000) / 10
          : 0,
      },
    });
  } catch (err) {
    console.error("[GET /stats/closed-won] ERROR:", err.message);
    return res.status(500).json({ error: err.message });
  }
};

module.exports = { getClosedWon };
