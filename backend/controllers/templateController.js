const mongoose = require("mongoose");
const Template = require("../models/Template");
const { discardUpload, removeStoredImage, toFileRef } = require("../services/templateFiles");

// Every handler runs inside the tenant context (requireAuthTenant), so the
// tenant plugin scopes each query to the logged-in client on its own.

const CATEGORIES = ["MARKETING", "UTILITY", "AUTHENTICATION"];
const HEADER_FORMATS = ["NONE", "TEXT", "IMAGE"];
const BUTTON_TYPES = ["QUICK_REPLY", "URL", "PHONE_NUMBER"];


const LIMITS = {
  name: 60,
  headerText: 60,
  body: 1024,
  footer: 60,
  buttonText: 25,
  buttons: 3,
  sample: 120,
};

const NAME_RE = /^[a-z0-9_]+$/;          // Meta's rule for template names
const VARIABLE_RE = /\{\{\s*(\d+)\s*\}\}/g;

class ValidationError extends Error {}
const bad = (message) => { throw new ValidationError(message); };

const text = (v, label, max) => {
  const s = v === null || v === undefined ? "" : String(v).trim();
  if (s.length > max) bad(`${label} must be ${max} characters or fewer`);
  return s;
};

/** The variable numbers used in a piece of text, in order of appearance. */
const variablesIn = (value) => {
  const found = [];
  let m;
  VARIABLE_RE.lastIndex = 0;
  while ((m = VARIABLE_RE.exec(String(value || "")))) found.push(Number(m[1]));
  return found;
};

/**
 * The same checks Meta applies when a template is submitted, so a template that
 * looks right here is not rejected there:
 *   - variables numbered from {{1}} with no gaps
 *   - no two variables next to each other
 *   - the body cannot begin or end with a variable
 */
function checkVariables(value, label, { allowStartEnd = true } = {}) {
  const used = variablesIn(value);
  if (!used.length) return 0;

  const highest = Math.max(...used);
  const missing = [];
  for (let i = 1; i <= highest; i++) if (!used.includes(i)) missing.push(`{{${i}}}`);
  if (missing.length) bad(`${label}: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} missing — variables must run from {{1}} with no gaps`);

  if (/\}\}\s*\{\{/.test(value)) bad(`${label}: put some text between two variables`);
  if (!allowStartEnd) {
    const trimmed = String(value).trim();
    if (/^\{\{\s*\d+\s*\}\}/.test(trimmed)) bad(`${label} cannot start with a variable`);
    if (/\{\{\s*\d+\s*\}\}$/.test(trimmed)) bad(`${label} cannot end with a variable`);
  }
  return highest;
}

const parseButtons = (raw) => {
  let list = raw;
  if (typeof list === "string") {
    try { list = JSON.parse(list); } catch { bad("buttons must be a JSON array"); }
  }
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) bad("buttons must be an array");
  if (list.length > LIMITS.buttons) bad(`A template can have at most ${LIMITS.buttons} buttons`);

  return list.map((b, i) => {
    const label = `Button ${i + 1}`;
    if (!b || typeof b !== "object") bad(`${label} is not valid`);
    const type = String(b.type || "").toUpperCase();
    if (!BUTTON_TYPES.includes(type)) bad(`${label}: type must be one of ${BUTTON_TYPES.join(", ")}`);
    const btnText = text(b.text, `${label} text`, LIMITS.buttonText);
    if (!btnText) bad(`${label} needs a label`);

    const out = { type, text: btnText, url: "", phone_number: "" };
    if (type === "URL") {
      const url = text(b.url, `${label} link`, 2000);
      if (!/^https?:\/\/\S+$/i.test(url)) bad(`${label}: enter a full link starting with http:// or https://`);
      out.url = url;
    }
    if (type === "PHONE_NUMBER") {
      const phone = text(b.phone_number, `${label} phone number`, 20);
      if (!/^\+?\d{8,15}$/.test(phone.replace(/[\s-]/g, ""))) bad(`${label}: enter a valid phone number`);
      out.phone_number = phone;
    }
    return out;
  });
};

