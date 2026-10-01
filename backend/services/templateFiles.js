const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { runWithTenant } = require("../config/tenantContext");
const r2 = require("./r2");

// The header image of a WhatsApp template. Same storage rules as project files:
// Cloudflare R2 when configured, the server's own disk otherwise.
const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads"));
const PUBLIC_PREFIX = "/uploads";

const MB = 1024 * 1024;
const MAX_BYTES = 5 * MB; // Meta's own limit for a template header image
const MIMES = ["image/jpeg", "image/png"]; // what Meta accepts for an image header
const EXT = { "image/jpeg": ".jpg", "image/png": ".png" };
const SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png":  (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};

class UploadError extends Error {}

const dirFor = (tenantId) => path.join(UPLOAD_ROOT, "templates", String(tenantId));

const upload = multer({
  storage: r2.isEnabled
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: (req, file, cb) => {
          const dir = dirFor(req.user.tenant_id);
          fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
        },
        filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString("hex") + EXT[file.mimetype]),
      }),
  defParamCharset: "utf8",
  limits: { fileSize: MAX_BYTES, files: 1, fields: 30, fieldSize: 64 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.fieldname !== "header_image") return cb(new UploadError(`Unexpected file field "${file.fieldname}"`));
    if (!MIMES.includes(file.mimetype)) return cb(new UploadError("The header image must be a JPG or PNG"));
    cb(null, true);
  },
}).single("header_image");

async function verify(file) {
  if (!file) return;
  if (file.size === 0) throw new UploadError(`"${file.originalname}" is empty`);
  if (file.size > MAX_BYTES) throw new UploadError(`"${file.originalname}" is over ${MAX_BYTES / MB} MB`);
  let head;
  if (file.buffer) head = file.buffer.subarray(0, 12);
  else {
    head = Buffer.alloc(12);
    const handle = await fsp.open(file.path, "r");
    try { await handle.read(head, 0, 12, 0); } finally { await handle.close(); }
  }
  if (!SIGNATURES[file.mimetype](head))
    throw new UploadError(`"${file.originalname}" is not a real ${EXT[file.mimetype].slice(1).toUpperCase()} image`);
}

async function discardUpload(file) {
  if (!file) return;
  if (file.r2Key) return r2.deleteObject(file.r2Key);
  if (file.path) await fsp.unlink(file.path).catch(() => {});
}

/** Accepts `header_image` as multipart/form-data and stores it. */
function acceptTemplateImage(req, res, next) {
  const tenantId = req.user.tenant_id;
  upload(req, res, (err) =>
    // Multer resumes outside the tenant context requireAuthTenant opened.
    runWithTenant(tenantId, async () => {
      if (err) {
        const message =
          err instanceof multer.MulterError
            ? (err.code === "LIMIT_FILE_SIZE" ? `The header image is over ${MAX_BYTES / MB} MB` : err.message)
            : err instanceof UploadError ? err.message
            : null;
        if (message) return res.status(400).json({ error: message });
        console.error("[template upload] ERROR:", err.message);
        return res.status(500).json({ error: "Upload failed" });
      }
      try {
        await verify(req.file);
      } catch (e) {
        await discardUpload(req.file);
        if (e instanceof UploadError) return res.status(400).json({ error: e.message });
        console.error("[template upload] verify ERROR:", e.message);
        return res.status(500).json({ error: "Upload failed" });
      }
      if (req.file && r2.isEnabled) {
        try {
          const key = `templates/${tenantId}/${crypto.randomBytes(16).toString("hex")}${EXT[req.file.mimetype]}`;
          req.file.publicUrl = await r2.putObject({ key, body: req.file.buffer, contentType: req.file.mimetype });
          req.file.r2Key = key;
        } catch (e) {
          console.error("[template upload] R2 ERROR:", e.message);
          return res.status(502).json({ error: "Could not store the image — please try again" });
        }
      }
      next();
    })
  );
}

const toFileRef = (file, tenantId) => ({
  url: file.publicUrl || `${PUBLIC_PREFIX}/templates/${tenantId}/${file.filename}`,
  name: String(file.originalname || "").slice(0, 200),
  mime: file.mimetype,
  size: file.size,
});

/** Best-effort removal of a header image the template no longer uses. */
async function removeStoredImage(url) {
  if (typeof url !== "string" || !url) return;
  if (r2.owns(url)) return r2.deleteObject(r2.keyFromUrl(url));
  if (!url.startsWith(`${PUBLIC_PREFIX}/templates/`)) return;
  const abs = path.resolve(UPLOAD_ROOT, "." + url.slice(PUBLIC_PREFIX.length));
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) return;
  await fsp.unlink(abs).catch(() => {});
}

module.exports = { acceptTemplateImage, discardUpload, removeStoredImage, toFileRef, MAX_BYTES };
