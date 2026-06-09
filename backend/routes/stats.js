const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { getOverview } = require("../controllers/statsController");

const router = express.Router();

router.get("/overview", requireAuthTenant, getOverview);

module.exports = router;
