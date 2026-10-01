const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { runWithTenant } = require("../config/tenantContext");
const Project = require("../models/Project");
const r2 = require("./r2");

// Where a project's images, floor plan, structural design and brochure are kept.
//
// With R2 configured (see services/r2.js) files go to Cloudflare and the project
// stores the public https url — which is what the front end renders and what n8n
// can hand to WhatsApp. Without it they are written to disk and served from
// /uploads, so development and older installs keep working unchanged.
//
// Files are named after the project — demo_1.jpg, demo_floor_plan.pdf,
// demo_brochure.pdf — so they are recognisable in the Cloudflare dashboard. The
// folder above them is still unguessable (tenant id + project id), which is what
// keeps a public bucket from being browsable by outsiders.
const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"));
const PUBLIC_PREFIX = "/uploads";

const MB = 1024 * 1024;
const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];
const DOC_MIMES = [...IMAGE_MIMES, "application/pdf"];

// Size caps are per file TYPE, so the same rule applies wherever the file is
// uploaded: a brochure and a floor plan are both PDFs and both get 50 MB.
const MAX_PDF_BYTES = 50 * MB;
const MAX_IMAGE_BYTES = 20 * MB;
const MAX_UPLOAD_BYTES = Math.max(MAX_PDF_BYTES, MAX_IMAGE_BYTES);
const maxBytesFor = (mime) => (mime === "application/pdf" ? MAX_PDF_BYTES : MAX_IMAGE_BYTES);

const FILE_FIELDS = {
  images:            { maxCount: 3, mimes: IMAGE_MIMES, label: "Project image" },
  floor_plan:        { maxCount: 1, mimes: DOC_MIMES,   label: "Floor plan" },
  structural_design: { maxCount: 1, mimes: DOC_MIMES,   label: "Structural design" },
  brochure:          { maxCount: 1, mimes: DOC_MIMES,   label: "Brochure" },
};
const MAX_IMAGES = 3;
const SINGLE_FILE_FIELDS = ["floor_plan", "structural_design", "brochure"];

// The extension comes from the checked mime type, never the uploaded filename,
// so nothing can be stored as .html/.svg and served back as a page.
const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf" };

// The browser-declared mime type is only a claim; the first bytes are checked too.
const SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png":  (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
  "application/pdf": (b) => b.toString("ascii", 0, 5) === "%PDF-",
};

const PROJECT_ID_RE = /^PRJ-[A-Z0-9]{8}$/;
const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O or 1/I lookalikes

const newProjectId = () =>
  "PRJ-" + Array.from({ length: 8 }, () => ID_ALPHABET[crypto.randomInt(ID_ALPHABET.length)]).join("");

// "Green Vista Phase 2" → "green-vista-phase-2"
const slugifyName = (name) =>
  String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "project";

const projectDir = (tenantId, projectId) =>
  path.join(UPLOAD_ROOT, "projects", String(tenantId), projectId);

const objectKey = (tenantId, projectId, filename) =>
  `projects/${tenantId}/${projectId}/${filename}`;

const typesLabel = (mimes) =>
  mimes.includes("application/pdf") ? "a PDF, JPG, PNG or WebP" : "a JPG, PNG or WebP image";

class UploadError extends Error {}

// R2 uploads are held in memory so they can be checked and named before they are
// sent on; disk uploads land under a temporary random name and are renamed once
// the project's name is known.
const storage = r2.isEnabled
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, file, cb) => {
        const dir = projectDir(req.user.tenant_id, req.projectId);
        fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
      },
      filename: (req, file, cb) => cb(null, `.tmp-${crypto.randomBytes(12).toString("hex")}`),
    });

