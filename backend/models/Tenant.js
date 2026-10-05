const mongoose = require("mongoose");

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },

    // Which interface this client gets. This is the ONE source of truth for the
    // UI variant: the front end reads it at login, so a client created from the
    // admin panel gets the right screens without any code change. (Before this
    // existed the variant was hardcoded per slug, which only worked for tenants
    // known at build time.) "platform" is FlintBox's own admin tenant.
    category: {
      type: String,
      enum: ["doctor", "realestate", "college", "it", "platform"],
      default: "college",
      index: true,
    },

    // What this client's business actually does, in their own words. Captured at
    // onboarding and shown on the client card. Free text, optional.
    description: { type: String, trim: true, default: "", maxlength: 500 },

    // ── Channel identity → tenant mapping (used by inbound n8n webhooks) ──
    // These are the REAL Meta business identifiers for each tenant. They are how
    // an inbound message is mapped to a tenant WITHOUT trusting any client field.
    // All optional so a tenant can onboard channels incrementally; each is
    // sparse-indexed for fast reverse lookup (empty/unset values are NOT indexed).
    wa_phone_number_id: { type: String, trim: true }, // WhatsApp Cloud API phone_number_id

    // Where this client's OUTBOUND WhatsApp messages go — their own n8n flow,
    // which talks to Meta with their number and token. Held per tenant so a
    // client created from the admin panel can send without a code change, and
    // so nothing can ever go out through another client's number. Empty means
    // sending is off for this client.
    wa_webhook_url: { type: String, trim: true, default: "" },

    // Whether this client's WhatsApp chats are read and scored. The scheme in
    // config/leadScoring.js is written around property enquiries — RERA, site
    // visits, carpet area — so a client in another line of work is better off
    // with scoring off than with scores that mean nothing. Off also means no
    // model calls, and no bill.
    lead_scoring_enabled: { type: Boolean, default: true },
    fb_page_id:         { type: String, trim: true }, // Facebook Page id
    ig_id:              { type: String, trim: true }, // Instagram account id
  },
  { timestamps: true, collection: "tenants" }
);

// Sparse so tenants without a given channel configured aren't all indexed under "".
tenantSchema.index({ wa_phone_number_id: 1 }, { sparse: true });
tenantSchema.index({ fb_page_id: 1 },         { sparse: true });
tenantSchema.index({ ig_id: 1 },              { sparse: true });

// NOTE: Tenant is the ONE model that is NOT tenant-scoped — no tenantPlugin here.
module.exports = mongoose.model("Tenant", tenantSchema);
