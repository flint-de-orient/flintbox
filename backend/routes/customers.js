const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const {
  listCustomers,
  createCustomer,
  importCustomers,
  updateCustomer,
  deleteCustomer,
} = require("../controllers/customerController");

const router = express.Router();

// Every route is authenticated and auto-scoped to the caller's tenant.
router.use(requireAuthTenant);

router.get("/", listCustomers);
router.post("/", createCustomer);
// Declared before /:id so "import" is not read as an id.
router.post("/import", importCustomers);
router.patch("/:id", updateCustomer);
router.delete("/:id", deleteCustomer);

module.exports = router;
