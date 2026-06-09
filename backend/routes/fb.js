const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const { getFbConversations, getFbMessages, saveFbMessage, sendToWebhook } = require("../controllers/fbController");

const router = express.Router();

router.get("/conversations",      requireAuthTenant, getFbConversations);
router.get("/messages",           requireAuthTenant, getFbMessages);
router.get("/messages/:senderId", requireAuthTenant, getFbMessages);
router.post("/messages",          resolveInboundTenant("facebook"), saveFbMessage); // n8n inbound + frontend reply
router.post("/send",              requireAuthTenant, sendToWebhook);

module.exports = router;
