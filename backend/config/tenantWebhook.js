/**
 * The env key holding a client's outbound WhatsApp webhook: the slug in capitals,
 * anything that is not a letter or digit turned into an underscore.
 *   easymakan      → WA_WEBHOOK_EASYMAKAN
 *   flint-deorient → WA_WEBHOOK_FLINT_DEORIENT
 */
const webhookEnvKey = (slug) =>
  `WA_WEBHOOK_${String(slug || "").toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;

/**
 * Where this client's outbound WhatsApp goes. The server's own .env wins, so a
 * URL can be kept off the repo entirely; the client record is the fallback, so
 * a client added from the admin panel can send with no deploy. Empty means
 * sending is off for that client — it NEVER falls back to another client's.
 */
const webhookFor = (tenant) => {
  if (!tenant) return "";
  const fromEnv = process.env[webhookEnvKey(tenant.slug)];
  return String(fromEnv || tenant.wa_webhook_url || "").trim();
};

module.exports = { webhookEnvKey, webhookFor };
