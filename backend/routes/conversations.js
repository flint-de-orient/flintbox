const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { getConversations } = require("../controllers/conversationsController");

const router = express.Router();

router.get("/", requireAuthTenant, getConversations);

module.exports = router;
