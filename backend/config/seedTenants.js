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
    // wa_phone_number_id: "",   // ← Nawjan WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Nawjan Facebook Page id
    // ig_id:              "",   // ← Nawjan Instagram account id
  },
  {
    name: "Easymakan",
    slug: "easymakan",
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
    // wa_phone_number_id: "",   // ← Ledgerit WhatsApp Cloud API phone_number_id
    // fb_page_id:         "",   // ← Ledgerit Facebook Page id
    // ig_id:              "",   // ← Ledgerit Instagram account id
  },
];

async function seedTenants() {
  for (const t of TENANTS) {
    await Tenant.updateOne({ slug: t.slug }, { $setOnInsert: t }, { upsert: true });
  }
  const slugs = (await Tenant.find().select("slug -_id")).map((x) => x.slug);
  console.log(`✅ Tenants ready: ${slugs.join(", ")}`);
}

module.exports = { seedTenants };
