const mongoose = require("mongoose");
const Tenant = require("../models/Tenant");
const { verifyToken } = require("../config/auth");
const { runWithTenant } = require("../config/tenantContext");

// Authenticated-route guard for the FRONTEND. The tenant is read from the SIGNED
// login token (authoritative), so a logged-in user can only ever act within their
// own tenant. If the client also sends x-tenant-id it must match the token.
// After resolving, the rest of the request runs inside the tenant context so the
// Mongoose plugin auto-scopes every query — controllers stay tenant-agnostic.
async function requireAuthTenant(req, res, next) {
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
    if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
      return res.status(401).json({ error: "Token missing a valid tenant" });
    }

    // Defense in depth: a mismatched client header is a hard reject.
    const header = req.header("x-tenant-id");
    if (header && String(header) !== String(tenantId)) {
      return res.status(403).json({ error: "Tenant mismatch" });
    }

    const tenant = await Tenant.findById(tenantId).lean();
    if (!tenant) return res.status(403).json({ error: "Unknown tenant" });

    req.tenant = tenant;
    req.user = { id: payload.userId, role: payload.role, tenant_id: String(tenantId) };

    runWithTenant(tenantId, () => next());
  } catch (err) {
    next(err);
  }
}

module.exports = requireAuthTenant;
