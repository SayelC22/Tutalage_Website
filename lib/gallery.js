import { createHmac, timingSafeEqual } from "node:crypto";
import { get, put } from "@vercel/blob";

export const GALLERY_CATEGORIES = ["outings", "classroom", "activities", "celebrations", "group"];
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const MANIFEST_PATH = "tutelage-gallery/manifest.json";
const COOKIE_NAME = "tutelage_gallery_admin";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export class GalleryConfigError extends Error {}
export class GalleryConflictError extends Error {}

export function galleryStorageReady() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}
export function ensureGalleryConfig() {
  if (!galleryStorageReady()) throw new GalleryConfigError("Gallery storage is not configured. Connect a private Vercel Blob store and set BLOB_READ_WRITE_TOKEN.");
}
export function json(res, status, payload, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  Object.entries(headers).forEach(([key, value]) => res.setHeader(key, value));
  res.end(JSON.stringify(payload));
}
export function fail(res, error) {
  if (error instanceof GalleryConfigError) return json(res, 503, { error: error.message, code: "GALLERY_SETUP_REQUIRED" });
  if (error instanceof GalleryConflictError || error?.status === 412 || /precondition/i.test(error?.name || "")) return json(res, 409, { error: "Gallery content changed in another request. Reload and try again.", code: "GALLERY_CONFLICT" });
  console.error("Gallery API error:", error);
  return json(res, 500, { error: "The gallery request could not be completed." });
}
export function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map(part => part.trim()).filter(Boolean).map(part => {
    const separator = part.indexOf("=");
    return separator < 0 ? [part, ""] : [part.slice(0, separator), decodeURIComponent(part.slice(separator + 1))];
  }));
}
function sessionSecret() {
  const secret = process.env.GALLERY_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new GalleryConfigError("Set GALLERY_SESSION_SECRET to a random value with at least 32 characters.");
  return secret;
}
function signSession(payload) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}
function expectedOrigin(req) {
  const protocol = req.headers["x-forwarded-proto"]?.split(",")[0] || (process.env.NODE_ENV === "production" ? "https" : "http");
  const host = req.headers["x-forwarded-host"]?.split(",")[0] || req.headers.host;
  return `${protocol}://${host}`;
}
export function requireSameOrigin(req, res) {
  const origin = req.headers.origin;
  if (!origin || origin !== expectedOrigin(req)) {
    json(res, 403, { error: "Request origin was not accepted." });
    return false;
  }
  return true;
}
export function isAdminRequest(req) {
  try {
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    if (!token) return false;
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return false;
    const expected = Buffer.from(signSession(payload));
    const actual = Buffer.from(signature);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(data.exp) && data.exp > Date.now();
  } catch { return false; }
}
export function requireAdmin(req, res) {
  if (!isAdminRequest(req)) {
    json(res, 401, { error: "Sign in to manage the gallery.", code: "ADMIN_AUTH_REQUIRED" });
    return false;
  }
  return true;
}
export function setAdminSession(res) {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_TTL_MS })).toString("base64url");
  const token = `${payload}.${signSession(payload)}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`);
}
export function clearAdminSession(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
}
export function constantTimeTextEqual(a, b) {
  const aa = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
export async function readManifest() {
  ensureGalleryConfig();
  const stored = await get(MANIFEST_PATH, { access: "private" });
  if (!stored) return { manifest: { version: 1, albums: [], images: [] }, etag: null };
  const manifest = await new Response(stored.stream).json();
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.albums) || !Array.isArray(manifest.images)) throw new Error("Stored gallery manifest is invalid.");
  return { manifest, etag: stored.blob.etag };
}
async function writeManifest(manifest, etag) {
  await put(MANIFEST_PATH, JSON.stringify(manifest), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: Boolean(etag),
    ...(etag ? { ifMatch: etag } : {}),
    contentType: "application/json; charset=utf-8",
    cacheControlMaxAge: 0
  });
}
export async function updateManifest(update) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { manifest, etag } = await readManifest();
    const result = await update(manifest);
    try {
      await writeManifest(manifest, etag);
      return result;
    } catch (error) {
      const conflict = error?.status === 412 || /precondition|already exists/i.test(`${error?.name || ""} ${error?.message || ""}`);
      if (!conflict) throw error;
      if (attempt === 2) throw new GalleryConflictError("Manifest was updated concurrently.");
    }
  }
}
export async function getPrivateImage(pathname) {
  ensureGalleryConfig();
  return get(pathname, { access: "private" });
}
