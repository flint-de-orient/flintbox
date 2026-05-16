const express = require("express");
const {
  login, getProfile, updateProfile,
  getEmployees, createEmployee, deleteEmployee,
} = require("../controllers/profileController");

const router = express.Router();

router.post("/login",           login);
router.get("/",                 getProfile);
router.put("/",                 updateProfile);
router.get("/employees",        getEmployees);
router.post("/employees",       createEmployee);
router.delete("/employees/:id", deleteEmployee);

module.exports = router;
