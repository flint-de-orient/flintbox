const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const { verifyToken } = require("../config/auth");
const { runUnscoped } = require("../config/tenantContext");

// The FlintBox platform tenant. This slug is the only one allowed through here.
const PLATFORM_SLUG = "admin";

/**
 * Guard for the platform panel — the ONE request path in the app that reads
 * across every tenant. It deliberately opens the runUnscoped escape hatch that
 * tenantContext warns is "never reachable from a normal request path", so the
 * checks below are the only thing standing between one client's admin and every
 * other client's data. All three must pass:
 *
 *   1. a valid signed token,
 *   2. whose tenant is the platform tenant, and
 *   3. whose user is an Admin.
 *
 * The slug is re-read from the database by the token's tenant_id — never taken
 * from a header or body, so it cannot be forged by a client.
 */
async function requirePlatformAdmin(req, res, next) {
  try {
    const auth = req.header("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Missing Authorization token" });

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    const tenantId = payload.tenant_id;
    if (!tenantId || !mongoose.isValidObjectId(tenantId))
      return res.status(401).json({ error: "Token missing a valid tenant" });

    const tenant = await Tenant.findById(tenantId).lean();
    if (!tenant) return res.status(403).json({ error: "Unknown tenant" });

    // Deliberately the same opaque message for "not the platform tenant" and
    // "not an admin": a client admin probing this endpoint learns nothing about
    // whether a platform panel exists.
    if (tenant.slug !== PLATFORM_SLUG || String(payload.role).toLowerCase() !== "admin")
      return res.status(403).json({ error: "Not permitted" });

    req.tenant = tenant;
    req.user = { id: payload.userId, role: payload.role, tenant_id: String(tenantId) };

    // Cross-tenant reads start HERE and nowhere else.
    runUnscoped(() => next());
  } catch (err) {
    next(err);
  }
}

module.exports = requirePlatformAdmin;
module.exports.PLATFORM_SLUG = PLATFORM_SLUG;
