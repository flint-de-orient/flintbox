const mongoose    = require("mongoose");
const bcrypt      = require("bcryptjs");
const Tenant      = require("../models/Tenant");
const User        = require("../models/User");
const { webhookEnvKey } = require("../config/tenantWebhook");
const Schedule    = require("../models/Schedule");
const WpMessage   = require("../models/WpMessage");
const FbMessage   = require("../models/FbMessage");
const InstaMessage = require("../models/InstaMessage");
const Message     = require("../models/Message"); // email
const Project     = require("../models/Project");
const { PLATFORM_SLUG } = require("../middleware/platformAdmin");

// Which field identifies one conversation partner on each channel. Same mapping
// the per-tenant dashboard stats use, so the two agree on what "a contact" is.
const CHANNELS = [
  { channel: "whatsapp",  Model: WpMessage,    key: "number"    },
  { channel: "facebook",  Model: FbMessage,    key: "sender_id" },
  { channel: "instagram", Model: InstaMessage, key: "sender_id" },
  { channel: "email",     Model: Message,      key: "email"     },
];

// Rows written straight into Mongo by n8n can carry a STRING tenant_id instead
// of an ObjectId. The plugin heals those on scoped reads, but these aggregations
// run unscoped, so both shapes can come back and must collapse to one key.
const key = (id) => String(id);

/**
 * Messages and distinct contacts per tenant, for one channel.
 *
 * Two-stage group: the inner stage collapses each distinct conversation identity
 * so the outer stage can count messages AND distinct contacts in a single pass —
 * cheaper and far more memory-safe than $addToSet over every identity.
 */
const perTenantChannelStats = (Model, field) =>
  Model.aggregate([
    {
      $group: {
        _id: { tenant: "$tenant_id", who: { $trim: { input: { $ifNull: [`$${field}`, ""] } } } },
        messages: { $sum: 1 },
        last: { $max: "$timestamp" },
      },
    },
    {
      $group: {
        _id: "$_id.tenant",
        messages: { $sum: "$messages" },
        // A blank identity is not a contact, but its messages still count.
        contacts: { $sum: { $cond: [{ $eq: ["$_id.who", ""] }, 0, 1] } },
        last: { $max: "$last" },
      },
    },
  ]);

const emptyChannels = () =>
  CHANNELS.reduce((acc, c) => ({ ...acc, [c.channel]: { messages: 0, contacts: 0 } }), {});

/**
 * GET /admin/clients — every client tenant with its headline figures.
 *
 * Runs unscoped (see requirePlatformAdmin). Cost is a fixed handful of grouped
 * aggregations regardless of how many tenants exist — never a query per tenant.
 */
