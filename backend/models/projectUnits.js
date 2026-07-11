const mongoose = require("mongoose");
const unitSchema = require("./unitSchema");

// Each easymakan project stores its units in its OWN collection.
const PROJECT_COLLECTION = {
  "4th-avenue":  "4th_avenue",
  "aponjon":     "aponjon",
  "green-vista": "green_vista",
};

// Build one Mongoose model per collection (cloning the schema so each gets its
// own hooks/indexes cleanly).
const models = {};
for (const [slug, collection] of Object.entries(PROJECT_COLLECTION)) {
  const modelName = `Unit_${collection}`;
  models[slug] =
    mongoose.models[modelName] || mongoose.model(modelName, unitSchema.clone(), collection);
}

module.exports = {
  PROJECT_COLLECTION,
  models,
  modelForProject: (slug) => models[slug] || null,
  allModels: () => Object.values(models),
};
