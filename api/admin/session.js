import { clearAdminSession, constantTimeTextEqual, json, requireSameOrigin, setAdminSession } from "../../lib/gallery.js";

const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
function limited(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.until <= now) { attempts.set(ip, { count: 1, until: now + WINDOW_MS }); return false; }
  record.count += 1;
  return record.count > MAX_ATTEMPTS;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") {
    const authenticated = (await import("../../lib/gallery.js")).isAdminRequest(req);
    return json(res, 200, { authenticated, configured: Boolean(process.env.GALLERY_ADMIN_PASSWORD && process.env.GALLERY_SESSION_SECRET && process.env.BLOB_READ_WRITE_TOKEN) });
  }
  if (!["POST", "DELETE"].includes(req.method)) return json(res, 405, { error: "Method not allowed." }, { Allow: "GET, POST, DELETE" });
  if (!requireSameOrigin(req, res)) return;
  if (req.method === "DELETE") { clearAdminSession(res); return json(res, 200, { authenticated: false }); }
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) return json(res, 429, { error: "Too many sign-in attempts. Please wait before trying again." });
  const password = String(req.body?.password || "");
  if (!process.env.GALLERY_ADMIN_PASSWORD || !process.env.GALLERY_SESSION_SECRET || !process.env.BLOB_READ_WRITE_TOKEN) {
    return json(res, 503, { error: "Gallery administration is not configured on this deployment.", code: "GALLERY_SETUP_REQUIRED" });
  }
  if (!constantTimeTextEqual(password, process.env.GALLERY_ADMIN_PASSWORD)) return json(res, 401, { error: "The password was not accepted." });
  attempts.delete(ip);
  setAdminSession(res);
  return json(res, 200, { authenticated: true });
}
