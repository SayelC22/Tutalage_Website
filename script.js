// Replace this single value with the teacher's international phone number (digits only).
const WHATSAPP_NUMBER = "9830288143";
const WHATSAPP_MESSAGE = `Hello Angshuman Guha Sir, I am interested in knowing more about Tutelage tuition classes.\n\nStudent Name:\nClass:\nBoard (CBSE/ICSE):\nSubjects:\nParent/Guardian Name:\n\nPlease share the relevant details.`;

const COURSES = {
  CBSE: [
    { className: "08", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1 hour / class" },
    { className: "09", subjects: ["Physics", "Chemistry", "Mathematics"], frequency: "3 classes / week", duration: "1.5 hours / class" },
    { className: "10", subjects: ["Physics", "Chemistry", "Mathematics"], frequency: "3 classes / week", duration: "1.5 hours / class" },
    { className: "11", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class", jee: true },
    { className: "12", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class", jee: true }
  ],
  ICSE: [
    { className: "09", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class" },
    { className: "10", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class" },
    { className: "11", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class", jee: true },
    { className: "12", subjects: ["Mathematics"], frequency: "2 classes / week", duration: "1.5 hours / class", jee: true }
  ]
};

const FAQS = [
  ["Which educational boards are covered?", "Classes are available for CBSE and ICSE students. Each board is taught in a separate batch."],
  ["Which classes are available?", "CBSE classes are available for Classes 8 to 12. ICSE classes are available for Classes 9 to 12."],
  ["Are CBSE and ICSE students taught together?", "No. CBSE and ICSE students are taught in separate batches."],
  ["Are different classes combined in one batch?", "No. Students from different class levels are not mixed; each class has its own batch."],
  ["How many classes are conducted per week?", "It depends on the board and class. Please see the course cards above for the weekly frequency."],
  ["Are regular tests conducted?", "Yes. Regular tests are conducted to monitor understanding and academic progress."],
  ["Are mock tests available for Class 10?", "Yes. Mathematics and Science mock tests are available for Class 10 CBSE and ICSE."],
  ["Is there JEE Main-focused Mathematics preparation?", "Yes. Mathematics for Classes 11 and 12 includes a special focus on JEE Main preparation."],
  ["How can parents enquire about admission?", "Use any Enquire on WhatsApp button to contact Angshuman Guha Sir. Batch availability and details can be discussed directly."]
];

// Add only alumni stories with approved names, details, thumbnails and video URLs.
// Supported videoUrl values: YouTube URL, Vimeo URL, or a self-hosted .mp4 URL.
const ALUMNI_STORIES = [
  { name: "Alumni video 01", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 02", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 03", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 04", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 05", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 06", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 07", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 08", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 09", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" },
  { name: "Alumni video 10", year: "", description: "Student experience video", thumbnail: "", videoUrl: "" }
];

const STUDENT_ACHIEVEMENTS = Array.from({ length: 10 }, (_, index) => ({
  id: `student-profile-${index + 1}`,
  name: "",
  photoUrl: "",
  board: "",
  className: "",
  examinationYear: "",
  achievementScore: "",
  scoreType: "marks",
  subject: "",
  description: "",
  testimonial: "",
  featured: false,
  consentToPublish: false
}));
const WHATSAPP_CONFIGURED = /^\d+$/.test(WHATSAPP_NUMBER);
const WHATSAPP_URL = WHATSAPP_CONFIGURED ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}` : null;
const whatsappFallback = document.querySelector("#whatsapp-fallback");
let revealObserver;
document.querySelector(".development-note")?.remove();

function attachWhatsAppLinks(root = document) {
  root.querySelectorAll("[data-whatsapp]").forEach(link => {
    if (link.dataset.whatsappReady) return;
    link.dataset.whatsappReady = "true";
    if (WHATSAPP_URL) {
      link.href = WHATSAPP_URL;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    } else {
      link.href = "#whatsapp-fallback";
      link.setAttribute("aria-describedby", "whatsapp-fallback");
      link.addEventListener("click", event => {
        event.preventDefault();
        if (whatsappFallback) {
          whatsappFallback.hidden = false;
          whatsappFallback.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }
  });
}
attachWhatsAppLinks();

const grid = document.querySelector("#course-grid");
function renderCourses(board) {
  grid.innerHTML = COURSES[board].map((course, index) => {
    const subjectMarkup = course.subjects.map(subject => {
      const icon = subject === "Mathematics" ? "∑" : subject === "Physics" ? "↗" : "⚗";
      return `<span class="subject-chip subject-${subject.toLowerCase()}"><i aria-hidden="true">${icon}</i>${subject}</span>`;
    }).join("");
    return `<article class="course-card" style="--card-delay:${index * 60}ms"><div class="course-card-top"><span class="course-board">${board}</span><span class="course-class">${course.className}<small>CLASS</small></span></div><h3>Class ${Number(course.className)} <span>Programme</span></h3><div class="subject-list">${subjectMarkup}</div>${course.jee ? '<div class="jee-label">✳ &nbsp;JEE MAIN FOCUSED MATHEMATICS</div>' : '<div class="course-spacer"></div>'}<div class="course-meta"><div><span>FREQUENCY</span><strong>${course.frequency}</strong></div><div><span>DURATION</span><strong>${course.duration}</strong></div></div><a class="course-enquire" data-whatsapp href="#contact">Enquire about Class ${Number(course.className)} <span>↗</span></a></article>`;
  }).join("");
  grid.setAttribute("aria-labelledby", `tab-${board.toLowerCase()}`);
  attachWhatsAppLinks(grid);
  requestReveal(grid);
}

document.querySelectorAll(".board-tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".board-tab").forEach(button => {
    const selected = button === tab;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
  });
  grid.classList.add("switching");
  window.setTimeout(() => { renderCourses(tab.dataset.board); grid.classList.remove("switching"); }, 150);
}));
document.querySelectorAll("[data-select-board]").forEach(link => link.addEventListener("click", () => {
  const tab = document.querySelector(`[data-board="${link.dataset.selectBoard}"]`);
  if (tab && !tab.classList.contains("active")) tab.click();
}));
renderCourses("CBSE");

const SHOWCASES = [
  {
    eyebrow: "01 / UNDERSTAND", title: "Strong foundations begin<br><span>with understanding.</span>",
    description: "Build conceptual clarity in Mathematics, Physics and Chemistry. Learn the ideas behind each formula and grow confidence in applying them.",
    points: ["Build strong fundamentals", "Learn concepts, not just formulas", "Mathematics, Physics & Chemistry"],
    art: '<div class="showcase-art-bg"></div><div class="concept-sheet"><div class="sheet-label">A CONCEPT, MADE CLEAR</div><div class="sheet-equation">a² + b² <span>=</span> c²</div><div class="triangle-figure"><svg viewBox="0 0 230 180" aria-hidden="true"><path d="M26 145 197 145 113 24z" fill="#e5f1ff" stroke="#2774bd" stroke-width="3"/><path d="M173 145v-20h20" fill="none" stroke="#ff9d72" stroke-width="3"/><text x="98" y="82" fill="#1d4168" font-size="15">c</text><text x="63" y="148" fill="#1d4168" font-size="15">a</text><text x="155" y="148" fill="#1d4168" font-size="15">b</text><circle cx="113" cy="24" r="6" fill="#ffb957"/></svg></div><div class="sheet-bottom"><span>UNDERSTAND</span><span>↗</span><span>CONNECT</span></div></div><span class="art-bubble bubble-question">Why?</span><span class="art-bubble bubble-check">✓</span><span class="art-spark spark-one">✳</span><span class="art-spark spark-two">✦</span>',
    artClass: "concept-art", artLabel: "A geometry illustration showing a right triangle and its formula"
  },
  {
    eyebrow: "02 / PRACTICE", title: "Learning through consistency<br><span>and attention.</span>",
    description: "Regular classes, individual doubt resolution and separate learning batches help students strengthen their understanding at a steady pace.",
    points: ["Consistent class routines", "Dedicated doubt clarification", "Separate batches by class and board"],
    art: '<div class="showcase-art-bg attention-bg"></div><div class="attention-orbit"></div><div class="attention-card"><span class="attention-label">A QUESTION IS A GOOD START</span><div class="attention-quote">“Could you<br>explain that<br><em>one more time?</em>”</div><div class="attention-answer"><span>✓</span><b>Let’s work it through.</b></div></div><span class="art-bubble bubble-question">Ask!</span><span class="art-bubble bubble-check">✓</span><span class="art-spark spark-one">✳</span><span class="art-spark spark-two">✦</span>',
    artClass: "attention-art", artLabel: "An illustrated question and answer card representing personal attention"
  },
  {
    eyebrow: "03 / ASSESS", title: "Preparation that builds<br><span>confidence.</span>",
    description: "Regular tests and examination-focused mock assessments help students review concepts and understand their academic progress.",
    points: ["Regular tests to monitor progress", "Class 10 Mathematics & Science mock tests", "Class 12 Mathematics mock tests"],
    art: '<div class="showcase-art-bg measure-bg"></div><div class="measure-card"><div class="measure-header"><span>LEARNING CHECK-IN</span><span>✳</span></div><h4>One step<br><em>at a time.</em></h4><div class="measure-row"><span>Concepts</span><i><b style="--progress:84%"></b></i><span>✓</span></div><div class="measure-row"><span>Practice</span><i><b style="--progress:66%"></b></i><span>✓</span></div><div class="measure-row"><span>Questions</span><i><b style="--progress:95%"></b></i><span>✓</span></div><div class="measure-foot">CONSISTENCY COUNTS</div></div><span class="art-bubble bubble-question">Review</span><span class="art-bubble bubble-check">✓</span><span class="art-spark spark-one">✳</span><span class="art-spark spark-two">✦</span>',
    artClass: "measure-art", artLabel: "An illustrative learning check-in card with progress bars"
  }
];

const showcasePanel = document.querySelector("#showcase-panel");
const showcaseTabs = [...document.querySelectorAll(".showcase-tab")];
function showShowcase(index, focus = false) {
  const item = SHOWCASES[index];
  showcaseTabs.forEach((tab, i) => {
    tab.classList.toggle("is-active", i === index);
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  showcasePanel.setAttribute("aria-labelledby", `showcase-tab-${index}`);
  showcasePanel.classList.add("is-changing");
  window.setTimeout(() => {
    showcasePanel.innerHTML = `<div class="showcase-copy"><p class="showcase-eyebrow">${item.eyebrow}</p><h3>${item.title}</h3><p class="showcase-description">${item.description}</p><ul class="showcase-points">${item.points.map(point => `<li><span>✓</span>${point}</li>`).join("")}</ul><a class="text-link" href="#courses">Explore class programmes <span>↗</span></a></div><div class="showcase-art ${item.artClass}" role="img" aria-label="${item.artLabel}">${item.art}</div>`;
    showcasePanel.classList.remove("is-changing");
  }, 160);
  if (focus) showcaseTabs[index].focus();
}
showcaseTabs.forEach((tab, index) => {
  tab.tabIndex = index === 0 ? 0 : -1;
  tab.addEventListener("click", () => showShowcase(index));
  tab.addEventListener("keydown", event => {
    const directions = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(event.key in directions)) return;
    event.preventDefault();
    showShowcase((index + directions[event.key] + SHOWCASES.length) % SHOWCASES.length, true);
  });
});

const alumniCarousel = document.querySelector("#alumni-carousel");
const alumniTrack = document.querySelector("#alumni-track");
let expandedStoryIndex = null;
function videoMarkup(url, name) {
  const safeTitle = name.replace(/[<>"']/g, "");
  const youtube = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (/\.mp4(?:$|[?#])/i.test(url)) return `<video controls autoplay playsinline src="${url}" aria-label="${safeTitle}"></video>`;
  if (youtube) return `<iframe src="https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1" title="${safeTitle}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>`;
  if (vimeo) return `<iframe src="https://player.vimeo.com/video/${vimeo[1]}?autoplay=1" title="${safeTitle}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  return `<div class="video-placeholder"><span aria-hidden="true">&#9658;</span><b>This story is coming soon</b><small>Please check back soon.</small></div>`;
}
function renderAlumniStories() {
  alumniTrack.innerHTML = ALUMNI_STORIES.map((story, index) => {
    const title = story.name || "Alumni story";
    const description = story.description || "A former student story";
    const thumb = story.thumbnail
      ? `<img class="story-thumbnail-image" src="${story.thumbnail}" alt="" loading="lazy" decoding="async">`
      : `<span class="thumbnail-art" aria-hidden="true"><i class="thumbnail-sun"></i><b>t.</b><span class="thumbnail-lines"></span><i class="thumbnail-leaf"></i></span>`;
    return `<article class="alumni-card" data-story-card="${index}">
      <button class="alumni-open" type="button" data-open-story="${index}" aria-expanded="false" aria-label="Expand ${title}">
        <span class="alumni-thumbnail ${story.thumbnail ? "has-thumbnail" : ""}">${thumb}<span class="play-button" aria-hidden="true">&#9654;</span>${story.thumbnail ? "" : '<span class="placeholder-label">VIDEO STORY</span>'}</span>
        <span class="alumni-card-copy"><span class="alumni-card-name">${title}</span><span class="alumni-card-description">${description}</span>${story.year ? `<span class="alumni-card-year">${story.year}</span>` : ""}</span>
      </button>
      <div class="alumni-expanded" hidden><div class="alumni-expanded-head"><h3>${title}</h3><button class="alumni-close" type="button" data-close-story aria-label="Collapse video">&times;</button></div><div class="alumni-video-player" data-story-player>${videoMarkup(story.videoUrl || "", title)}</div></div>
    </article>`;
  }).join("");
}
function collapseStory(card, restoreFocus = true) {
  if (!card) return;
  card.classList.remove("is-expanded");
  card.querySelector("[data-open-story]").setAttribute("aria-expanded", "false");
  card.querySelector(".alumni-expanded").hidden = true;
  card.querySelector("[data-story-player]").replaceChildren();
  expandedStoryIndex = null;
  alumniCarousel.classList.remove("is-expanded");
  if (restoreFocus) card.querySelector("[data-open-story]").focus();
}
function expandStory(index) {
  const card = alumniTrack.querySelector(`[data-story-card="${index}"]`);
  if (!card) return;
  const current = alumniTrack.querySelector(".alumni-card.is-expanded");
  if (current && current !== card) collapseStory(current, false);
  expandedStoryIndex = index;
  card.classList.add("is-expanded");
  card.querySelector("[data-open-story]").setAttribute("aria-expanded", "true");
  card.querySelector(".alumni-expanded").hidden = false;
  alumniCarousel.classList.add("is-expanded");
  card.querySelector("[data-story-player]").innerHTML = videoMarkup(ALUMNI_STORIES[index].videoUrl || "", ALUMNI_STORIES[index].name || "Alumni story");
  const trackBox = alumniTrack.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  const nextLeft = alumniTrack.scrollLeft + cardBox.left - trackBox.left - (alumniTrack.clientWidth - cardBox.width) / 2;
  alumniTrack.scrollTo({ left: nextLeft, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
renderAlumniStories();
let alumniSwipeStart = null;
alumniTrack.addEventListener("touchstart", event => {
  if (expandedStoryIndex === null || !event.touches.length) return;
  alumniSwipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
alumniTrack.addEventListener("touchend", event => {
  if (expandedStoryIndex === null || !alumniSwipeStart || !event.changedTouches.length) { alumniSwipeStart = null; return; }
  const dx = event.changedTouches[0].clientX - alumniSwipeStart.x;
  const dy = event.changedTouches[0].clientY - alumniSwipeStart.y;
  alumniSwipeStart = null;
  if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  const step = dx < 0 ? 1 : -1;
  expandStory((expandedStoryIndex + step + ALUMNI_STORIES.length) % ALUMNI_STORIES.length);
}, { passive: true });alumniCarousel.addEventListener("click", event => {
  const stepButton = event.target.closest("[data-alumni-step]");
  if (stepButton) {
    const step = Number(stepButton.dataset.alumniStep);
    if (expandedStoryIndex !== null) expandStory((expandedStoryIndex + step + ALUMNI_STORIES.length) % ALUMNI_STORIES.length);
    else alumniTrack.scrollBy({ left: step * Math.max(220, alumniTrack.clientWidth * .72), behavior: "smooth" });
    return;
  }
  const close = event.target.closest("[data-close-story]");
  if (close) { collapseStory(close.closest(".alumni-card")); return; }
  const open = event.target.closest("[data-open-story]");
  if (open) expandStory(Number(open.dataset.openStory));
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && expandedStoryIndex !== null) collapseStory(alumniTrack.querySelector(".alumni-card.is-expanded"));
  if (expandedStoryIndex !== null && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
    event.preventDefault();
    expandStory((expandedStoryIndex + (event.key === "ArrowRight" ? 1 : -1) + ALUMNI_STORIES.length) % ALUMNI_STORIES.length);
  }
});
function escapeAchievementText(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]);
}
function achievementPhotoPlaceholder() {
  return `<div class="achievement-photo-placeholder" aria-hidden="true"><svg viewBox="0 0 160 190" focusable="false"><circle cx="80" cy="61" r="31" fill="currentColor" opacity=".58"/><path d="M25 174c3-40 25-63 55-63s52 23 55 63" fill="currentColor" opacity=".4"/><path d="M14 180h132" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".24"/></svg></div>`;
}
function achievementPhoto(student, variant) {
  if (student.consentToPublish && student.photoUrl) return `<div class="achievement-photo-frame ${variant}"><img data-achievement-image src="${escapeAchievementText(student.photoUrl)}" alt="Portrait of ${escapeAchievementText(student.name || "student")}" loading="lazy" decoding="async"></div>`;
  return `<div class="achievement-photo-frame ${variant}">${achievementPhotoPlaceholder()}</div>`;
}
const achievementCards = document.querySelector("#achievement-cards");
let selectedAchievementId = null;
function achievementDisplayName(student, index = STUDENT_ACHIEVEMENTS.indexOf(student)) {
  return student.consentToPublish && student.name ? student.name : `Student profile ${String(index + 1).padStart(2, "0")}`;
}
function achievementProfileDetails(student, index) {
  const name = achievementDisplayName(student, index);
  const board = student.consentToPublish && student.board ? student.board : "Board details pending";
  const className = student.consentToPublish && student.className ? `Class ${student.className}` : "Class details pending";
  const year = student.consentToPublish && student.examinationYear ? student.examinationYear : "Examination year pending";
  const score = student.consentToPublish && student.achievementScore ? student.achievementScore : "Details pending";
  const scoreSuffix = student.consentToPublish && student.achievementScore ? (student.scoreType === "percentage" ? "%" : student.scoreType === "percentile" ? " percentile" : "") : "";
  const subject = student.consentToPublish && student.subject ? student.subject : "Achievement category pending";
  const description = student.consentToPublish && student.description ? student.description : "Approved achievement information will appear here after the student's details, portrait and publication consent are provided.";
  const testimonial = student.consentToPublish && student.testimonial ? `<blockquote class="achievement-testimonial">&ldquo;${escapeAchievementText(student.testimonial)}&rdquo;</blockquote>` : "";
  const boardBadge = student.consentToPublish && student.board ? student.board : "BOARD";
  const classShort = student.consentToPublish && student.className ? `Class ${student.className}` : "Class pending";
  const yearShort = student.consentToPublish && student.examinationYear ? student.examinationYear : "Year pending";
  const highlight = student.consentToPublish && student.achievementScore ? `${student.achievementScore}${scoreSuffix}` : "Achievement pending";
  const cardSubject = student.consentToPublish && student.subject ? student.subject : "Approved details to come";
  return `<button class="achievement-card-button" type="button" data-achievement-id="${escapeAchievementText(student.id)}" aria-pressed="false" aria-expanded="false" aria-controls="achievement-detail-${index}"><span class="achievement-card-top"><span class="achievement-board">${escapeAchievementText(boardBadge)}</span><span class="achievement-select-mark" aria-hidden="true"><span></span></span></span>${achievementPhoto(student, "achievement-card-photo")}<span class="achievement-card-content"><span class="achievement-name">${escapeAchievementText(name)}</span><span class="achievement-meta">${escapeAchievementText(classShort)} <i aria-hidden="true">&middot;</i> ${escapeAchievementText(yearShort)}</span><span class="achievement-highlight">${escapeAchievementText(highlight)}</span><span class="achievement-subject">${escapeAchievementText(cardSubject)}</span></span></button><div class="achievement-inline-detail" id="achievement-detail-${index}" hidden><div class="achievement-detail-top"><div><span class="featured-achievement-badge"><i aria-hidden="true"></i>${student.consentToPublish && student.featured ? "Featured achievement" : "Student achievement"}</span><h3>${escapeAchievementText(name)}</h3><p class="achievement-detail-meta">${escapeAchievementText(board)} <i aria-hidden="true">&middot;</i> ${escapeAchievementText(className)} <i aria-hidden="true">&middot;</i> ${escapeAchievementText(year)}</p></div><button class="achievement-close" type="button" data-close-achievement aria-label="Collapse ${escapeAchievementText(name)} details">&times;</button></div><div class="achievement-detail-grid"><div class="achievement-detail-image">${achievementPhoto(student, "achievement-large-photo")}</div><div class="achievement-detail-copy"><p class="achievement-detail-label">ACHIEVEMENT</p><p class="achievement-score">${escapeAchievementText(score)}<small>${escapeAchievementText(scoreSuffix)}</small></p><h4>${escapeAchievementText(subject)}</h4><p class="achievement-description">${escapeAchievementText(description)}</p>${testimonial}</div></div></div>`;
}
function renderAchievementCards() {
  achievementCards.innerHTML = STUDENT_ACHIEVEMENTS.map((student, index) => `<article class="achievement-card" role="listitem" style="--achievement-order:${index}">${achievementProfileDetails(student, index)}</article>`).join("");
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-visible");
    observer.unobserve(entry.target);
  }), { threshold: 0.1 });
  achievementCards.querySelectorAll(".achievement-card").forEach(card => observer.observe(card));
  achievementCards.querySelectorAll("[data-achievement-image]").forEach(image => image.addEventListener("error", () => {
    image.closest(".achievement-photo-frame").innerHTML = achievementPhotoPlaceholder();
  }, { once: true }));
}
let achievementAlignTimer = null;
function scrollAchievementCardIntoView(card) {
  const trackBox = achievementCards.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  const trackPadding = parseFloat(getComputedStyle(achievementCards).paddingLeft) || 0;
  const left = achievementCards.scrollLeft + cardBox.left - trackBox.left - trackPadding;
  achievementCards.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function selectAchievement(id, { focus = false, scroll = true } = {}) {
  const student = STUDENT_ACHIEVEMENTS.find(item => item.id === id);
  const card = [...achievementCards.querySelectorAll(".achievement-card")].find(item => item.querySelector("[data-achievement-id]")?.dataset.achievementId === id);
  if (!student || !card) return;
  selectedAchievementId = id;
  achievementCards.classList.add("has-expanded");
  achievementCards.querySelectorAll(".achievement-card").forEach(item => {
    const selected = item === card;
    const button = item.querySelector("[data-achievement-id]");
    item.classList.toggle("is-selected", selected);
    item.classList.toggle("is-expanded", selected);
    item.classList.toggle("is-collapsed", !selected);
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-expanded", String(selected));
    item.querySelector(".achievement-inline-detail").hidden = !selected;
  });
  card.classList.remove("is-detail-entering");
  void card.offsetWidth;
  card.classList.add("is-detail-entering");
  if (focus) card.querySelector("[data-achievement-id]").focus();
  if (scroll) {
    clearTimeout(achievementAlignTimer);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) scrollAchievementCardIntoView(card);
    else achievementAlignTimer = setTimeout(() => {
      if (selectedAchievementId === id) scrollAchievementCardIntoView(card);
    }, 520);
  }
}
function collapseAchievementDetails() {
  const previousId = selectedAchievementId;
  clearTimeout(achievementAlignTimer);
  selectedAchievementId = null;
  achievementCards.classList.remove("has-expanded");
  achievementCards.querySelectorAll(".achievement-card").forEach(card => {
    card.classList.remove("is-selected", "is-expanded", "is-collapsed", "is-detail-entering");
    const button = card.querySelector("[data-achievement-id]");
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-expanded", "false");
    card.querySelector(".achievement-inline-detail").hidden = true;
  });
  achievementCards.scrollTo({ left: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  achievementCards.querySelector(`[data-achievement-id="${CSS.escape(previousId || "")}"]`)?.focus({ preventScroll: true });
}
renderAchievementCards();
achievementCards.addEventListener("click", event => {
  const close = event.target.closest("[data-close-achievement]");
  if (close) { collapseAchievementDetails(); return; }
  const cardButton = event.target.closest("[data-achievement-id]");
  if (cardButton) selectAchievement(cardButton.dataset.achievementId);
});
achievementCards.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const current = STUDENT_ACHIEVEMENTS.findIndex(item => item.id === selectedAchievementId);
  let next = current;
  if (event.key === "ArrowLeft") next = (current - 1 + STUDENT_ACHIEVEMENTS.length) % STUDENT_ACHIEVEMENTS.length;
  if (event.key === "ArrowRight") next = (current + 1) % STUDENT_ACHIEVEMENTS.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = STUDENT_ACHIEVEMENTS.length - 1;
  if (next === current && selectedAchievementId !== null) return;
  event.preventDefault();
  selectAchievement(STUDENT_ACHIEVEMENTS[next].id, { focus: true });
});
let achievementSwipeStart = null;
achievementCards.addEventListener("touchstart", event => {
  if (selectedAchievementId === null || !event.touches.length || !window.matchMedia("(max-width: 850px)").matches) return;
  achievementSwipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
achievementCards.addEventListener("touchend", event => {
  if (selectedAchievementId === null || !achievementSwipeStart || !event.changedTouches.length) { achievementSwipeStart = null; return; }
  const dx = event.changedTouches[0].clientX - achievementSwipeStart.x;
  const dy = event.changedTouches[0].clientY - achievementSwipeStart.y;
  achievementSwipeStart = null;
  if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  const index = STUDENT_ACHIEVEMENTS.findIndex(item => item.id === selectedAchievementId);
  selectAchievement(STUDENT_ACHIEVEMENTS[(index + (dx < 0 ? 1 : -1) + STUDENT_ACHIEVEMENTS.length) % STUDENT_ACHIEVEMENTS.length].id);
}, { passive: true });
achievementCards.addEventListener("keydown", event => {
  if (event.key === "Escape" && selectedAchievementId !== null) collapseAchievementDetails();
});
selectAchievement(STUDENT_ACHIEVEMENTS[0].id, { scroll: false });const faqList = document.querySelector("#faq-list");
faqList.innerHTML = FAQS.map(([question, answer], index) => `<article class="faq-item"><h3><button class="faq-question" id="faq-question-${index}" aria-expanded="false" aria-controls="faq-answer-${index}"><span>${question}</span><i aria-hidden="true">+</i></button></h3><div class="faq-answer" id="faq-answer-${index}" role="region" aria-labelledby="faq-question-${index}"><div><p>${answer}</p></div></div></article>`).join("");
faqList.addEventListener("click", event => {
  const button = event.target.closest(".faq-question");
  if (!button) return;
  const isOpen = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isOpen));
  button.closest(".faq-item").classList.toggle("open", !isOpen);
});

const header = document.querySelector(".site-header");
const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const navBackdrop = document.querySelector(".nav-backdrop");
function closeMenu(restoreFocus = false) {
  menuToggle.setAttribute("aria-expanded", "false"); menuToggle.setAttribute("aria-label", "Open navigation");
  navLinks.setAttribute("aria-hidden", String(window.innerWidth <= 850));
  navLinks.classList.remove("is-open"); navBackdrop.classList.remove("is-open"); document.body.classList.remove("menu-open");
  if (restoreFocus) menuToggle.focus();
}
menuToggle.addEventListener("click", () => {
  const open = menuToggle.getAttribute("aria-expanded") !== "true";
  menuToggle.setAttribute("aria-expanded", String(open)); menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  navLinks.setAttribute("aria-hidden", String(!open && window.innerWidth <= 850));
  navLinks.classList.toggle("is-open", open); navBackdrop.classList.toggle("is-open", open); document.body.classList.toggle("menu-open", open);
});
navLinks.setAttribute("aria-hidden", String(window.innerWidth <= 850));
navBackdrop.addEventListener("click", () => closeMenu(true));
navLinks.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
document.addEventListener("keydown", event => { if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") closeMenu(true); });
window.addEventListener("resize", () => {
  if (window.innerWidth > 850) closeMenu();
  else if (menuToggle.getAttribute("aria-expanded") !== "true") navLinks.setAttribute("aria-hidden", "true");
});

const navAnchors = [...document.querySelectorAll(".nav-links a[href^='#']")];
const navSections = [...document.querySelectorAll("main section[id]")];
const sectionObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  navAnchors.forEach(anchor => anchor.classList.toggle("is-active", anchor.getAttribute("href") === `#${entry.target.id}`));
}), { rootMargin: "-32% 0px -58% 0px" });
navSections.forEach(section => sectionObserver.observe(section));
window.addEventListener("scroll", () => header.classList.toggle("scrolled", window.scrollY > 12), { passive: true });

function requestReveal(root = document) {
  if (!revealObserver) revealObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add("revealed");
      if (entry.target.matches(".count-up")) animateCount(entry.target);
      entry.target.querySelectorAll?.(".count-up").forEach(animateCount);
      revealObserver.unobserve(entry.target);
    }
  }), { threshold: 0.12 });
  root.querySelectorAll(".reveal, .course-card").forEach(element => revealObserver.observe(element));
  root.querySelectorAll(".count-up").forEach(element => revealObserver.observe(element));
}
function animateCount(element) {
  if (element.dataset.counted) return;
  element.dataset.counted = "true";
  const target = Number(element.dataset.count);
  if (!Number.isFinite(target) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { element.textContent = String(target); return; }
  const start = performance.now();
  const duration = 750;
  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    element.textContent = String(Math.round(target * (1 - Math.pow(1 - progress, 3))));
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
requestReveal();
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) document.documentElement.classList.add("reduced-motion");
