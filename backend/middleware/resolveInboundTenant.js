const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const { runWithTenant } = require("../config/tenantContext");

// Tenant resolver for endpoints that are NOT behind the login token:
//   • n8n inbound webhooks (/wp/messages, /fb/messages, /insta/messages)
//   • the public Schedule form (/api/schedule)
//   • the frontend agent-reply saves that reuse these same POST routes
//
// Resolution order (the channel business identity is NEVER trusted from a
// client-supplied tenant field — it's the real Meta id of the receiving account):
//   1. Channel identity from the payload  → Tenant.{wa_phone_number_id|fb_page_id|ig_id}
//   2. Explicit tenant_slug (body or query)
//   3. x-tenant-id header (used by the logged-in frontend posting here)
// If nothing resolves → 400 and log; NEVER default-assign (avoids silent overlap).

const IDENTITY_FIELD = {
  whatsapp:  "wa_phone_number_id",
  facebook:  "fb_page_id",
  instagram: "ig_id",
};

function extractIdentity(channel, body = {}) {
  if (channel === "whatsapp")
    return body.phone_number_id || body.phoneNumberId || (body.metadata && body.metadata.phone_number_id) || "";
  if (channel === "facebook")
    return body.page_id || body.pageId || body.recipient_id || "";
  if (channel === "instagram")
    return body.ig_id || body.igId || body.instagram_id || "";
  return "";
}

module.exports = (channel = null) => async (req, res, next) => {
  try {
    let tenant = null;

    // 1) Channel business identity (n8n).
    const identity = channel ? String(extractIdentity(channel, req.body) || "").trim() : "";
    if (identity) {
      tenant = await Tenant.findOne({ [IDENTITY_FIELD[channel]]: identity }).lean();
    }

    // 2) Explicit tenant_slug fallback (body or query).
    if (!tenant) {
      const slug = (req.body && req.body.tenant_slug) || (req.query && req.query.tenant_slug);
      if (slug) tenant = await Tenant.findOne({ slug: String(slug).trim().toLowerCase() }).lean();
    }

    // 3) x-tenant-id header (frontend agent replies posting to these routes).
    if (!tenant) {
      const header = req.header("x-tenant-id");
      if (header && mongoose.isValidObjectId(header)) tenant = await Tenant.findById(header).lean();
    }

    if (!tenant) {
      console.warn(`[inbound:${channel || "generic"}] tenant unresolved`, {
        identity: identity || null,
        tenant_slug: (req.body && req.body.tenant_slug) || (req.query && req.query.tenant_slug) || null,
        path: req.originalUrl,
      });
      return res.status(400).json({ error: "Unable to resolve tenant for this request" });
    }

    req.tenant = tenant;
    runWithTenant(tenant._id, () => next());
  } catch (err) {
    next(err);
  }
};
