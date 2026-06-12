const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

const userSchema = new mongoose.Schema({
  tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
  name:        { type: String, required: true, trim: true },
  email:       { type: String, required: true, trim: true, unique: true },
  password:    { type: String, required: true },
  role:        { type: String, default: "Admin" },
  avatarColor: { type: String, default: "from-violet-400 to-fuchsia-500" },
  avatarUrl:   { type: String, default: "" }, // profile photo (data URL or external URL)
}, { timestamps: true });

// email stays GLOBALLY unique so login (which runs before any tenant is known)
// can resolve a user by email alone.
userSchema.plugin(tenantPlugin);

module.exports = mongoose.model("User", userSchema, "users");