const upload = multer({
  storage,
  defParamCharset: "utf8", // keep non-ASCII original filenames readable
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 6, fields: 10, fieldSize: 64 * 1024 },
  fileFilter: (req, file, cb) => {
    const rule = FILE_FIELDS[file.fieldname];
    if (!rule) return cb(new UploadError(`Unexpected file field "${file.fieldname}"`));
    if (!rule.mimes.includes(file.mimetype))
      return cb(new UploadError(`${rule.label} must be ${typesLabel(rule.mimes)}`));
    cb(null, true);
  },
}).fields(Object.entries(FILE_FIELDS).map(([name, r]) => ({ name, maxCount: r.maxCount })));

const allFiles = (files) => Object.values(files || {}).flat();

// Throw away uploads that never made it onto a project (a validation failure, a
// duplicate name, a lost race). Safe to call twice.
async function discardUploads(files) {
  await Promise.all(
    allFiles(files).map((f) =>
      f.r2Key ? r2.deleteObject(f.r2Key) : f.path ? fsp.unlink(f.path).catch(() => {}) : null
    )
  );
}

async function verifyUploads(files) {
  for (const f of allFiles(files)) {
    const rule = FILE_FIELDS[f.fieldname];
    if (f.size === 0) throw new UploadError(`${rule.label} "${f.originalname}" is empty`);
    const maxBytes = maxBytesFor(f.mimetype);
    if (f.size > maxBytes)
      throw new UploadError(`${rule.label} "${f.originalname}" is over ${maxBytes / MB} MB`);

    let head;
    if (f.buffer) {
      head = f.buffer.subarray(0, 12);
    } else {
      head = Buffer.alloc(12);
      const handle = await fsp.open(f.path, "r");
      try { await handle.read(head, 0, 12, 0); } finally { await handle.close(); }
    }
    if (!SIGNATURES[f.mimetype](head))
      throw new UploadError(
        `${rule.label} "${f.originalname}" is not a real ${EXT[f.mimetype].slice(1).toUpperCase()} file`
      );
  }
}

/**
 * Give every uploaded file its final name: <project>_1.jpg … <project>_3.jpg for
 * images, <project>_floor_plan / _structural_design / _brochure for documents.
 *
 * On an edit the numbers of the images being KEPT are left alone, so a new image
 * never lands on a slot that is still in use. A number freed by an image removed
 * in the same request may be taken — the file there is being replaced anyway.
 */
async function assignNames(req) {
  const isUpdate = Boolean(req.params && req.params.projectId);
  const existing = isUpdate ? await Project.findOne({ project_id: req.projectId }).lean() : null;

  const bodyName = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const slug = slugifyName(bodyName || (existing && existing.name));

  // Which image numbers stay occupied after this request.
  const taken = new Set();
  if (existing) {
    let removing = [];
    try { removing = JSON.parse(req.body.remove || "[]"); } catch { /* the controller reports this */ }
    const removingSet = new Set(Array.isArray(removing) ? removing.map(String) : []);
    for (const img of existing.images || []) {
      if (removingSet.has(img.url)) continue;
      const m = /_(\d+)\.[a-z0-9]+$/i.exec(img.url);
      if (m) taken.add(Number(m[1]));
    }
  }

  const nextSlot = () => {
    let n = 1;
    while (taken.has(n)) n += 1;
    taken.add(n);
    return n;
  };

  for (const [field, list] of Object.entries(req.files || {})) {
    for (const f of list) {
      const suffix = field === "images" ? String(nextSlot()) : field;
      f.storedName = `${slug}_${suffix}${EXT[f.mimetype]}`;
    }
  }
}

// Send the verified files to R2 and remember where each one landed. Anything
// already uploaded is removed if a later file fails, so a half-done upload
// never leaves orphans behind.
async function sendToR2(files, tenantId, projectId) {
  const sent = [];
  try {
    for (const f of allFiles(files)) {
      const key = objectKey(tenantId, projectId, f.storedName);
      f.publicUrl = await r2.putObject({ key, body: f.buffer, contentType: f.mimetype });
      f.r2Key = key;
      sent.push(f);
    }
  } catch (err) {
    await Promise.all(sent.map((f) => r2.deleteObject(f.r2Key)));
    for (const f of sent) { delete f.publicUrl; delete f.r2Key; }
    throw err;
  }
}

