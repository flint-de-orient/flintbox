const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { getChatMessages } = require("../controllers/chatController");

const router = express.Router();

router.get("/:email", requireAuthTenant, getChatMessages);

module.exports = router;
