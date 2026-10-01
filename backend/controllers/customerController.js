const mongoose = require("mongoose");
const Customer = require("../models/Customer");

// Every handler runs inside the tenant context (requireAuthTenant), so the
// tenant plugin scopes each query to the logged-in client on its own.

const CHANNELS = ["whatsapp", "facebook", "instagram", "email"];
const MAX_IMPORT_ROWS = 5000;

class ValidationError extends Error {}
const bad = (message) => { throw new ValidationError(message); };

const text = (v, label, max) => {
  const s = v === null || v === undefined ? "" : String(v).trim();
  if (s.length > max) bad(`${label} must be ${max} characters or fewer`);
  return s;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalise an identity so the same person is always one row — and so it matches
 * what the inbox stores. WhatsApp numbers there are 12 digits starting 91, so a
 * 10-digit Indian number typed into a spreadsheet gets the country code added.
 */
function normaliseCustomerId(raw, channel) {
  const value = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!value) bad("Customer number is required");

  if (channel === "email") {
    const email = value.toLowerCase();
    if (!EMAIL_RE.test(email)) bad(`"${value}" is not a valid email address`);
    return email;
  }

  // Spreadsheets love "+91 98765-43210", "98765 43210", and numbers stored as
  // floats ("9.19877E+11" is caught by the length check below).
  let digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 10 || digits.length > 15) bad(`"${value}" is not a valid phone number`);
  return digits;
}

const parseChannel = (v) => {
  const c = v === null || v === undefined || v === "" ? "whatsapp" : String(v).trim().toLowerCase();
  if (!CHANNELS.includes(c)) bad(`Channel must be one of: ${CHANNELS.join(", ")}`);
  return c;
};

