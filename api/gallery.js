import { Readable } from "node:stream";
import { getPrivateImage, isAdminRequest, json, readManifest } from "../lib/gallery.js";

function publicImage(image, albums) {
  const album = albums.find(item => item.id === image.albumId);
  return {
    id: image.id,
    albumId: image.albumId || "",
    albumTitle: album?.title || "",
    imageUrl: `/api/gallery?image=${encodeURIComponent(image.id)}&size=full`,
    thumbnailUrl: `/api/gallery?image=${encodeURIComponent(image.id)}&size=thumb`,
    title: image.title || "",
    caption: image.caption || "",
    category: image.category,
    displayOrder: image.displayOrder,
    eventDate: album?.eventDate || "",
    consentGranted: Boolean(image.consentGranted)
  };
}
export default async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." }, { Allow: "GET" });
  try {
    const { manifest } = await readManifest();
    if (req.query?.image) {
      const id = String(req.query.image);
      const image = manifest.images.find(item => item.id === id);
      const album = manifest.albums.find(item => item.id === image?.albumId);
      const approvedForPublic = Boolean(image?.published && image?.consentGranted && (!image.albumId || album?.published));
      if (!image || (!approvedForPublic && !isAdminRequest(req))) return json(res, 404, { error: "Photo not found." });
      const pathname = req.query?.size === "thumb" ? image.thumbnailPath : image.storagePath;
      const blob = await getPrivateImage(pathname);
      if (!blob?.stream) return json(res, 404, { error: "Photo not found." });
      res.statusCode = 200;
      res.setHeader("Content-Type", blob.blob.contentType || "image/webp");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return Readable.fromWeb(blob.stream).pipe(res);
    }
    const albums = manifest.albums.filter(album => album.published);
    const images = manifest.images
      .filter(image => image.published && image.consentGranted && (!image.albumId || albums.some(album => album.id === image.albumId)))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.createdAt.localeCompare(b.createdAt))
      .map(image => publicImage(image, albums));
    const publicAlbums = albums.map(album => ({
      id: album.id, title: album.title, slug: album.slug, description: album.description,
      category: album.category, eventDate: album.eventDate, coverImage: album.coverImageId
        ? `/api/gallery?image=${encodeURIComponent(album.coverImageId)}&size=thumb` : ""
    }));
    return json(res, 200, { albums: publicAlbums, images });
  } catch (error) {
    const { fail } = await import("../lib/gallery.js");
    return fail(res, error);
  }
}
