const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { getOverview } = require("../controllers/statsController");
const { getLeadsTimeline } = require("../controllers/leadsTimelineController");
const { getClosedWon } = require("../controllers/closedWonController");

const router = express.Router();

router.get("/overview", requireAuthTenant, getOverview);

// Lead generation over time, split by temperature, for the dashboard charts.
router.get("/leads-timeline", requireAuthTenant, getLeadsTimeline);

// Closed-won leads by channel, for one year at a time.
router.get("/closed-won", requireAuthTenant, getClosedWon);

module.exports = router;
