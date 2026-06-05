const express  = require("express");
const Schedule = require("../models/Schedule");
const router   = express.Router();

router.post("/", async (req, res) => {
  const { name, dob, gender, phone, email, address, pincode, course, qualification } = req.body;
  if (!name || !phone || !email || !course)
    return res.status(400).json({ error: "name, phone, email and course are required" });
  try {
    const entry = await Schedule.create({
      name, dob, gender, phone, email, address, pincode, course, qualification,
    });
    console.log("[POST /api/schedule] Saved:", entry);
    return res.status(201).json({ message: "Application saved", data: entry });
  } catch (err) {
    console.error("[POST /api/schedule] ERROR:", err.message);
    return res.status(500).json({ error: "Failed to save application" });
  }
});

router.get("/", async (req, res) => {
  try {
    const entries = await Schedule.find().sort({ createdAt: -1 });
    return res.json(entries);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