const parseSamples = (raw, count, label) => {
  let list = raw;
  if (typeof list === "string") {
    try { list = JSON.parse(list); } catch { bad(`${label} samples must be a JSON array`); }
  }
  if (!Array.isArray(list)) list = [];
  const out = [];
  for (let i = 0; i < count; i++) {
    const value = text(list[i], `${label} sample for {{${i + 1}}}`, LIMITS.sample);
    if (!value) bad(`${label}: add an example value for {{${i + 1}}} — Meta asks for one`);
    out.push(value);
  }
  return out;
};

const serialize = (t) => ({
  _id: String(t._id),
  name: t.name,
  category: t.category,
  language: t.language,
  header: {
    format: (t.header && t.header.format) || "NONE",
    text: (t.header && t.header.text) || "",
    image: (t.header && t.header.image) || null,
  },
  body: t.body,
  footer: t.footer || "",
  buttons: t.buttons || [],
  samples: {
    header: (t.samples && t.samples.header) || [],
    body: (t.samples && t.samples.body) || [],
  },
  status: t.status,
  review_note: t.review_note || "",
  reviewed_at: t.reviewed_at || null,
  delete_requested: !!t.delete_requested,
  delete_requested_at: t.delete_requested_at || null,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

const fail = (res, err, label) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err && err.code === 11000) return res.status(409).json({ error: "That template could not be saved — please try again" });
  console.error(`[${label}] ERROR:`, err && err.message);
  return res.status(500).json({ error: "Something went wrong saving the template" });
};

/** Read every template field out of a multipart body. */
function readFields(body, { existing = null, file = null, tenantId }) {
  const name = text(body.name, "Template name", LIMITS.name).toLowerCase();
  if (!name) bad("The template needs a name");
  if (!NAME_RE.test(name)) bad("The name can only use lowercase letters, numbers and underscores");

  const category = String(body.category || "MARKETING").toUpperCase();
  if (!CATEGORIES.includes(category)) bad(`Category must be one of: ${CATEGORIES.join(", ")}`);

  const language = text(body.language, "Language", 10) || "en";

  const headerFormat = String(body.header_format || "NONE").toUpperCase();
  if (!HEADER_FORMATS.includes(headerFormat)) bad(`Header must be one of: ${HEADER_FORMATS.join(", ")}`);

  const bodyText = text(body.body, "Message body", LIMITS.body);
  if (!bodyText) bad("The message body cannot be empty");
  const bodyVars = checkVariables(bodyText, "Message body", { allowStartEnd: false });

  const footer = text(body.footer, "Footer", LIMITS.footer);

  const out = {
    name,
    category,
    language,
    body: bodyText,
    footer,
    buttons: parseButtons(body.buttons),
    samples: { header: [], body: parseSamples(body.body_samples, bodyVars, "Message body") },
    header: { format: headerFormat, text: "", image: null },
  };

  if (headerFormat === "TEXT") {
    const headerText = text(body.header_text, "Header text", LIMITS.headerText);
    if (!headerText) bad("The header text cannot be empty");
    const headerVars = checkVariables(headerText, "Header");
    if (headerVars > 1) bad("A text header can hold only one variable, {{1}}");
    out.header.text = headerText;
    out.samples.header = parseSamples(body.header_samples, headerVars, "Header");
  }

  if (headerFormat === "IMAGE") {
    if (file) out.header.image = toFileRef(file, tenantId);
    else if (existing && existing.header && existing.header.image) out.header.image = existing.header.image;
    else bad("Upload an image for the header");
  }

  return out;
}

// GET /templates
const listTemplates = async (req, res) => {
  try {
    const templates = await Template.find().sort({ updatedAt: -1 }).lean();
    return res.json({ templates: templates.map(serialize) });
  } catch (err) {
    return fail(res, err, "GET /templates");
  }
};

