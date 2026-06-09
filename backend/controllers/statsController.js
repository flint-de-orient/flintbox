const WpMessage    = require("../models/WpMessage");
const FbMessage    = require("../models/FbMessage");
const InstaMessage = require("../models/InstaMessage");
const Message      = require("../models/Message"); // email

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Collapse a channel's messages into one row per contact. The tenant $match and
// the string→ObjectId self-heal are injected by tenantPlugin, so this is already
// scoped to the logged-in user's tenant.
async function channelConversations(Model, key) {
  const rows = await Model.aggregate([
    { $sort: { timestamp: -1 } },
    {
      $group: {
        _id:            { $trim: { input: { $ifNull: [`$${key}`, ""] } } },
        name:           { $first: "$name" },
        lastMessage:    { $first: "$message" },
        lastTimestamp:  { $first: "$timestamp" },
        firstTimestamp: { $min: "$timestamp" },
        messages:       { $sum: 1 },
      },
    },
  ]);
  // Drop empty / "null" / "undefined" contact ids.
  return rows.filter((r) => r._id && !["null", "undefined"].includes(String(r._id).toLowerCase()));
}

// GET /stats/overview — real, tenant-scoped dashboard metrics.
const getOverview = async (req, res) => {
  try {
    const weekAgo = new Date(Date.now() - WEEK_MS);

    const CHANNELS = [
      { channel: "whatsapp",  Model: WpMessage,    key: "number"    },
      { channel: "facebook",  Model: FbMessage,    key: "sender_id" },
      { channel: "instagram", Model: InstaMessage, key: "sender_id" },
      { channel: "email",     Model: Message,      key: "email"     },
    ];

    const results = await Promise.all(
      CHANNELS.map(async (c) => ({ ...c, convos: await channelConversations(c.Model, c.key) }))
    );

    let totalLeads = 0, totalMessages = 0, activeThisWeek = 0, newThisWeek = 0;
    const perChannel = { whatsapp: 0, facebook: 0, instagram: 0, email: 0 };
    let recent = [];

    for (const { channel, convos } of results) {
      perChannel[channel] = convos.length;
      totalLeads += convos.length;
      for (const r of convos) {
        totalMessages += r.messages;
        if (r.lastTimestamp  && new Date(r.lastTimestamp)  >= weekAgo) activeThisWeek += 1;
        if (r.firstTimestamp && new Date(r.firstTimestamp) >= weekAgo) newThisWeek += 1;
        recent.push({
          contact:       r._id,
          name:          (r.name && String(r.name).trim()) || r._id,
          channel,
          lastMessage:   r.lastMessage || "",
          lastTimestamp: r.lastTimestamp,
        });
      }
    }

    recent.sort((a, b) => +new Date(b.lastTimestamp) - +new Date(a.lastTimestamp));
    recent = recent.slice(0, 6);

    return res.json({ totalLeads, totalMessages, activeThisWeek, newThisWeek, perChannel, recent });
  } catch (err) {
    console.error("[GET /stats/overview] ERROR:", err.message);
    return res.status(500).json({ error: err.message });
  }
};

module.exports = { getOverview };
