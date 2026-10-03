const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const {
  login, getProfile, getTenantSettings, updateProfile,
  getEmployees, createEmployee, deleteEmployee,
} = require("../controllers/profileController");

const router = express.Router();

// Login is the ONLY unauthenticated route here — it resolves the tenant itself.
router.post("/login",           login);

// Everything else is authenticated and auto-scoped to the caller's tenant.
router.get("/tenant",           requireAuthTenant, getTenantSettings);
router.get("/",                 requireAuthTenant, getProfile);
router.put("/",                 requireAuthTenant, updateProfile);
router.get("/employees",        requireAuthTenant, getEmployees);
router.post("/employees",       requireAuthTenant, createEmployee);
router.delete("/employees/:id", requireAuthTenant, deleteEmployee);

module.exports = router;
