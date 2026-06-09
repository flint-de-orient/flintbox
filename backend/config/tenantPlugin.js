const mongoose = require("mongoose");
const { getStore } = require("./tenantContext");

const READ_HOOKS  = ["find", "findOne", "countDocuments"];
const WRITE_HOOKS = ["findOneAndUpdate", "findOneAndDelete", "updateOne", "updateMany", "deleteOne", "deleteMany"];

// Resolve the active tenant id (as a hex string) from the request context.
// Returns null when explicitly unscoped. THROWS when there is no context at all,
// so an unscoped query can never run by accident from a forgotten filter.
function tenantIdStr() {
  const store = getStore();
  if (!store) {
    throw new Error(
      "Tenant context missing: a tenant-scoped query ran outside runWithTenant()/runUnscoped(). " +
      "Wrap the operation in a tenant context (request middleware, seed, or migration)."
    );
  }
  if (store.unscoped) return null;            // explicit cross-tenant escape hatch
  if (!store.tenantId) throw new Error("Tenant context present but tenantId is empty.");
  return String(store.tenantId);
}

const toOid = (id) => new mongoose.Types.ObjectId(id);

// Convert any string-typed tenant_id (e.g. rows inserted into Mongo DIRECTLY by
// n8n) into a real ObjectId for THIS tenant, so the strict ObjectId filter below
// matches them. Uses the native driver (no Mongoose casting) and an indexed
// string-equality filter, so it's cheap and a no-op once data is clean.
async function healStringTenantIds(Model, tid) {
  try {
    await Model.collection.updateMany(
      { tenant_id: tid },                                 // only string-typed docs match a string
      [ { $set: { tenant_id: { $toObjectId: "$tenant_id" } } } ]
    );
  } catch (_) { /* never let a heal failure break a read */ }
}

module.exports = function tenantPlugin(schema) {
  // ── Reads: self-heal stray string tenant_ids, then strict ObjectId filter ──
  schema.pre(READ_HOOKS, async function () {
    const tid = tenantIdStr();
    if (tid === null) return;                 // unscoped
    await healStringTenantIds(this.model, tid);
    this.where({ tenant_id: toOid(tid) });
  });

  // ── Writes / upserts: strict ObjectId equality (upsert seeds tenant_id from it) ──
  schema.pre(WRITE_HOOKS, function () {
    const tid = tenantIdStr();
    if (tid === null) return;                 // unscoped
    this.where({ tenant_id: toOid(tid) });
  });

  // ── Aggregations: self-heal, then prepend a strict $match ──
  schema.pre("aggregate", async function () {
    const tid = tenantIdStr();
    if (tid === null) return;                 // unscoped
    await healStringTenantIds(this.model(), tid);
    this.pipeline().unshift({ $match: { tenant_id: toOid(tid) } });
  });

  // ── Document saves: stamp the correct ObjectId BEFORE validation runs ──
  schema.pre("validate", function () {
    if (this.tenant_id) return;               // already set (migration / explicit)
    const tid = tenantIdStr();
    if (tid === null) return;                 // unscoped insert must set it itself
    this.tenant_id = toOid(tid);
  });

  // ── insertMany ──
  schema.pre("insertMany", function (next, docs) {
    let tid;
    try { tid = tenantIdStr(); } catch (e) { return next(e); }
    if (tid !== null && Array.isArray(docs)) {
      for (const d of docs) if (d && !d.tenant_id) d.tenant_id = toOid(tid);
    }
    next();
  });
};
