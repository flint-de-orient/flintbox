const express = require("express");
const requirePlatformAdmin = require("../middleware/platformAdmin");
const { getClients, getClientUsage, createClient, updateClient } = require("../controllers/platformController");
const { listAllTemplates, reviewTemplate, resolveDeletion } = require("../controllers/platformTemplateController");

const router = express.Router();

// Every route here reads or writes across ALL tenants and is gated by
// requirePlatformAdmin. Do not mount anything on this router without that guard.
router.get("/clients",     requirePlatformAdmin, getClients);
router.post("/clients",    requirePlatformAdmin, createClient);
router.patch("/clients/:id", requirePlatformAdmin, updateClient);
router.get("/clients/:id/usage", requirePlatformAdmin, getClientUsage);

// Template verification — every client's submitted templates.
router.get("/templates",        requirePlatformAdmin, listAllTemplates);
router.patch("/templates/:id",  requirePlatformAdmin, reviewTemplate);
router.patch("/templates/:id/deletion", requirePlatformAdmin, resolveDeletion);

module.exports = router;