const getClients = async (req, res) => {
  try {
    const [tenants, users, bookings, projectStats, ...channelStats] = await Promise.all([
      Tenant.find().sort({ createdAt: 1 }).lean(),
      User.find().select("tenant_id name email role").lean(),
      Schedule.aggregate([{ $group: { _id: "$tenant_id", bookings: { $sum: 1 } } }]),
      Project.aggregate([
        { $group: { _id: "$tenant_id", projects: { $sum: 1 }, units: { $sum: { $size: { $ifNull: ["$units", []] } } } } },
      ]),
      ...CHANNELS.map((c) => perTenantChannelStats(c.Model, c.key)),
    ]);

    // Seed one row per tenant, then fold every aggregate into it.
    const rows = new Map();
    for (const t of tenants) {
      if (t.slug === PLATFORM_SLUG) continue; // the platform itself is not a client
      rows.set(key(t._id), {
        _id: String(t._id),
        name: t.name,
        slug: t.slug,
        createdAt: t.createdAt ?? null,
        category: t.category || "college",
        description: t.description || "",
        waWebhookUrl: t.wa_webhook_url || "",
        // True when the server's .env supplies this client's webhook, which
        // takes priority over whatever is on the record.
        waWebhookFromEnv: !!process.env[webhookEnvKey(t.slug)],
        adminEmail: "",
        users: 0,
        messages: 0,
        contacts: 0,
        bookings: 0,
        projects: 0,
        units: 0,
        lastActivity: null,
        perChannel: emptyChannels(),
        // Which inbound channels this client has actually been wired up to.
        channelsConfigured: {
          whatsapp:  !!t.wa_phone_number_id,
          facebook:  !!t.fb_page_id,
          instagram: !!t.ig_id,
        },
      });
    }

    for (const u of users) {
      const row = rows.get(key(u.tenant_id));
      if (!row) continue;
      row.users += 1;
      // First Admin found is the client's contact address.
      if (!row.adminEmail && String(u.role).toLowerCase() === "admin") row.adminEmail = u.email;
    }

    for (const b of bookings) {
      const row = rows.get(key(b._id));
      if (row) row.bookings = b.bookings;
    }

    for (const p of projectStats) {
      const row = rows.get(key(p._id));
      if (row) { row.projects = p.projects; row.units = p.units; }
    }

    channelStats.forEach((stats, i) => {
      const { channel } = CHANNELS[i];
      for (const s of stats) {
        const row = rows.get(key(s._id));
        if (!row) continue;
        row.perChannel[channel] = { messages: s.messages, contacts: s.contacts };
        row.messages += s.messages;
        row.contacts += s.contacts;
        if (s.last && (!row.lastActivity || s.last > row.lastActivity)) row.lastActivity = s.last;
      }
    });

    const clients = [...rows.values()].sort((a, b) => b.messages - a.messages);

    return res.json({
      clients,
      totals: {
        clients:  clients.length,
        users:    clients.reduce((n, c) => n + c.users, 0),
        messages: clients.reduce((n, c) => n + c.messages, 0),
        contacts: clients.reduce((n, c) => n + c.contacts, 0),
        bookings: clients.reduce((n, c) => n + c.bookings, 0),
      },
    });
  } catch (err) {
    console.error("[GET /admin/clients] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load clients" });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Client onboarding
//
// IMPORTANT: everything below runs UNSCOPED (see requirePlatformAdmin), which
// means tenantPlugin adds NO tenant filter to any query. Every read and write
// here must therefore name its tenant_id explicitly — a filter that would be
// safe on a normal route is a cross-tenant operation on this one.
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORIES = ["doctor", "realestate", "college"];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBHOOK_RE = /^https:\/\/\S+$/i;   // the client's own n8n flow, over TLS

/** "" clears it; anything kept must be a plain https URL. */
const readWebhook = (raw) => {
  const url = String(raw ?? "").trim();
  if (url && (!WEBHOOK_RE.test(url) || url.length > 500))
    throw new Error("The WhatsApp webhook must be a full https:// link");
  return url;
};

// POST /admin/clients — create a tenant and its Admin login in one step.
const createClient = async (req, res) => {
  const name     = String(req.body.name ?? "").trim();
  const slug     = String(req.body.slug ?? "").trim().toLowerCase();
  const category = String(req.body.category ?? "").trim();
  const email    = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");
  const tenantId = String(req.body.tenantId ?? "").trim();
  const description = String(req.body.description ?? "").trim();
  let waWebhookUrl;
  try { waWebhookUrl = readWebhook(req.body.waWebhookUrl); }
  catch (e) { return res.status(400).json({ error: e.message }); }

  if (!name)                       return res.status(400).json({ error: "Client name is required" });
  if (!SLUG_RE.test(slug))         return res.status(400).json({ error: "Slug must be 3-40 chars: lowercase letters, digits and hyphens" });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: `Category must be one of: ${CATEGORIES.join(", ")}` });
  if (!EMAIL_RE.test(email))       return res.status(400).json({ error: "A valid admin email is required" });
  if (password.length < 6)         return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (tenantId && !mongoose.isValidObjectId(tenantId))
    return res.status(400).json({ error: "Tenant id must be a 24-character hex ObjectId" });
  if (description.length > 500)
    return res.status(400).json({ error: "Business description must be 500 characters or fewer" });

  try {
    // Check every uniqueness rule BEFORE creating anything, so a clash cannot
    // leave a tenant behind with no login attached to it.
    if (await Tenant.findOne({ slug }).lean())
      return res.status(409).json({ error: `Slug "${slug}" is already taken` });
    if (tenantId && await Tenant.findById(tenantId).lean())
      return res.status(409).json({ error: "That tenant id already exists" });
    // User email is GLOBALLY unique (login resolves a user by email alone).
    if (await User.findOne({ email }).lean())
      return res.status(409).json({ error: `${email} is already used by another account` });

    const tenant = await Tenant.create({
      ...(tenantId ? { _id: new mongoose.Types.ObjectId(tenantId) } : {}),
      name, slug, category, description,
      wa_webhook_url: waWebhookUrl,
    });

    try {
      await User.create({
        tenant_id: tenant._id,
        name: `${name} Admin`,
        email,
        password: await bcrypt.hash(password, 10),
        role: "Admin",
      });
    } catch (userErr) {
      // Never leave a tenant with no way to log into it.
      await Tenant.deleteOne({ _id: tenant._id });
      throw userErr;
    }

    console.log(`[POST /admin/clients] Created "${slug}" (${category}) → ${email}`);
    return res.status(201).json({
      success: true,
      client: { _id: String(tenant._id), name: tenant.name, slug: tenant.slug, category: tenant.category, description: tenant.description, adminEmail: email },
    });
  } catch (err) {
    console.error("[POST /admin/clients] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to create client" });
  }
};

// PATCH /admin/clients/:id — rename a client and/or reset its admin password.
// Slug and category are deliberately NOT editable: the slug is baked into
// booking links and inbound webhook routing.
const updateClient = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "Invalid client id" });

  const name = req.body.name !== undefined ? String(req.body.name).trim() : undefined;
  const password = req.body.password !== undefined ? String(req.body.password) : undefined;
  let waWebhookUrl;
  if (req.body.waWebhookUrl !== undefined) {
    try { waWebhookUrl = readWebhook(req.body.waWebhookUrl); }
    catch (e) { return res.status(400).json({ error: e.message }); }
  }

  if (name === undefined && password === undefined && waWebhookUrl === undefined)
    return res.status(400).json({ error: "Nothing to update" });
  if (name !== undefined && !name) return res.status(400).json({ error: "Client name cannot be empty" });
  if (password !== undefined && password.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters" });

  try {
    const tenant = await Tenant.findById(id).lean();
    if (!tenant) return res.status(404).json({ error: "Client not found" });
    if (tenant.slug === PLATFORM_SLUG)
      return res.status(403).json({ error: "The platform tenant cannot be edited here" });

    const fields = {};
    if (name !== undefined) fields.name = name;
    if (waWebhookUrl !== undefined) fields.wa_webhook_url = waWebhookUrl;
    if (Object.keys(fields).length) await Tenant.updateOne({ _id: tenant._id }, { $set: fields });

    if (password !== undefined) {
      // Unscoped: tenant_id MUST be in the filter, or this would reset whichever
      // Admin happened to match first across the whole database.
      const updated = await User.findOneAndUpdate(
        { tenant_id: tenant._id, role: "Admin" },
        { $set: { password: await bcrypt.hash(password, 10) } },
        { new: true }
      );
      if (!updated) return res.status(404).json({ error: "This client has no Admin user to reset" });
      console.log(`[PATCH /admin/clients] Password reset for "${tenant.slug}"`);
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("[PATCH /admin/clients] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to update client" });
  }
};

module.exports = { getClients, createClient, updateClient };
