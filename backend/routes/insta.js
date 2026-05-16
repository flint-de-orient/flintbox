const express = require("express");
const { getInstaConversations, getInstaMessages, saveInstaMessage, sendToWebhook } = require("../controllers/instaController");

const router = express.Router();

router.get("/conversations",      getInstaConversations);
router.get("/messages",           getInstaMessages);
router.get("/messages/:senderId", getInstaMessages);
router.post("/messages",          saveInstaMessage);
router.post("/send",              sendToWebhook);

module.exports = router;
