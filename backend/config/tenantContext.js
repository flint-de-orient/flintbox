const { AsyncLocalStorage } = require("async_hooks");

// One ALS instance holds the per-request tenant context for the whole app.
// Anything that runs (and anything it awaits) inside als.run(...) can read it.
const als = new AsyncLocalStorage();

// Run `fn` with a tenant id bound to the context. Every tenant-scoped query
// inside `fn` is automatically filtered to this tenant by tenantPlugin.
function runWithTenant(tenantId, fn) {
  return als.run({ tenantId: String(tenantId) }, fn);
}

// Escape hatch: run `fn` with NO tenant filtering. ONLY for trusted cross-tenant
// operations — seeds, migrations, and login (which must find a user by email
// before any tenant is known). Never reachable from a normal request path.
function runUnscoped(fn) {
  return als.run({ unscoped: true }, fn);
}

function getStore() {
  return als.getStore();
}

function getTenantId() {
  const store = als.getStore();
  return store && store.tenantId ? store.tenantId : null;
}

module.exports = { als, runWithTenant, runUnscoped, getStore, getTenantId };
