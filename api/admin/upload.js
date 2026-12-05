import { randomUUID } from "node:crypto";
import Busboy from "busboy";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { del, put } from "@vercel/blob";
import { GALLERY_CATEGORIES, GalleryConfigError, MAX_PHOTO_BYTES, fail, json, requireAdmin, requireSameOrigin, updateManifest } from "../../lib/gallery.js";

export const config = { api: { bodyParser: false } };
function parseUpload(req) {
  return new Promise((resolve, reject) => {
    let file = null;
    const fields = {};
    let tooManyFiles = false;
    let tooLarge = false;
    let parser;
    try { parser = Busboy({ headers: req.headers, limits: { files: 1, fields: 8, fileSize: MAX_PHOTO_BYTES } }); }
    catch (error) { reject(error); return; }
    parser.on("field", (name, value) => { if (name.length < 40 && value.length <= 2000) fields[name] = value; });
    parser.on("file", (name, stream, info) => {
      if (name !== "photo" || file) { tooManyFiles = true; stream.resume(); return; }
      const chunks = [];
      stream.on("limit", () => { tooLarge = true; });
      stream.on("data", chunk => chunks.push(chunk));
      stream.on("error", reject);
      stream.on("end", () => { file = { buffer: Buffer.concat(chunks), filename: info.filename || "upload" }; });
    });
    parser.on("filesLimit", () => { tooManyFiles = true; });
    parser.on("error", reject);
    parser.on("finish", () => {
      if (tooManyFiles) return reject(Object.assign(new Error("Upload one photo per request."), { statusCode: 400 }));
      if (tooLarge) return reject(Object.assign(new Error("Each photo must be 4 MB or smaller."), { statusCode: 413 }));
      if (!file?.buffer.length) return reject(Object.assign(new Error("Choose a photograph to upload."), { statusCode: 400 }));
      resolve({ file, fields });
    });
    req.pipe(parser);
  });
}
export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." }, { Allow: "POST" });
  if (!requireSameOrigin(req, res)) return;
  if (!requireAdmin(req, res)) return;
  try {
    const contentLength = Number(req.headers["content-length"] || 0);
    if (contentLength > MAX_PHOTO_BYTES + 64 * 1024) return json(res, 413, { error: "Each photograph must be 4 MB or smaller." });
    const { file, fields } = await parseUpload(req);
    const detected = await fileTypeFromBuffer(file.buffer);
    const accepted = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!detected || !accepted.has(detected.mime)) return json(res, 415, { error: "Use a valid JPG, PNG or WEBP photograph." });
    const category = GALLERY_CATEGORIES.includes(fields.category) ? fields.category : "group";
    const id = randomUUID();
    const albumId = String(fields.albumId || "");
    const consentGranted = fields.consentGranted === "true";
    const metadata = await sharp(file.buffer, { failOn: "error", limitInputPixels: 40000000 }).metadata();
    if (!metadata.width || !metadata.height || metadata.width > 12000 || metadata.height > 12000) return json(res, 400, { error: "The image dimensions are too large or invalid." });
    const optimized = await sharp(file.buffer, { failOn: "error", limitInputPixels: 40000000 }).rotate().resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true }).webp({ quality: 84, effort: 4 }).toBuffer();
    const thumbnail = await sharp(file.buffer, { failOn: "error", limitInputPixels: 40000000 }).rotate().resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true }).webp({ quality: 76, effort: 4 }).toBuffer();
    const storagePath = `tutelage-gallery/images/${id}.webp`;
    const thumbnailPath = `tutelage-gallery/thumbnails/${id}.webp`;
    await put(storagePath, optimized, { access: "private", addRandomSuffix: false, contentType: "image/webp", cacheControlMaxAge: 0 });
    try {
      await put(thumbnailPath, thumbnail, { access: "private", addRandomSuffix: false, contentType: "image/webp", cacheControlMaxAge: 0 });
      await updateManifest(manifest => {
        if (albumId && !manifest.albums.some(album => album.id === albumId)) throw Object.assign(new Error("Choose a valid album."), { statusCode: 400 });
        const image = {
          id, albumId, storagePath, thumbnailPath, originalFilename: String(file.filename).replace(/[\\/]/g, "_").slice(0, 160),
          title: String(fields.title || "").trim().slice(0, 120),
          caption: String(fields.caption || "").trim().slice(0, 600),
          category, displayOrder: manifest.images.reduce((max, item) => Math.max(max, Number(item.displayOrder) || 0), -1) + 1,
          published: false, consentGranted, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
        };
        manifest.images.push(image);
        return { image: { id: image.id, title: image.title, category: image.category, published: false } };
      });
    } catch (error) {
      await del([storagePath, thumbnailPath], { access: "private" }).catch(() => {});
      throw error;
    }
    return json(res, 201, { uploaded: true, id, filename: file.filename, message: "Photograph uploaded as an unpublished draft." });
  } catch (error) {
    if (error instanceof GalleryConfigError) return fail(res, error);
    if (error.statusCode) return json(res, error.statusCode, { error: error.message });
    return fail(res, error);
  }
}
