const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const { getWpConversations } = require("../controllers/wpConversationsController");
const { getWpMessages, saveWpMessage } = require("../controllers/wpMessagesController");

const router = express.Router();

router.get("/conversations",    requireAuthTenant, getWpConversations);
router.get("/messages",         requireAuthTenant, getWpMessages);       // ?number=+91...
router.get("/messages/:number", requireAuthTenant, getWpMessages);       // /:number fallback
router.post("/messages",        resolveInboundTenant("whatsapp"), saveWpMessage); // n8n inbound

module.exports = router;
