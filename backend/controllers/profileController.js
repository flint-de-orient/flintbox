const bcrypt = require("bcryptjs");
const User   = require("../models/User");

const seedAdmin = async () => {
  const existing = await User.findOne({ role: "Admin" });
  if (!existing) {
    const hashed = await bcrypt.hash("123456", 10);
    await User.create({
      name:     "Sayantan Dhara",
      email:    "sayantand652@gmail.com",
      password: hashed,
      role:     "Admin",
    });
    console.log("✅ Admin user seeded");
  }
};

// POST /profile/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: "email and password are required" });

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: "Invalid credentials" });

    return res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// GET /profile
const getProfile = async (req, res) => {
  try {
    const user = await User.findOne({ role: "Admin" }).select("-password");
    if (!user) return res.status(404).json({ error: "No profile found" });
    return res.json(user);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// PUT /profile
const updateProfile = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email)
      return res.status(400).json({ error: "name and email are required" });

    const user = await User.findOne({ role: "Admin" });
    if (!user) return res.status(404).json({ error: "No profile found" });

    user.name  = name.trim();
    user.email = email.trim();
    if (password && password.trim())
      user.password = await bcrypt.hash(password.trim(), 10);

    await user.save();
    console.log("[PUT /profile] Updated:", user.name, user.email);
    return res.json({ success: true, data: { name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// GET /profile/employees
const getEmployees = async (req, res) => {
  try {
    const employees = await User.find({ role: "employee" }).select("-password");
    return res.json(employees);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// POST /profile/employees
const createEmployee = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ error: "name, email and password are required" });

    const exists = await User.findOne({ email: email.trim().toLowerCase() });
    if (exists) return res.status(409).json({ error: "Email already in use" });

    const hashed = await bcrypt.hash(password.trim(), 10);
    const emp = await User.create({ name: name.trim(), email: email.trim().toLowerCase(), password: hashed, role: "employee" });
    return res.status(201).json({ success: true, data: { _id: emp._id, name: emp.name, email: emp.email, role: emp.role } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// DELETE /profile/employees/:id
const deleteEmployee = async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

module.exports = {
  seedAdmin,
  login,
  getProfile,
  updateProfile,
  getEmployees,
  createEmployee,
  deleteEmployee,
};
