const express = require("express");
const requirePlatformAdmin = require("../middleware/platformAdmin");
const { getClients, createClient, updateClient } = require("../controllers/platformController");

const router = express.Router();

// Every route here reads or writes across ALL tenants and is gated by
// requirePlatformAdmin. Do not mount anything on this router without that guard.
router.get("/clients",     requirePlatformAdmin, getClients);
router.post("/clients",    requirePlatformAdmin, createClient);
router.patch("/clients/:id", requirePlatformAdmin, updateClient);

module.exports = router;
