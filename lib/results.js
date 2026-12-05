import { get, put } from "@vercel/blob";

export const RESULTS_MANIFEST_PATH = "tutelage-results/manifest.json";
const BASE_MANIFEST = () => ({ version: 1, importedAt: null, records: [], report: null });

export async function readResultsManifest() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw Object.assign(new Error("Private results storage is not configured."), { status: 503 });
  const stored = await get(RESULTS_MANIFEST_PATH, { access: "private" });
  if (!stored) return { manifest: BASE_MANIFEST(), etag: null };
  const manifest = await new Response(stored.stream).json();
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.records)) throw new Error("Stored results manifest is invalid.");
  return { manifest, etag: stored.blob.etag };
}

export async function updateResultsManifest(update) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { manifest, etag } = await readResultsManifest();
    const result = await update(manifest);
    try {
      await put(RESULTS_MANIFEST_PATH, JSON.stringify(manifest), {
        access: "private", addRandomSuffix: false, allowOverwrite: Boolean(etag),
        ...(etag ? { ifMatch: etag } : {}), contentType: "application/json; charset=utf-8", cacheControlMaxAge: 0
      });
      return result;
    } catch (error) {
      if (error?.status !== 412 && !/precondition|already exists/i.test(`${error?.name || ""} ${error?.message || ""}`)) throw error;
      if (attempt === 2) throw Object.assign(new Error("Results were changed in another request. Reload and try again."), { status: 409 });
    }
  }
}
