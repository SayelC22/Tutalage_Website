import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { GALLERY_CATEGORIES, GalleryConfigError, fail, getPrivateImage, json, readManifest, requireAdmin, requireSameOrigin, updateManifest } from "../../lib/gallery.js";

const validCategory = value => GALLERY_CATEGORIES.includes(value);
const slugify = value => String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
function adminImage(image) {
  return { ...image, storagePath: undefined, thumbnailPath: undefined,
    imageUrl: `/api/gallery?image=${encodeURIComponent(image.id)}&size=full`,
    thumbnailUrl: `/api/gallery?image=${encodeURIComponent(image.id)}&size=thumb` };
}
async function publicPhoto(res, manifest, id, size = "thumb") {
  const image = manifest.images.find(item => item.id === id);
  if (!image) return json(res, 404, { error: "Photo not found." });
  const blob = await getPrivateImage(size === "full" ? image.storagePath : image.thumbnailPath);
  if (!blob?.stream) return json(res, 404, { error: "Photo not found." });
  const { Readable } = await import("node:stream");
  res.statusCode = 200;
  res.setHeader("Content-Type", blob.blob.contentType || "image/webp");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  return Readable.fromWeb(blob.stream).pipe(res);
}
function errorResponse(res, error) {
  if (error?.statusCode) return json(res, error.statusCode, { error: error.message });
  return fail(res, error);
}
export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) return json(res, 405, { error: "Method not allowed." }, { Allow: "GET, POST, PATCH, DELETE" });
  if (req.method !== "GET" && !requireSameOrigin(req, res)) return;
  try {
    if (req.method === "GET") {
      const { manifest } = await readManifest();
      return json(res, 200, {
        albums: manifest.albums,
        images: manifest.images.sort((a, b) => a.displayOrder - b.displayOrder || a.createdAt.localeCompare(b.createdAt)).map(adminImage)
      });
    }
    if (req.method === "POST") {
      const action = String(req.body?.action || "");
      if (action === "create-album") {
        const input = req.body.album || {};
        const title = String(input.title || "").trim().slice(0, 100);
        const category = String(input.category || "");
        if (!title || !validCategory(category)) return json(res, 400, { error: "Add an album name and choose a category." });
        const album = await updateManifest(manifest => {
          const id = randomUUID();
          const baseSlug = slugify(input.slug || title) || `album-${id.slice(0, 8)}`;
          const slug = manifest.albums.some(item => item.slug === baseSlug) ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
          const record = { id, title, slug, description: String(input.description || "").trim().slice(0, 1000), category,
            coverImageId: "", eventDate: /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate || "") ? input.eventDate : "",
            published: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          manifest.albums.push(record);
          return record;
        });
        return json(res, 201, { album });
      }
      if (action === "bulk-publish") {
        const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids.map(String))] : [];
        const publish = Boolean(req.body.published);
        if (!ids.length || ids.length > 250) return json(res, 400, { error: "Select one or more photographs." });
        await updateManifest(manifest => {
          const records = ids.map(id => manifest.images.find(item => item.id === id));
          if (records.some(item => !item)) throw Object.assign(new Error("A selected photo no longer exists."), { statusCode: 404 });
          if (publish && records.some(item => !item.consentGranted)) throw Object.assign(new Error("Publishing requires recorded parent/guardian permission for every identifiable student."), { statusCode: 403 });
          if (publish && records.some(item => item.albumId && !manifest.albums.some(album => album.id === item.albumId && album.published))) throw Object.assign(new Error("Publish the selected photos’ albums first, or move the photos to a published album."), { statusCode: 409 });
          records.forEach(item => { item.published = publish; item.updatedAt = new Date().toISOString(); });
          return { updated: records.length };
        });
        return json(res, 200, { updated: ids.length, published: publish });
      }
      if (action === "reorder") {
        const order = Array.isArray(req.body.order) ? req.body.order.map(String) : [];
        await updateManifest(manifest => {
          if (order.length !== manifest.images.length || new Set(order).size !== order.length || order.some(id => !manifest.images.some(item => item.id === id))) throw Object.assign(new Error("Refresh the list before reordering."), { statusCode: 409 });
          const byId = new Map(manifest.images.map(item => [item.id, item]));
          order.forEach((id, displayOrder) => { const image = byId.get(id); image.displayOrder = displayOrder; image.updatedAt = new Date().toISOString(); });
          manifest.images.sort((a, b) => a.displayOrder - b.displayOrder);
          return { reordered: order.length };
        });
        return json(res, 200, { reordered: order.length });
      }
      return json(res, 400, { error: "Unknown gallery action." });
    }
    if (req.method === "PATCH") {
      const type = String(req.body?.type || "");
      if (type === "album") {
        const id = String(req.body.id || "");
        const patch = req.body.patch || {};
        const album = await updateManifest(manifest => {
          const record = manifest.albums.find(item => item.id === id);
          if (!record) throw Object.assign(new Error("Album not found."), { statusCode: 404 });
          if (patch.title !== undefined) record.title = String(patch.title).trim().slice(0, 100);
          if (patch.description !== undefined) record.description = String(patch.description).trim().slice(0, 1000);
          if (patch.category !== undefined) { if (!validCategory(patch.category)) throw Object.assign(new Error("Choose a valid category."), { statusCode: 400 }); record.category = patch.category; }
          if (patch.eventDate !== undefined) record.eventDate = /^\d{4}-\d{2}-\d{2}$/.test(patch.eventDate || "") ? patch.eventDate : "";
          if (patch.coverImageId !== undefined) {
            if (patch.coverImageId && !manifest.images.some(item => item.id === patch.coverImageId && item.albumId === id)) throw Object.assign(new Error("Choose a photo from this album for the cover."), { statusCode: 400 });
            record.coverImageId = String(patch.coverImageId || "");
          }
          if (patch.published !== undefined) record.published = Boolean(patch.published);
          record.updatedAt = new Date().toISOString();
          return record;
        });
        return json(res, 200, { album });
      }
      if (type === "image") {
        const id = String(req.body.id || "");
        const patch = req.body.patch || {};
        const image = await updateManifest(manifest => {
          const record = manifest.images.find(item => item.id === id);
          if (!record) throw Object.assign(new Error("Photo not found."), { statusCode: 404 });
          if (patch.albumId !== undefined) {
            const albumId = String(patch.albumId || "");
            if (albumId && !manifest.albums.some(album => album.id === albumId)) throw Object.assign(new Error("Choose a valid album."), { statusCode: 400 });
            record.albumId = albumId;
          }
          if (patch.title !== undefined) record.title = String(patch.title).trim().slice(0, 120);
          if (patch.caption !== undefined) record.caption = String(patch.caption).trim().slice(0, 600);
          if (patch.category !== undefined) { if (!validCategory(patch.category)) throw Object.assign(new Error("Choose a valid category."), { statusCode: 400 }); record.category = patch.category; }
          if (patch.displayOrder !== undefined) { const order = Number(patch.displayOrder); if (!Number.isInteger(order) || order < 0 || order > 10000) throw Object.assign(new Error("Enter a valid display order."), { statusCode: 400 }); record.displayOrder = order; }
          if (patch.consentGranted !== undefined) record.consentGranted = Boolean(patch.consentGranted);
          if (patch.published !== undefined) {
            const publish = Boolean(patch.published);
            if (publish && !record.consentGranted) throw Object.assign(new Error("Record parent/guardian permission before publishing identifiable student photographs."), { statusCode: 403 });
            if (publish && record.albumId && !manifest.albums.some(album => album.id === record.albumId && album.published)) throw Object.assign(new Error("Publish this photo’s album first, or move the photo to a published album."), { statusCode: 409 });
            record.published = publish;
          }
          if (!record.consentGranted) record.published = false;
          record.updatedAt = new Date().toISOString();
          return record;
        });
        return json(res, 200, { image: adminImage(image) });
      }
      return json(res, 400, { error: "Unknown gallery record type." });
    }
    if (req.method === "DELETE") {
      const type = String(req.query?.type || "");
      const id = String(req.query?.id || "");
      if (type === "album") {
        await updateManifest(manifest => {
          if (manifest.images.some(image => image.albumId === id)) throw Object.assign(new Error("Move or delete this album’s photographs before deleting the album."), { statusCode: 409 });
          const initialLength = manifest.albums.length;
          manifest.albums = manifest.albums.filter(album => album.id !== id);
          if (manifest.albums.length === initialLength) throw Object.assign(new Error("Album not found."), { statusCode: 404 });
        });
        return json(res, 200, { deleted: true });
      }
      if (type === "image") {
        let paths = [];
        await updateManifest(manifest => {
          const image = manifest.images.find(item => item.id === id);
          if (!image) throw Object.assign(new Error("Photo not found."), { statusCode: 404 });
          paths = [image.storagePath, image.thumbnailPath];
          manifest.images = manifest.images.filter(item => item.id !== id);
          manifest.albums.forEach(album => { if (album.coverImageId === id) album.coverImageId = ""; });
        });
        await del(paths, { access: "private" });
        return json(res, 200, { deleted: true });
      }
      return json(res, 400, { error: "Choose an album or photo to delete." });
    }
  } catch (error) {
    return errorResponse(res, error);
  }
}
