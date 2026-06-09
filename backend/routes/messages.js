const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const { getMessages, saveMessage } = require("../controllers/messagesController");

const router = express.Router();

// Read: authenticated frontend.
router.get("/:email", requireAuthTenant, getMessages);
// Write: email inbound (n8n via tenant_slug) + frontend agent reply (via x-tenant-id).
router.post("/", resolveInboundTenant(null), saveMessage);

module.exports = router;
