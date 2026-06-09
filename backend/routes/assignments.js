const express    = require("express");
const Assignment = require("../models/Assignment");
const User       = require("../models/User");
const requireAuthTenant = require("../middleware/tenant");

const router = express.Router();

// All assignment routes are authenticated and auto-scoped to the caller's tenant.
router.use(requireAuthTenant);

// GET /assignments — all assignments (this tenant) with employee info
router.get("/", async (req, res) => {
  try {
    const assignments = await Assignment.find().populate("assignedTo", "name email");
    res.json(assignments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /assignments/employee/:userId — contacts assigned to a specific employee
router.get("/employee/:userId", async (req, res) => {
  try {
    const assignments = await Assignment.find({ assignedTo: req.params.userId });
    res.json(assignments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /assignments — assign or reassign a contact to an employee
router.post("/", async (req, res) => {
  try {
    const { contactId, channel, assignedTo } = req.body;
    if (!contactId || !channel || !assignedTo)
      return res.status(400).json({ error: "contactId, channel and assignedTo are required" });

    // findById is auto-scoped → the employee must belong to this tenant.
    const employee = await User.findById(assignedTo);
    if (!employee) return res.status(404).json({ error: "Employee not found" });

    // tenant_id is injected into the filter by the plugin; the upsert inherits it.
    const assignment = await Assignment.findOneAndUpdate(
      { contactId, channel },
      { assignedTo },
      { upsert: true, new: true }
    ).populate("assignedTo", "name email");

    res.json({ success: true, data: assignment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /assignments — unassign a contact
router.delete("/", async (req, res) => {
  try {
    const { contactId, channel } = req.body;
    await Assignment.deleteOne({ contactId, channel });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
