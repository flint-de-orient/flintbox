const mongoose = require("mongoose");
const tenantPlugin = require("../config/tenantPlugin");

// A real-estate project a client adds from the Listings page, with its units
// embedded. Lives in the `projects` collection.
//
// The older per-project collections (4th_avenue, aponjon, green_vista — see
// projectUnits.js) are a separate, fixed inventory and are NOT stored here.

// One uploaded file. `url` is the public path the server wrote it to (see
// services/projectFiles.js); the file itself lives on disk, not in Mongo.
const fileSchema = new mongoose.Schema(
  {
    url:  { type: String, required: true },
    name: { type: String, default: "" }, // original filename, for display
    mime: { type: String, default: "" },
    size: { type: Number, default: 0 },  // bytes
  },
  { _id: false }
);

const unitSchema = new mongoose.Schema(
  {
    unit_no:      { type: String, required: true, trim: true },
    block:        { type: String, default: "", trim: true },
    floor:        { type: Number, default: null },
    type:         { type: String, default: "", trim: true }, // "2BHK", "Shop", "Plot" …
    carpet_area:  { type: Number, default: null },           // sq.ft
    builtup_area: { type: Number, default: null },           // sq.ft
    plot_area:    { type: String, default: "", trim: true }, // free text: units vary (decimal, katha, sq.ft)
    facing:       { type: String, default: "", trim: true },
    price:        { type: Number, default: null },           // ₹
    status:       { type: String, enum: ["available", "sold"], default: "available" },

    // Lower-cased "block|unit_no". Lets a single atomic update refuse a
    // duplicate unit, so two people adding the same unit at once can't both win.
    key:       { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: true } // each unit's _id is its unit id
);

const projectSchema = new mongoose.Schema(
  {
    tenant_id:   { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    tenant_slug: { type: String, default: "", index: true },

    // Human-readable id, generated server-side: "PRJ-7K3F9Q2M".
    project_id:  { type: String, required: true, unique: true },

    name:        { type: String, required: true, trim: true },
    rera_number: { type: String, default: "", trim: true },

    images: {
      type: [fileSchema],
      default: [],
      validate: { validator: (v) => v.length <= 3, message: "A project can have at most 3 images" },
    },
    floor_plan:        { type: fileSchema, default: null },
    structural_design: { type: fileSchema, default: null },
    brochure:          { type: fileSchema, default: null },

    units: { type: [unitSchema], default: [] },
  },
  { timestamps: true, collection: "projects" }
);

// Project names are unique per client, ignoring case.
projectSchema.index(
  { tenant_id: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

projectSchema.plugin(tenantPlugin);

module.exports = mongoose.model("Project", projectSchema);
