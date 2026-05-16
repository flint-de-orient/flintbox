const express    = require("express");
const Assignment = require("../models/Assignment");
const User       = require("../models/User");

const router = express.Router();

// GET /assignments — all assignments with employee info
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

    const employee = await User.findById(assignedTo);
    if (!employee) return res.status(404).json({ error: "Employee not found" });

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
