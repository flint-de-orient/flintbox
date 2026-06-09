const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const resolveInboundTenant = require("../middleware/resolveInboundTenant");
const { getInstaConversations, getInstaMessages, saveInstaMessage, sendToWebhook } = require("../controllers/instaController");

const router = express.Router();

router.get("/conversations",      requireAuthTenant, getInstaConversations);
router.get("/messages",           requireAuthTenant, getInstaMessages);
router.get("/messages/:senderId", requireAuthTenant, getInstaMessages);
router.post("/messages",          resolveInboundTenant("instagram"), saveInstaMessage); // n8n inbound + frontend reply
router.post("/send",              requireAuthTenant, sendToWebhook);

module.exports = router;
