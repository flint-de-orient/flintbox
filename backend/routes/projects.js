const express = require("express");
const requireAuthTenant = require("../middleware/tenant");
const { PROJECT_ID_RE, newProjectId, acceptProjectFiles } = require("../services/projectFiles");
const {
  listProjects,
  createProject,
  updateProject,
  addUnits,
  updateUnit,
} = require("../controllers/projectController");

const router = express.Router();

// Projects are a real-estate feature; other client categories get a clear 403.
const requireRealEstate = (req, res, next) =>
  req.tenant && req.tenant.category === "realestate"
    ? next()
    : res.status(403).json({ error: "Projects are only available to real-estate clients" });

// :projectId is also a directory name for uploads, so it must match the
// generated format exactly before anything touches the filesystem.
const checkProjectId = (req, res, next) => {
  if (!PROJECT_ID_RE.test(req.params.projectId))
    return res.status(404).json({ error: "Project not found" });
  req.projectId = req.params.projectId;
  next();
};

// Assigned before the upload so files land in the new project's own folder.
const assignProjectId = (req, res, next) => {
  req.projectId = newProjectId();
  next();
};

router.use(requireAuthTenant, requireRealEstate);

router.get("/", listProjects);
router.post("/", assignProjectId, acceptProjectFiles, createProject);
router.patch("/:projectId", checkProjectId, acceptProjectFiles, updateProject);
router.post("/:projectId/units", checkProjectId, addUnits);
router.patch("/:projectId/units/:unitId", checkProjectId, updateUnit);

module.exports = router;
