const Tenant = require("../models/Tenant");

// Seed the initial tenants. Channel-identity fields are intentionally left blank
// for you to fill in with each tenant's REAL Meta identifiers so inbound webhooks
// can map messages to the right tenant.
//
//   ┌───────────┬──────────────────────┬──────────────┬──────────────┐
//   │ tenant    │ wa_phone_number_id   │ fb_page_id   │ ig_id        │
//   ├───────────┼──────────────────────┼──────────────┼──────────────┤
//   │ nawjan    │  <PASTE HERE>        │ <PASTE HERE> │ <PASTE HERE> │
//   │ easymakan │  <PASTE HERE>        │ <PASTE HERE> │ <PASTE HERE> │
//   │ ledgerit  │  <PASTE HERE>        │ <PASTE HERE> │ <PASTE HERE> │
//   └───────────┴──────────────────────┴──────────────┴──────────────┘
//
// Uncomment + fill the identity lines below. seedTenants() only sets these on
// FIRST insert ($setOnInsert) so re-running never clobbers values you've edited
// directly in the DB.
const TENANTS = [
  {
    name: "Nawjan",
    slug: "nawjan",
    category: "college",
    // wa_phone_number_id: "",   // ← Nawjan WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Nawjan Facebook Page id
    // ig_id:              "",   // ← Nawjan Instagram account id
  },
  {
    name: "Easymakan",
    slug: "easymakan",
    category: "realestate",
    // wa_phone_number_id: "",   // ← Easymakan WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Easymakan Facebook Page id
    // ig_id:              "",   // ← Easymakan Instagram account id
  },
  {
    // _id is pinned so this tenant carries the SAME id in every environment,
    // which makes its data easy to identify by hand. Only applied on first
    // insert; an existing ledgerit tenant keeps whatever id it already has.
    _id:  "6a2415ed2c035ad161d93795",
    name: "Ledgerit",
    slug: "ledgerit",
    category: "realestate",
    // wa_phone_number_id: "",   // ← Ledgerit WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Ledgerit Facebook Page id
    // ig_id:              "",   // ← Ledgerit Instagram account id
  },
  {
    // FlintBox's OWN tenant — the platform panel, not a client. It holds no
    // messages or leads of its own; its admin reads across every other tenant
    // via /admin/clients. Nothing else in the app treats this slug specially.
    _id:  "6a2415ed2c035ad161d93797",
    name: "FlintBox Admin",
    slug: "admin",
    category: "platform",
  },
  {
    // Clinic / doctor tenant. _id pinned for the same reason as ledgerit above:
    // the same id in every environment. Only applied on first insert.
    _id:  "6a2415ed2c035ad161d93796",
    name: "Doctor",
    slug: "doctor",
    category: "doctor",
    // wa_phone_number_id: "",   // ← Doctor WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Doctor Facebook Page id
    // ig_id:              "",   // ← Doctor Instagram account id
  },
];

async function seedTenants() {
  for (const t of TENANTS) {
    await Tenant.updateOne({ slug: t.slug }, { $setOnInsert: t }, { upsert: true });
    // `category` arrived after these tenants were first seeded, so the
    // $setOnInsert above never reaches a row that already exists. Backfill it
    // once — and only when it is genuinely missing, so a category changed
    // deliberately in the DB is never overwritten on the next restart.
    await Tenant.updateOne(
      { slug: t.slug, $or: [{ category: { $exists: false } }, { category: null }, { category: "" }] },
      { $set: { category: t.category } }
    );
  }
  const slugs = (await Tenant.find().select("slug -_id")).map((x) => x.slug);
  console.log(`✅ Tenants ready: ${slugs.join(", ")}`);
}

module.exports = { seedTenants };