// One customer as the UI wants it.
const serialize = (c) => ({
  _id: String(c._id),
  channel: c.channel,
  customer_name: c.customer_name || "",
  customer_id: c.customer_id,
  email: c.email || "",
  company: c.company || "",
  note: c.note || "",
  notes: (c.notes || []).map((n) => ({
    text: n.text || "",
    author: n.author || "",
    at: n.at,
    type: n.type || "message",
  })),
  source: c.source || "manual",
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

const fail = (res, err, label) => {
  if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
  if (err && err.code === 11000)
    return res.status(409).json({ error: "This customer is already in the list" });
  console.error(`[${label}] ERROR:`, err && err.message);
  return res.status(500).json({ error: "Something went wrong saving the customer" });
};

// Read the fields shared by the add form and an imported row.
const readCustomerFields = (raw) => {
  const channel = parseChannel(raw.channel);
  const customer_id = normaliseCustomerId(raw.customer_id, channel);
  const email = text(raw.email, "Email", 120).toLowerCase();
  if (email && !EMAIL_RE.test(email)) bad(`"${email}" is not a valid email address`);
  return {
    channel,
    customer_id,
    customer_name: text(raw.customer_name, "Customer name", 120),
    email,
    company: text(raw.company, "Company", 120),
    note: text(raw.note, "Note", 1000),
  };
};

// GET /customers
const listCustomers = async (req, res) => {
  try {
    const customers = await Customer.find().sort({ createdAt: -1 }).lean();
    return res.json({ customers: customers.map(serialize) });
  } catch (err) {
    return fail(res, err, "GET /customers");
  }
};

// POST /customers — add one by hand.
const createCustomer = async (req, res) => {
  try {
    const fields = readCustomerFields(req.body || {});
    const customer = await Customer.create({
      ...fields,
      tenant_slug: req.tenant.slug,
      source: "manual",
    });
    return res.status(201).json({ customer: serialize(customer.toObject()) });
  } catch (err) {
    return fail(res, err, "POST /customers");
  }
};

// POST /customers/import — bulk rows read from a spreadsheet in the browser.
// Every row is checked on its own: good rows are saved, bad ones are reported
// back with their row number so nothing fails silently.
const importCustomers = async (req, res) => {
  try {
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : null;
    if (!rows || !rows.length) bad("No rows to import");
    if (rows.length > MAX_IMPORT_ROWS) bad(`Import at most ${MAX_IMPORT_ROWS} rows at a time`);

    const valid = [];
    const validRows = []; // file row number of valid[i]
    const invalid = [];
    const duplicateInFile = [];
    const seen = new Map(); // channel|id -> first row number

    rows.forEach((raw, i) => {
      const rowNumber = Number(raw && raw.__row) || i + 2; // +2: header row, 1-based
      try {
        const fields = readCustomerFields(raw || {});
        const key = `${fields.channel}|${fields.customer_id}`;
        if (seen.has(key)) {
          duplicateInFile.push({ row: rowNumber, customer_id: fields.customer_id, firstSeenRow: seen.get(key) });
          return;
        }
        seen.set(key, rowNumber);
        valid.push({ ...fields, tenant_slug: req.tenant.slug, source: "import" });
        validRows.push(rowNumber);
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        invalid.push({ row: rowNumber, reason: e.message });
      }
    });

    let added = 0;
    const alreadyExisted = [];
    if (valid.length) {
      try {
        // ordered:false keeps going past duplicates instead of stopping dead.
        const docs = await Customer.insertMany(valid, { ordered: false, rawResult: true });
        added = docs.insertedCount ?? (docs.insertedIds ? Object.keys(docs.insertedIds).length : valid.length);
      } catch (e) {
        if (!e.writeErrors) throw e;
        added =
          (e.result && (e.result.insertedCount ?? e.result.nInserted)) ||
          (e.insertedDocs && e.insertedDocs.length) ||
          0;
        for (const we of e.writeErrors) {
          // Mongoose wraps the driver's error, so the code can sit one level down.
          const code = we.code ?? (we.err && we.err.code);
          const row = valid[we.index];
          if (code === 11000) alreadyExisted.push(row ? row.customer_id : "");
          else
            invalid.push({
              row: validRows[we.index] ?? we.index + 2,
              reason: (we.err && we.err.errmsg) || we.errmsg || "could not be saved",
            });
        }
      }
    }

    console.log(
      `[POST /customers/import] ${req.tenant.slug}: ${added} added, ` +
      `${alreadyExisted.length} already present, ${duplicateInFile.length} duplicated in file, ${invalid.length} invalid`
    );

    return res.status(201).json({
      added,
      alreadyExisted: alreadyExisted.length,
      duplicateInFile: duplicateInFile.length,
      invalid,
      total: rows.length,
    });
  } catch (err) {
    return fail(res, err, "POST /customers/import");
  }
};

// PATCH /customers/:id — edit the details, or append a note to the timeline.
const updateCustomer = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: "Customer not found" });

  try {
    const body = req.body || {};
    const $set = {};
    if ("customer_name" in body) $set.customer_name = text(body.customer_name, "Customer name", 120);
    if ("company" in body) $set.company = text(body.company, "Company", 120);
    if ("email" in body) {
      const email = text(body.email, "Email", 120).toLowerCase();
      if (email && !EMAIL_RE.test(email)) bad(`"${email}" is not a valid email address`);
      $set.email = email;
    }
    if ("note" in body) $set.note = text(body.note, "Note", 1000);

    const update = {};
    if (Object.keys($set).length) update.$set = $set;

    if (body.addNote) {
      const noteText = text(body.addNote.text, "Note", 1000);
      if (!noteText) bad("The note cannot be empty");
      update.$push = {
        notes: {
          text: noteText,
          author: text(body.addNote.author, "Author", 120),
          type: text(body.addNote.type, "Note type", 20) || "message",
          at: new Date(),
        },
      };
    }

    if (!Object.keys(update).length) bad("Nothing to update");

    const customer = await Customer.findOneAndUpdate({ _id: id }, update, { new: true }).lean();
    if (!customer) return res.status(404).json({ error: "Customer not found" });
    return res.json({ customer: serialize(customer) });
  } catch (err) {
    return fail(res, err, "PATCH /customers/:id");
  }
};

// DELETE /customers/:id — for rows added or imported by mistake.
const deleteCustomer = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: "Customer not found" });
  try {
    const result = await Customer.deleteOne({ _id: id });
    if (!result.deletedCount) return res.status(404).json({ error: "Customer not found" });
    return res.json({ success: true });
  } catch (err) {
    return fail(res, err, "DELETE /customers/:id");
  }
};

/**
 * Called when a contact is marked "closed won": that person is now a customer,
 * so give them a row here. Never overwrites an existing one, and never breaks
 * the status update it hangs off — a failure here is logged, not thrown.
 */
async function customerFromWonContact({ channel, contactId, contactName, tenantSlug }) {
  try {
    const cleanChannel = CHANNELS.includes(channel) ? channel : "whatsapp";
    await Customer.updateOne(
      { channel: cleanChannel, customer_id: String(contactId).trim() },
      {
        $setOnInsert: {
          channel: cleanChannel,
          customer_id: String(contactId).trim(),
          customer_name: contactName || "",
          tenant_slug: tenantSlug || "",
          source: "won",
        },
      },
      { upsert: true }
    );
  } catch (err) {
    console.warn("[customers] could not add a won contact:", err.message);
  }
}

module.exports = {
  listCustomers,
  createCustomer,
  importCustomers,
  updateCustomer,
  deleteCustomer,
  customerFromWonContact,
};
