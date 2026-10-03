const bcrypt = require("bcryptjs");
const User   = require("../models/User");
const Tenant = require("../models/Tenant");
const { signToken } = require("../config/auth");
const { runWithTenant, runUnscoped } = require("../config/tenantContext");
const { webhookFor } = require("../config/tenantWebhook");

// One Admin seeded per tenant (keyed by slug). Change these passwords after first
// login. Add an entry here when you onboard a new tenant.
const ADMIN_SEED = {
  nawjan:    { name: "Sayantan Dhara",  email: "sayantand652@gmail.com", password: "123456" },
  easymakan: { name: "Easymakan Admin", email: "admin@easymakan.com",    password: "123456" },
  ledgerit:  { name: "Ledgerit Admin",  email: "admin@ledgerit.in",     password: "ledgerit@123" },
  doctor:    { name: "Doctor Admin",    email: "admin@doctor.com",      password: "123456" },
  admin:     { name: "FlintBox Admin",  email: "flintbox@gmail.com",    password: "Flint@321" },
};

// Ensure every tenant that has a seed entry owns an Admin. Each check/create runs
// inside that tenant's context so the plugin scopes the lookup and stamps tenant_id.
const seedAdmins = async () => {
  const tenants = await Tenant.find(); // Tenant has no plugin → cross-tenant read
  for (const t of tenants) {
    const seed = ADMIN_SEED[t.slug];
    if (!seed) continue;
    await runWithTenant(t._id, async () => {
      const existing = await User.findOne({ role: "Admin" });
      if (!existing) {
        const hashed = await bcrypt.hash(seed.password, 10);
        await User.create({ name: seed.name, email: seed.email.toLowerCase(), password: hashed, role: "Admin" });
        console.log(`✅ Admin seeded for tenant "${t.slug}": ${seed.email}`);
      }
    });
  }
};

// POST /profile/login — runs UNSCOPED: no tenant is known until the user is found.
const login = async (req, res) => {
  try {
    const { email, password, role } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: "email and password are required" });

    const result = await runUnscoped(async () => {
      const user = await User.findOne({ email: email.trim().toLowerCase() });
      if (!user) return null;
      const match = await bcrypt.compare(password, user.password);
      if (!match) return null;
      const tenant = await Tenant.findById(user.tenant_id);
      return { user, tenant };
    });

    if (!result) return res.status(401).json({ error: "Invalid credentials" });
    const { user, tenant } = result;

    // One login page per role: if the request names the door it came through,
    // the account must match it. Credentials are already correct here, so the
    // message can safely point at the right door.
    if (role) {
      const wanted = String(role).trim().toLowerCase();
      const actual = String(user.role || "").trim().toLowerCase();
      if (wanted !== actual) {
        return res.status(403).json({
          error: actual === "admin"
            ? "This is the Employee login. Please use Admin Login instead."
            : "This is the Admin login. Please use Employee Login instead.",
        });
      }
    }

    const token = signToken({
      userId:    String(user._id),
      tenant_id: String(user.tenant_id),
      role:      user.role,
    });

    return res.json({
      success: true,
      token,
      data: {
        _id:         user._id,
        name:        user.name,
        email:       user.email,
        role:        user.role,
        avatarUrl:   user.avatarUrl || "",
        tenant_id:   String(user.tenant_id),
        tenant_slug: tenant ? tenant.slug : "",
        // Decides which interface the client sees. Sent at login so a tenant
        // created from the admin panel gets the right screens with no rebuild.
        tenant_category: tenant ? tenant.category || "college" : "college",
        // Outbound WhatsApp webhook for THIS client. Sent at login for the same
        // reason as the category: a client added from the admin panel can send
        // without anything being rebuilt.
        tenant_webhook: webhookFor(tenant),
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// GET /profile/tenant — who this session belongs to and where its outbound
// WhatsApp goes. Read on every page load, so a webhook added after someone
// signed in reaches them without a fresh login.
const getTenantSettings = async (req, res) => {
  try {
    const tenant = await runUnscoped(() => Tenant.findById(req.user.tenant_id).lean());
    if (!tenant) return res.status(404).json({ error: "Unknown tenant" });
    return res.json({
      tenant_id: String(tenant._id),
      tenant_slug: tenant.slug,
      tenant_category: tenant.category || "college",
      tenant_webhook: webhookFor(tenant),
    });
  } catch (err) {
    console.error("[GET /profile/tenant] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to load tenant settings" });
  }
};

// GET /profile — current tenant's Admin (auto-scoped by the plugin).
const getProfile = async (req, res) => {
  try {
    const user = await User.findOne({ role: "Admin" }).select("-password");
    if (!user) return res.status(404).json({ error: "No profile found" });
    return res.json(user);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// PUT /profile — update current tenant's Admin (auto-scoped).
const updateProfile = async (req, res) => {
  try {
    const { name, email, password, avatarUrl } = req.body;
    if (!name || !email)
      return res.status(400).json({ error: "name and email are required" });

    const user = await User.findOne({ role: "Admin" });
    if (!user) return res.status(404).json({ error: "No profile found" });

    user.name  = name.trim();
    user.email = email.trim();
    if (password && password.trim())
      user.password = await bcrypt.hash(password.trim(), 10);
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl; // "" clears the photo

    await user.save();
    console.log("[PUT /profile] Updated:", user.name, user.email);
    return res.json({ success: true, data: { name: user.name, email: user.email, role: user.role, avatarUrl: user.avatarUrl } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// GET /profile/employees — auto-scoped: Admin only sees their own tenant's employees.
const getEmployees = async (req, res) => {
  try {
    const employees = await User.find({ role: "employee" }).select("-password");
    return res.json(employees);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// POST /profile/employees — created in the caller's tenant context (plugin stamps tenant_id).
const createEmployee = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ error: "name, email and password are required" });

    // Email is GLOBALLY unique, so check across tenants for a clean 409.
    const normalizedEmail = email.trim().toLowerCase();
    const exists = await runUnscoped(() => User.findOne({ email: normalizedEmail }));
    if (exists) return res.status(409).json({ error: "Email already in use" });

    const hashed = await bcrypt.hash(password.trim(), 10);
    const emp = await User.create({ name: name.trim(), email: normalizedEmail, password: hashed, role: "employee" });
    return res.status(201).json({ success: true, data: { _id: emp._id, name: emp.name, email: emp.email, role: emp.role } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// DELETE /profile/employees/:id — auto-scoped: cannot delete another tenant's user.
const deleteEmployee = async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

module.exports = {
  getTenantSettings,
  seedAdmins,
  login,
  getProfile,
  updateProfile,
  getEmployees,
  createEmployee,
  deleteEmployee,
};
