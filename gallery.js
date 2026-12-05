const GALLERY_CATEGORIES = {
  all: "All Moments",
  outings: "Picnics & Outings",
  classroom: "Classroom Moments",
  activities: "Student Activities",
  celebrations: "Celebrations",
  group: "Group Memories"
};
const galleryGrid = document.querySelector("#gallery-grid");
const galleryFilters = document.querySelector("#gallery-filters");
const galleryEmpty = document.querySelector("#gallery-empty");
const galleryLightbox = document.querySelector("#gallery-lightbox");
const lightboxImage = document.querySelector("#gallery-lightbox-image");
let galleryImages = [];
let visibleGalleryImages = [];
let galleryFilter = "all";
let lightboxIndex = -1;
let lightboxReturnFocus = null;
function escapeGalleryText(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]);
}
function galleryDateLabel(value) {
  if (!value) return "";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(parsed);
}
function renderGallery() {
  visibleGalleryImages = galleryImages.filter(image => galleryFilter === "all" || image.category === galleryFilter);
  galleryGrid.classList.add("is-filtering");
  window.setTimeout(() => {
    galleryGrid.innerHTML = visibleGalleryImages.map((image, index) => {
      const imageTitle = image.title || image.albumTitle || "Tutelage moment";
      const category = GALLERY_CATEGORIES[image.category] || "Tutelage moments";
      const date = galleryDateLabel(image.eventDate);
      const size = (Number(image.displayOrder) + index) % 5;
      return `<button class="gallery-item gallery-item-size-${size}" type="button" data-gallery-index="${index}" aria-label="View ${escapeGalleryText(imageTitle)} photo"><img src="${escapeGalleryText(image.thumbnailUrl || image.imageUrl)}" alt="${escapeGalleryText(imageTitle)}" loading="lazy" decoding="async"><span class="gallery-item-overlay"><span class="gallery-item-category">${escapeGalleryText(category)}</span><strong>${escapeGalleryText(imageTitle)}</strong>${date ? `<time>${escapeGalleryText(date)}</time>` : ""}</span></button>`;
    }).join("");
    galleryEmpty.hidden = galleryImages.length > 0;
    if (!galleryImages.length) {
      galleryEmpty.querySelector("h3").textContent = "New moments are on their way.";
      galleryEmpty.querySelector("p").textContent = "Check back soon for photographs from the Tutelage community.";
    } else if (!visibleGalleryImages.length) {
      galleryEmpty.hidden = false;
      galleryEmpty.querySelector("h3").textContent = "No moments in this collection yet.";
      galleryEmpty.querySelector("p").textContent = "Choose another category to explore the gallery.";
    }
    galleryGrid.classList.remove("is-filtering");
  }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 90);
}
function setGalleryFilter(category) {
  galleryFilter = category;
  galleryFilters.querySelectorAll("[data-gallery-filter]").forEach(button => {
    const active = button.dataset.galleryFilter === category;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderGallery();
}
function openGalleryImage(index, trigger) {
  if (!visibleGalleryImages.length) return;
  lightboxIndex = (index + visibleGalleryImages.length) % visibleGalleryImages.length;
  lightboxReturnFocus = trigger || lightboxReturnFocus;
  const image = visibleGalleryImages[lightboxIndex];
  lightboxImage.src = image.imageUrl;
  lightboxImage.alt = image.title || image.albumTitle || "Tutelage moment";
  document.querySelector("#gallery-lightbox-category").textContent = GALLERY_CATEGORIES[image.category] || "Tutelage moments";
  document.querySelector("#gallery-lightbox-title").textContent = image.title || image.albumTitle || "Tutelage moment";
  document.querySelector("#gallery-lightbox-caption").textContent = image.caption || "";
  const date = document.querySelector("#gallery-lightbox-date");
  date.textContent = galleryDateLabel(image.eventDate);
  date.hidden = !date.textContent;
  galleryLightbox.hidden = false;
  galleryLightbox.setAttribute("aria-hidden", "false");
  document.body.classList.add("gallery-lightbox-open");
  galleryLightbox.querySelector(".gallery-lightbox-close").focus();
}
function closeGalleryLightbox() {
  if (galleryLightbox.hidden) return;
  galleryLightbox.hidden = true;
  galleryLightbox.setAttribute("aria-hidden", "true");
  document.body.classList.remove("gallery-lightbox-open");
  lightboxImage.removeAttribute("src");
  lightboxReturnFocus?.focus();
}
function stepGalleryImage(step) {
  if (lightboxIndex < 0) return;
  openGalleryImage((lightboxIndex + step + visibleGalleryImages.length) % visibleGalleryImages.length, lightboxReturnFocus);
}
galleryFilters.addEventListener("click", event => {
  const button = event.target.closest("[data-gallery-filter]");
  if (button) setGalleryFilter(button.dataset.galleryFilter);
});
galleryGrid.addEventListener("click", event => {
  const card = event.target.closest("[data-gallery-index]");
  if (card) openGalleryImage(Number(card.dataset.galleryIndex), card);
});
galleryLightbox.addEventListener("click", event => {
  if (event.target.closest("[data-lightbox-close]")) closeGalleryLightbox();
  const step = event.target.closest("[data-lightbox-step]");
  if (step) stepGalleryImage(Number(step.dataset.lightboxStep));
});
document.addEventListener("keydown", event => {
  if (galleryLightbox.hidden) return;
  if (event.key === "Escape") closeGalleryLightbox();
  if (event.key === "ArrowLeft") stepGalleryImage(-1);
  if (event.key === "ArrowRight") stepGalleryImage(1);
});
fetch("/api/gallery", { headers: { Accept: "application/json" }, cache: "no-store", credentials: "same-origin" })
  .then(response => response.ok ? response.json() : Promise.reject(new Error("Gallery service is not available")))
  .then(data => { galleryImages = Array.isArray(data.images) ? data.images : []; renderGallery(); })
  .catch(() => {
    galleryImages = [];
    galleryEmpty.hidden = false;
    galleryEmpty.querySelector("h3").textContent = "Gallery moments will appear here.";
    galleryEmpty.querySelector("p").textContent = "The gallery is being prepared. Please check back soon.";
  });
