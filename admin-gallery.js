const ADMIN_CATEGORIES = [
  ["outings", "Picnics & Outings"], ["classroom", "Classroom Moments"], ["activities", "Student Activities"], ["celebrations", "Celebrations"], ["group", "Group Memories"]
];
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const adminLoginCard = document.querySelector("#admin-login-card");
const adminDashboard = document.querySelector("#admin-dashboard");
const setupNotice = document.querySelector("#admin-setup-notice");
const adminMessage = document.querySelector("#login-message");
const adminNotice = document.querySelector("#admin-notice");
const albumList = document.querySelector("#admin-album-list");
const photoList = document.querySelector("#admin-photo-list");
const uploadQueue = [];
let adminData = { albums: [], images: [] };
let uploadBusy = false;
let draggingPhotoId = null;
function escapeAdmin(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]);
}
function categoryOptions(selected) {
  return ADMIN_CATEGORIES.map(([value, label]) => `<option value="${value}"${value === selected ? " selected" : ""}>${label}</option>`).join("");
}
function showAdminNotice(message, kind = "info") {
  adminNotice.textContent = message;
  adminNotice.className = `admin-notice is-visible is-${kind}`;
}
async function requestJson(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options, headers: { Accept: "application/json", ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}
function showDashboard() {
  adminLoginCard.hidden = true;
  adminDashboard.hidden = false;
}
function showLogin() {
  adminDashboard.hidden = true;
  adminLoginCard.hidden = false;
}
async function checkSession() {
  try {
    const data = await requestJson("/api/admin/session");
    if (!data.configured) {
      setupNotice.hidden = false;
      setupNotice.textContent = "Gallery administration is not configured yet. Connect a private Vercel Blob store, then set BLOB_READ_WRITE_TOKEN, GALLERY_ADMIN_PASSWORD and GALLERY_SESSION_SECRET in the deployment environment.";
      document.querySelector("#admin-login-form").hidden = true;
      return;
    }
    if (data.authenticated) { showDashboard(); await loadAdminData(); }
  } catch (error) {
    setupNotice.hidden = false;
    setupNotice.textContent = "The secure gallery service is not available on this server. The admin page stays locked until the Vercel API and private storage are configured.";
    document.querySelector("#admin-login-form").hidden = true;
  }
}
async function loadAdminData() {
  const data = await requestJson("/api/admin/gallery");
  adminData = { albums: data.albums || [], images: data.images || [] };
  renderAlbumManager();
  renderPhotoManager();
  populateUploadAlbums();
}
function renderAlbumManager() {
  if (!adminData.albums.length) { albumList.innerHTML = '<div class="admin-empty">No albums yet. Create one above or upload photos without an album.</div>'; return; }
  albumList.innerHTML = adminData.albums.map(album => {
    const coverOptions = adminData.images.filter(image => image.albumId === album.id).map(image => `<option value="${escapeAdmin(image.id)}"${image.id === album.coverImageId ? " selected" : ""}>${escapeAdmin(image.title || image.originalFilename || "Untitled photo")}</option>`).join("");
    return `<article class="admin-album-card" data-album-id="${escapeAdmin(album.id)}"><form class="admin-album-form" data-album-form>
      <label>Album name<input name="title" maxlength="100" value="${escapeAdmin(album.title)}" required></label>
      <label>Category<select name="category">${categoryOptions(album.category)}</select></label>
      <label>Event date<input type="date" name="eventDate" value="${escapeAdmin(album.eventDate)}"></label>
      <label>Cover photograph<select name="coverImageId"><option value="">No cover selected</option>${coverOptions}</select></label>
      <label class="album-description-field">Description<textarea name="description" maxlength="1000" rows="2">${escapeAdmin(album.description)}</textarea></label>
      <label class="admin-checkbox"><input type="checkbox" name="published"${album.published ? " checked" : ""}> Published</label>
      <div class="admin-form-actions"><button class="admin-secondary" type="submit">Save album</button><button class="admin-secondary admin-delete" type="button" data-delete-album>Delete</button></div>
    </form></article>`;
  }).join("");
}
function renderPhotoManager() {
  document.querySelector("#bulk-count").textContent = "0 selected";
  document.querySelector("#select-all-photos").checked = false;
  document.querySelector("#bulk-publish").disabled = true;
  document.querySelector("#bulk-unpublish").disabled = true;
  if (!adminData.images.length) { photoList.innerHTML = '<div class="admin-empty">Uploaded photographs will appear here as private drafts.</div>'; return; }
  const albums = adminData.albums.map(album => `<option value="${escapeAdmin(album.id)}">${escapeAdmin(album.title)}</option>`).join("");
  photoList.innerHTML = [...adminData.images].sort((a, b) => a.displayOrder - b.displayOrder).map((image, index) => `<article class="admin-photo-card" data-photo-card="${escapeAdmin(image.id)}" draggable="true" style="order:${index}">
    <div class="admin-photo-card-top"><label class="photo-select"><input type="checkbox" data-photo-select aria-label="Select ${escapeAdmin(image.title || "photo")}"> Select</label><img src="${escapeAdmin(image.thumbnailUrl)}" alt="" loading="lazy"><strong>${escapeAdmin(image.title || image.originalFilename || "Untitled photograph")}</strong><span class="photo-status${image.published ? " is-published" : ""}">${image.published ? "Published" : "Draft"}</span><span class="photo-grip" aria-hidden="true" title="Drag to reorder">&#8942;&#8942;</span></div>
    <form class="admin-photo-form" data-photo-form>
      <label>Title<input name="title" maxlength="120" value="${escapeAdmin(image.title)}"></label>
      <label>Category<select name="category">${categoryOptions(image.category)}</select></label>
      <label class="photo-album-field">Album<select name="albumId"><option value="">No album</option>${albums}</select></label>
      <label>Display order<input name="displayOrder" type="number" min="0" max="10000" step="1" value="${Number(image.displayOrder) || 0}"></label>
      <label class="photo-caption-field">Caption<textarea name="caption" maxlength="600" rows="2">${escapeAdmin(image.caption)}</textarea></label>
      <label class="admin-checkbox"><input type="checkbox" name="consentGranted"${image.consentGranted ? " checked" : ""}> Consent confirmed</label>
      <label class="admin-checkbox"><input type="checkbox" name="published"${image.published ? " checked" : ""}> Published</label>
      <p class="photo-consent-note">Identifiable student photos require documented parent/guardian permission before publication. Unpublished photos remain private.</p>
      <div class="photo-row-actions"><button class="admin-secondary" type="submit">Save changes</button><button class="admin-secondary" type="button" data-move-photo="-1" aria-label="Move photo earlier">Move earlier</button><button class="admin-secondary" type="button" data-move-photo="1" aria-label="Move photo later">Move later</button><button class="admin-secondary admin-delete" type="button" data-delete-photo>Delete photo</button></div>
    </form></article>`).join("");
  photoList.querySelectorAll("[name=albumId]").forEach(select => {
    const card = select.closest("[data-photo-card]");
    select.value = adminData.images.find(image => image.id === card.dataset.photoCard)?.albumId || "";
  });
}
function populateUploadAlbums() {
  const select = document.querySelector("#upload-album");
  const current = select.value;
  select.innerHTML = '<option value="">No album</option>' + adminData.albums.map(album => `<option value="${escapeAdmin(album.id)}">${escapeAdmin(album.title)}</option>`).join("");
  if ([...select.options].some(option => option.value === current)) select.value = current;
}
async function saveOrder() {
  const order = [...photoList.querySelectorAll("[data-photo-card]")].map(card => card.dataset.photoCard);
  await requestJson("/api/admin/gallery", { method: "POST", body: JSON.stringify({ action: "reorder", order }) });
  adminData.images.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).forEach((image, index) => { image.displayOrder = index; });
  showAdminNotice("Photo order saved.", "success");
}
function selectedPhotoIds() {
  return [...photoList.querySelectorAll("[data-photo-select]:checked")].map(input => input.closest("[data-photo-card]").dataset.photoCard);
}
function updateBulkControls() {
  const selected = selectedPhotoIds();
  document.querySelector("#bulk-count").textContent = `${selected.length} selected`;
  document.querySelector("#bulk-publish").disabled = !selected.length;
  document.querySelector("#bulk-unpublish").disabled = !selected.length;
}
function formatFileSize(bytes) { return `${(bytes / 1024 / 1024).toFixed(2)} MB`; }
function validatePhoto(file) {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  const extensionAllowed = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!extensionAllowed || (file.type && !allowed.includes(file.type))) return "Use a JPG, PNG or WEBP image.";
  if (file.size > MAX_UPLOAD_BYTES) return "Photo is larger than 4 MB.";
  if (!file.size) return "This file is empty.";
  return "";
}
function addUploadFiles(fileList) {
  [...fileList].forEach(file => {
    if (uploadQueue.some(item => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) return;
    uploadQueue.push({ file, preview: URL.createObjectURL(file), error: validatePhoto(file), state: "queued", progress: 0 });
  });
  renderUploadQueue();
}
function renderUploadQueue() {
  const list = document.querySelector("#upload-preview-list");
  list.innerHTML = uploadQueue.map((item, index) => `<div class="upload-preview-row" data-queue-index="${index}"><img src="${item.preview}" alt=""><span class="upload-preview-copy"><strong>${escapeAdmin(item.file.name)}</strong><small>${item.error ? escapeAdmin(item.error) : item.state === "uploading" ? `Uploading ${item.progress}%` : item.state === "done" ? "Uploaded as private draft" : formatFileSize(item.file.size)}</small>${item.state === "uploading" ? `<progress max="100" value="${item.progress}"></progress>` : ""}</span><button class="upload-preview-remove" type="button" data-remove-upload="${index}" aria-label="Remove ${escapeAdmin(item.file.name)}"${uploadBusy ? " disabled" : ""}>&times;</button></div>`).join("");
  document.querySelector("#upload-submit").disabled = uploadBusy || !uploadQueue.some(item => !item.error && item.state === "queued");
  document.querySelector("#clear-upload-queue").disabled = uploadBusy || !uploadQueue.length;
}
function uploadOne(item) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("photo", item.file, item.file.name);
    form.append("albumId", document.querySelector("#upload-album").value);
    form.append("category", document.querySelector("#upload-category").value);
    form.append("title", item.file.name.replace(/\.[^.]+$/, "").slice(0, 120));
    form.append("caption", document.querySelector("#upload-caption").value);
    form.append("consentGranted", String(document.querySelector("#upload-consent").checked));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.withCredentials = true;
    xhr.upload.onprogress = event => {
      if (!event.lengthComputable) return;
      item.progress = Math.round(event.loaded / event.total * 100);
      renderUploadQueue();
    };
    xhr.onload = () => {
      let result = {};
      try { result = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(result);
      else reject(new Error(result.error || `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Network error while uploading. Check your connection and try again."));
    xhr.send(form);
  });
}
async function uploadQueuedPhotos() {
  uploadBusy = true;
  renderUploadQueue();
  const queued = uploadQueue.filter(item => !item.error && item.state === "queued");
  let completed = 0;
  const failures = [];
  for (const item of queued) {
    item.state = "uploading"; item.progress = 0; renderUploadQueue();
    try { await uploadOne(item); item.state = "done"; completed += 1; }
    catch (error) { item.state = "queued"; item.error = error.message; failures.push(`${item.file.name}: ${error.message}`); }
    renderUploadQueue();
  }
  uploadBusy = false;
  const successful = uploadQueue.filter(item => item.state === "done");
  successful.forEach(item => URL.revokeObjectURL(item.preview));
  for (let index = uploadQueue.length - 1; index >= 0; index -= 1) if (uploadQueue[index].state === "done") uploadQueue.splice(index, 1);
  renderUploadQueue();
  if (completed) await loadAdminData();
  document.querySelector("#upload-progress-text").textContent = failures.length ? failures.join(" ") : completed ? `${completed} photo${completed === 1 ? "" : "s"} uploaded as private drafts.` : "";
  if (completed && !failures.length) showAdminNotice(`${completed} photograph${completed === 1 ? "" : "s"} uploaded. Publish them individually after reviewing their details and permission status.`, "success");
  else if (failures.length) showAdminNotice(`${completed} uploaded; ${failures.length} failed. Fix the listed file or connection issue and retry.`, "error");
}
function removeQueueItem(index) {
  if (uploadBusy || !uploadQueue[index]) return;
  URL.revokeObjectURL(uploadQueue[index].preview);
  uploadQueue.splice(index, 1);
  renderUploadQueue();
}
function movePhoto(id, delta) {
  const cards = [...photoList.querySelectorAll("[data-photo-card]")];
  const from = cards.findIndex(card => card.dataset.photoCard === id);
  const to = Math.max(0, Math.min(cards.length - 1, from + delta));
  if (from < 0 || from === to) return;
  const order = cards.map(card => card.dataset.photoCard);
  [order[from], order[to]] = [order[to], order[from]];
  const reordered = order.map(key => cards.find(card => card.dataset.photoCard === key));
  reordered.forEach((card, index) => { card.style.order = String(index); photoList.append(card); });
  saveOrder().catch(error => showAdminNotice(error.message, "error"));
}

document.querySelector("#admin-login-form").addEventListener("submit", async event => {
  event.preventDefault();
  adminMessage.textContent = "Signing in...";
  const password = new FormData(event.currentTarget).get("password");
  try {
    await requestJson("/api/admin/session", { method: "POST", body: JSON.stringify({ password }) });
    event.currentTarget.reset(); adminMessage.textContent = ""; showDashboard(); await loadAdminData();
  } catch (error) { adminMessage.textContent = error.message; }
});
document.querySelector("#admin-logout").addEventListener("click", async () => {
  try { await requestJson("/api/admin/session", { method: "DELETE" }); } catch {}
  showLogin();
});
document.querySelector("#album-create-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    await requestJson("/api/admin/gallery", { method: "POST", body: JSON.stringify({ action: "create-album", album: Object.fromEntries(form.entries()) }) });
    event.currentTarget.reset(); await loadAdminData(); showAdminNotice("Album created as an unpublished draft.", "success");
  } catch (error) { showAdminNotice(error.message, "error"); }
});
albumList.addEventListener("submit", async event => {
  if (!event.target.matches("[data-album-form]")) return;
  event.preventDefault();
  const card = event.target.closest("[data-album-id]"), values = new FormData(event.target);
  const patch = Object.fromEntries(values.entries()); patch.published = values.has("published");
  try { await requestJson("/api/admin/gallery", { method: "PATCH", body: JSON.stringify({ type: "album", id: card.dataset.albumId, patch }) }); await loadAdminData(); showAdminNotice("Album updated.", "success"); }
  catch (error) { showAdminNotice(error.message, "error"); }
});
albumList.addEventListener("click", async event => {
  const button = event.target.closest("[data-delete-album]"); if (!button) return;
  const card = button.closest("[data-album-id]");
  if (!window.confirm("Delete this album? Albums with photos must be emptied first.")) return;
  try { await requestJson(`/api/admin/gallery?type=album&id=${encodeURIComponent(card.dataset.albumId)}`, { method: "DELETE" }); await loadAdminData(); showAdminNotice("Album deleted.", "success"); }
  catch (error) { showAdminNotice(error.message, "error"); }
});
photoList.addEventListener("submit", async event => {
  if (!event.target.matches("[data-photo-form]")) return;
  event.preventDefault();
  const card = event.target.closest("[data-photo-card]"), values = new FormData(event.target), patch = Object.fromEntries(values.entries());
  patch.consentGranted = values.has("consentGranted"); patch.published = values.has("published"); patch.displayOrder = Number(patch.displayOrder);
  try { await requestJson("/api/admin/gallery", { method: "PATCH", body: JSON.stringify({ type: "image", id: card.dataset.photoCard, patch }) }); await loadAdminData(); showAdminNotice("Photograph details saved.", "success"); }
  catch (error) { showAdminNotice(error.message, "error"); await loadAdminData().catch(() => {}); }
});
photoList.addEventListener("change", event => { if (event.target.matches("[data-photo-select]")) updateBulkControls(); });
photoList.addEventListener("click", async event => {
  const move = event.target.closest("[data-move-photo]");
  if (move) { movePhoto(move.closest("[data-photo-card]").dataset.photoCard, Number(move.dataset.movePhoto)); return; }
  const remove = event.target.closest("[data-delete-photo]"); if (!remove) return;
  const card = remove.closest("[data-photo-card]");
  if (!window.confirm("Permanently delete this photograph and its stored image files?")) return;
  try { await requestJson(`/api/admin/gallery?type=image&id=${encodeURIComponent(card.dataset.photoCard)}`, { method: "DELETE" }); await loadAdminData(); showAdminNotice("Photograph deleted.", "success"); }
  catch (error) { showAdminNotice(error.message, "error"); }
});
photoList.addEventListener("dragstart", event => {
  const card = event.target.closest("[data-photo-card]"); if (!card) return;
  draggingPhotoId = card.dataset.photoCard; card.classList.add("is-dragging"); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", draggingPhotoId);
});
photoList.addEventListener("dragend", event => { event.target.closest("[data-photo-card]")?.classList.remove("is-dragging"); photoList.querySelectorAll(".is-drop-target").forEach(card => card.classList.remove("is-drop-target")); draggingPhotoId = null; });
photoList.addEventListener("dragover", event => { const card = event.target.closest("[data-photo-card]"); if (!card || !draggingPhotoId || card.dataset.photoCard === draggingPhotoId) return; event.preventDefault(); photoList.querySelectorAll(".is-drop-target").forEach(item => item.classList.remove("is-drop-target")); card.classList.add("is-drop-target"); });
photoList.addEventListener("drop", event => {
  const target = event.target.closest("[data-photo-card]"); if (!target || !draggingPhotoId) return;
  event.preventDefault(); const source = photoList.querySelector(`[data-photo-card="${CSS.escape(draggingPhotoId)}"]`); if (!source || source === target) return;
  const bounds = target.getBoundingClientRect(); photoList.insertBefore(source, event.clientY < bounds.top + bounds.height / 2 ? target : target.nextSibling);
  [...photoList.children].forEach((card, index) => { card.style.order = String(index); });
  saveOrder().catch(error => showAdminNotice(error.message, "error"));
});
document.querySelector("#select-all-photos").addEventListener("change", event => { photoList.querySelectorAll("[data-photo-select]").forEach(input => { input.checked = event.target.checked; }); updateBulkControls(); });
async function bulkPublish(published) {
  const ids = selectedPhotoIds(); if (!ids.length) return;
  try { await requestJson("/api/admin/gallery", { method: "POST", body: JSON.stringify({ action: "bulk-publish", ids, published }) }); await loadAdminData(); showAdminNotice(published ? "Selected photographs published." : "Selected photographs unpublished.", "success"); }
  catch (error) { showAdminNotice(error.message, "error"); }
}
document.querySelector("#bulk-publish").addEventListener("click", () => bulkPublish(true));
document.querySelector("#bulk-unpublish").addEventListener("click", () => bulkPublish(false));
document.querySelector("#refresh-photos").addEventListener("click", () => loadAdminData().then(() => showAdminNotice("Gallery data refreshed.", "success")).catch(error => showAdminNotice(error.message, "error")));
const filePicker = document.querySelector("#gallery-file-picker"), dropzone = document.querySelector("#gallery-dropzone");
document.querySelector("#open-file-picker").addEventListener("click", () => filePicker.click());
dropzone.addEventListener("click", event => { if (event.target.closest("button")) return; filePicker.click(); });
dropzone.addEventListener("keydown", event => { if (["Enter", " "].includes(event.key)) { event.preventDefault(); filePicker.click(); } });
filePicker.addEventListener("change", () => { addUploadFiles(filePicker.files); filePicker.value = ""; });
["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, event => { event.preventDefault(); dropzone.classList.add("is-dragging"); }));
["dragleave", "drop"].forEach(name => dropzone.addEventListener(name, event => { event.preventDefault(); dropzone.classList.remove("is-dragging"); }));
dropzone.addEventListener("drop", event => addUploadFiles(event.dataTransfer.files));
document.querySelector("#upload-preview-list").addEventListener("click", event => { const button = event.target.closest("[data-remove-upload]"); if (button) removeQueueItem(Number(button.dataset.removeUpload)); });
document.querySelector("#clear-upload-queue").addEventListener("click", () => { if (uploadBusy) return; uploadQueue.forEach(item => URL.revokeObjectURL(item.preview)); uploadQueue.length = 0; renderUploadQueue(); });
document.querySelector("#upload-submit").addEventListener("click", uploadQueuedPhotos);
checkSession();
