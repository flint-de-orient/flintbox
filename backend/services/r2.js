const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

// Cloudflare R2 object storage, spoken to over the S3 API.
//
// Enabled only when all five settings are present in .env; otherwise
// projectFiles.js keeps writing uploads to the server's own disk, so local
// development and any existing install keep working untouched.
//
//   R2_ACCOUNT_ID         from the R2 dashboard (Account Details)
//   R2_ACCESS_KEY_ID      R2 API token, "Object Read & Write"
//   R2_SECRET_ACCESS_KEY  shown once when the token is created
//   R2_BUCKET             e.g. flintbox-projects
//   R2_PUBLIC_BASE_URL    the bucket's public URL, no trailing slash:
//                         https://pub-xxxx.r2.dev, or a custom domain

const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
  R2_PUBLIC_BASE_URL,
} = process.env;

const isEnabled = Boolean(
  R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET && R2_PUBLIC_BASE_URL
);

const publicBase = String(R2_PUBLIC_BASE_URL || "").replace(/\/+$/, "");

const client = isEnabled
  ? new S3Client({
      region: "auto", // R2 has no regions; the SDK still requires the field
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    })
  : null;

/** Public URL of a stored object. This is what gets saved in the database. */
const publicUrl = (key) => `${publicBase}/${key}`;

/** True if `url` points at this bucket (as opposed to a legacy /uploads path). */
const owns = (url) => isEnabled && typeof url === "string" && url.startsWith(`${publicBase}/`);

/** The object key behind one of our public urls. */
const keyFromUrl = (url) => (owns(url) ? url.slice(publicBase.length + 1) : null);

/**
 * Upload one file. `body` is a Buffer (multer memory storage).
 * Returns the public url to store alongside the project.
 */
async function putObject({ key, body, contentType }) {
  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      // Files are immutable — a replacement gets a new random key — so they can
      // be cached hard by the CDN and the browser.
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
  return publicUrl(key);
}

/** Delete one object. Never throws: a leftover file is harmless, a failed request is not. */
async function deleteObject(key) {
  try {
    await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  } catch (err) {
    console.warn(`[r2] could not delete ${key}:`, err.message);
  }
}

module.exports = { isEnabled, bucket: R2_BUCKET, publicBase, publicUrl, owns, keyFromUrl, putObject, deleteObject };