// Disk equivalent: move each upload from its temporary name to its final one.
async function renameOnDisk(files) {
  for (const f of allFiles(files)) {
    const target = path.join(path.dirname(f.path), f.storedName);
    // Replacing a document reuses its name; Windows rename fails onto an
    // existing file, so clear the way first.
    await fsp.unlink(target).catch(() => {});
    await fsp.rename(f.path, target);
    f.path = target;
    f.filename = f.storedName;
  }
}

const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: `A file is over the ${MAX_UPLOAD_BYTES / MB} MB limit`,
  LIMIT_FILE_COUNT: "Too many files in one upload",
  LIMIT_UNEXPECTED_FILE: "Too many files for one field (max 3 images, 1 of each document)",
};

// Accepts the project's file fields as multipart/form-data. Expects req.user
// (from requireAuthTenant) and req.projectId to be set already.
function acceptProjectFiles(req, res, next) {
  const tenantId = req.user.tenant_id;
  upload(req, res, (err) =>
    // Multer resumes from the request stream's callbacks, which run OUTSIDE the
    // tenant context requireAuthTenant opened. Re-enter it, or every scoped
    // query after this would throw "Tenant context missing".
    runWithTenant(tenantId, async () => {
      if (err) {
        // Multer has already removed whatever it wrote before failing.
        const message =
          err instanceof multer.MulterError ? MULTER_MESSAGES[err.code] || err.message
          : err instanceof UploadError ? err.message
          : null;
        if (message) return res.status(400).json({ error: message });
        console.error("[project upload] ERROR:", err.message);
        return res.status(500).json({ error: "Upload failed" });
      }
      try {
        await verifyUploads(req.files);
        await assignNames(req);
      } catch (e) {
        await discardUploads(req.files);
        if (e instanceof UploadError) return res.status(400).json({ error: e.message });
        console.error("[project upload] verify ERROR:", e.message);
        return res.status(500).json({ error: "Upload failed" });
      }
      try {
        if (r2.isEnabled) await sendToR2(req.files, tenantId, req.projectId);
        else await renameOnDisk(req.files);
      } catch (e) {
        await discardUploads(req.files);
        console.error("[project upload] store ERROR:", e.message);
        return res.status(502).json({ error: "Could not store the file — please try again" });
      }
      next();
    })
  );
}

const toFileRef = (file, tenantId, projectId) => ({
  url: file.publicUrl || `${PUBLIC_PREFIX}/${objectKey(tenantId, projectId, file.filename)}`,
  name: String(file.originalname || "").slice(0, 200),
  mime: file.mimetype,
  size: file.size,
});

// Delete files a project no longer references, from wherever they live. Best
// effort: a leftover file is harmless, whereas throwing here would fail a
// request whose database write already succeeded.
async function removeStoredFiles(urls) {
  await Promise.all(
    urls.map(async (url) => {
      if (typeof url !== "string") return;
      if (r2.owns(url)) return r2.deleteObject(r2.keyFromUrl(url));
      // Files uploaded before R2 was switched on are still on disk.
      if (!url.startsWith(`${PUBLIC_PREFIX}/projects/`)) return;
      const abs = path.resolve(UPLOAD_ROOT, "." + url.slice(PUBLIC_PREFIX.length));
      if (!abs.startsWith(UPLOAD_ROOT + path.sep)) return; // never outside the upload root
      await fsp.unlink(abs).catch(() => {});
    })
  );
}

module.exports = {
  UPLOAD_ROOT,
  PUBLIC_PREFIX,
  MAX_IMAGES,
  SINGLE_FILE_FIELDS,
  PROJECT_ID_RE,
  newProjectId,
  acceptProjectFiles,
  discardUploads,
  removeStoredFiles,
  toFileRef,
};
