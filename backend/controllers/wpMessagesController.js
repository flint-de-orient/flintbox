const WpMessage = require("../models/WpMessage");
const ToggledNumber = require("../models/ToggledNumber");
const { scheduleScoring } = require("../services/leadScoringRunner");

// Treat "null"/"undefined" strings (from upstream JSON-as-text mistakes) as missing.
const isBadString = (v) => {
  const s = String(v ?? "").trim().toLowerCase();
  return s === "" || s === "null" || s === "undefined";
};
const firstValid = (...vals) => {
  for (const v of vals) if (!isBadString(v)) return String(v).trim();
  return "";
};

const getWpMessages = async (req, res) => {
  try {
    // Accept both /wp/messages?number=... and /wp/messages/:number
    const number = decodeURIComponent(
      (req.query.number || req.params.number || "").trim()
    ).trim();

    if (!number) return res.status(400).json({ error: "number is required" });

    const raw = await WpMessage.find({
      $expr: { $eq: [{ $trim: { input: "$number" } }, number] }
    })
      .sort({ timestamp: 1 })
      .select("sender message image button_text button_url timestamp -_id")
      .lean();

    // Drop messages that are pure garbage ("null"/"undefined" text and no image)
    const messages = raw
      .map((m) => ({
        ...m,
        message:     isBadString(m.message)     ? "" : m.message,
        image:       isBadString(m.image)       ? null : m.image,
        button_text: isBadString(m.button_text) ? "" : m.button_text,
        button_url:  isBadString(m.button_url)  ? "" : m.button_url,
      }))
      .filter((m) => m.message || m.image || m.button_text);

    console.log(`[GET /wp/messages] ${messages.length} messages for ${number}`);
    return res.json(messages);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

const saveWpMessage = async (req, res) => {
  try {
    // Accept number / from / waId / phone from n8n
    const number  = firstValid(req.body.number, req.body.from, req.body.waId, req.body.phone);
    const name    = firstValid(req.body.name, req.body.pushName);
    const message = firstValid(req.body.message, req.body.text, req.body.body);
    const image   = isBadString(req.body.image) ? null : req.body.image;
    const sender  = req.body.sender || "user";
    // Optional CTA button on AI replies (n8n sends button_text / button_url).
    const button_text = firstValid(req.body.button_text, req.body.buttonText);
    const button_url  = firstValid(req.body.button_url, req.body.buttonUrl);

    console.log("BODY:", req.body);

    if (!number || !/\d/.test(number) || (!message && !image)) {
      return res.status(400).json({ error: "valid number and either message or image are required" });
    }
    if (!["user", "ai"].includes(sender)) {
      return res.status(400).json({ error: "sender must be 'user' or 'ai'" });
    }

    // tenant_id is stamped automatically by tenantPlugin from the request context
    // (set by resolveInboundTenant before this handler runs).
    const saved = await WpMessage.create({ number, name, message, image, sender, button_text, button_url, timestamp: new Date() });

    // Every number carries a toggle row, created enabled on first contact.
    // $setOnInsert only, so a number someone has switched OFF is never flipped
    // back on by a later message.
    try {
      await ToggledNumber.updateOne(
        { number },
        { $setOnInsert: { number, enabled: true } },
        { upsert: true }
      );
    } catch (e) {
      // A missing toggle row must never fail the message save — the UI falls
      // back to ON for an unknown number anyway.
      console.warn("[toggled_numbers] upsert failed for", number, e.message);
    }

    // Emit real-time events, namespaced by tenant so they never leak across tenants.
    const io  = req.app.get("io");
    const tid = String(req.tenant._id);
    if (io) {
      io.to(`${tid}:${number}`).emit("new_message", saved);
      io.to(`tenant:${tid}`).emit("conversation_updated", { number, name, lastMessage: message, lastTimestamp: saved.timestamp });
    }

    // Re-score this lead shortly. Only customer messages move the score — an
    // AI reply is not a buying signal. Debounced, so a burst is one extraction.
    // Deliberately not awaited and cannot throw: scoring must never delay or
    // fail a message save.
    if (sender === "user") scheduleScoring(tid, number);

    console.log("SAVED:", saved);
    return res.status(201).json({ success: true, data: saved });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

module.exports = { getWpMessages, saveWpMessage };