// GET /templates/reviews — templates this client had a review decision on in
// the last week, for the notification bell. Narrow on purpose: the bell shows
// what just happened, not the whole history.
const REVIEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const listReviewNotifications = async (req, res) => {
  try {
    const since = new Date(Date.now() - REVIEW_WINDOW_MS);
    const templates = await Template.find({ reviewed_at: { $gte: since } })
      .sort({ reviewed_at: -1 })
      .limit(20)
      .lean();
    return res.json(
      templates.map((t) => ({
        _id: String(t._id),
        name: t.name,
        status: t.status,
        review_note: t.review_note || "",
        reviewed_at: t.reviewed_at,
      }))
    );
  } catch (err) {
    console.error("[GET /templates/reviews] ERROR:", err && err.message);
    return res.status(500).json({ error: "Failed to load template updates" });
  }
};

// POST /templates — multipart, optional `header_image`.
const createTemplate = async (req, res) => {
  try {
    const fields = readFields(req.body || {}, { file: req.file, tenantId: req.user.tenant_id });
    const template = await Template.create({ ...fields, tenant_slug: req.tenant.slug, status: "SUBMITTED" });
    console.log(`[POST /templates] ${req.tenant.slug} created "${template.name}"`);
    return res.status(201).json({ template: serialize(template.toObject()) });
  } catch (err) {
    await discardUpload(req.file);
    return fail(res, err, "POST /templates");
  }
};

// PATCH /templates/:id — multipart, same shape as create.
const updateTemplate = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    await discardUpload(req.file);
    return res.status(404).json({ error: "Template not found" });
  }
  try {
    const existing = await Template.findOne({ _id: id }).lean();
    if (!existing) {
      await discardUpload(req.file);
      return res.status(404).json({ error: "Template not found" });
    }

    const fields = readFields(req.body || {}, { existing, file: req.file, tenantId: req.user.tenant_id });
    // An edited template is reviewed again — only the platform team moves a
    // template through the review states, from the admin panel.
    fields.status = "SUBMITTED";
    fields.review_note = "";
    fields.reviewed_at = null;
    fields.reviewed_by = "";
    // Editing a template the client had asked us to remove withdraws that ask.
    fields.delete_requested = false;
    fields.delete_requested_at = null;

    const updated = await Template.findOneAndUpdate({ _id: id }, { $set: fields }, { new: true }).lean();
    if (!updated) {
      await discardUpload(req.file);
      return res.status(404).json({ error: "Template not found" });
    }

    // The old image goes only once the new one is safely saved.
    const oldUrl = existing.header && existing.header.image && existing.header.image.url;
    const newUrl = updated.header && updated.header.image && updated.header.image.url;
    if (oldUrl && oldUrl !== newUrl) await removeStoredImage(oldUrl);

    return res.json({ template: serialize(updated) });
  } catch (err) {
    await discardUpload(req.file);
    return fail(res, err, "PATCH /templates/:id");
  }
};

// DELETE /templates/:id — asks the FlintBox team to remove it. The template
// stays put until the team has deleted it on Meta too; see
// platformTemplateController.resolveDeletion.
const requestDeletion = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: "Template not found" });
  try {
    const template = await Template.findOneAndUpdate(
      { _id: id },
      { $set: { delete_requested: true, delete_requested_at: new Date() } },
      { new: true }
    ).lean();
    if (!template) return res.status(404).json({ error: "Template not found" });
    console.log(`[DELETE /templates] ${req.tenant.slug} asked us to remove "${template.name}"`);
    return res.json({ template: serialize(template) });
  } catch (err) {
    return fail(res, err, "DELETE /templates/:id");
  }
};

module.exports = { listTemplates, listReviewNotifications, createTemplate, updateTemplate, requestDeletion };
