const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { acceptTemplateImage } = require("../services/templateFiles");
const {
  listTemplates,
  createTemplate,
  updateTemplate,
  listReviewNotifications,
  requestDeletion,
} = require("../controllers/templateController");

const router = express.Router();

// Every route is authenticated and auto-scoped to the caller's tenant.
router.use(requireAuthTenant);

router.get("/", listTemplates);
// Declared before any /:param route so "reviews" is not read as a parameter.
router.get("/reviews", listReviewNotifications);
router.post("/", acceptTemplateImage, createTemplate);
router.patch("/:id", acceptTemplateImage, updateTemplate);
router.delete("/:id", requestDeletion);

module.exports = router;
