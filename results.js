const ACADEMIC_YEARS = [
  ["2013-14", "2013–14"], ["2017-18", "2017–18"], ["2018-19", "2018–19"],
  ["2019-20", "2019–20"], ["2020-21", "2020–21"], ["2021-22", "2021–22"],
  ["2022-23", "2022–23"], ["2023-24", "2023–24"], ["2024-25", "2024–25"], ["2025-26", "2025–26"]
];
const PAGE_SIZE = 1000;
const state = { records: [], filtered: [], visible: PAGE_SIZE, year: "all", board: "all", grade: "all", category: "all", query: "", sort: "score-desc", available: false, defaultToLatest: false };
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const asNumber = value => typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
const fmt = value => typeof value === "number" ? Number.isInteger(value) ? String(value) : String(value) : String(value ?? "");
const labelForYear = key => ACADEMIC_YEARS.find(([yearKey]) => yearKey === key)?.[1] || key;
const displayClass = value => value === "Class X" ? "Class X (10)" : value === "Class XII" ? "Class XII (12)" : value;

function setStat(name, value) { const node = document.querySelector(`[data-stat="${name}"]`); if (node) node.textContent = value.toLocaleString("en-IN"); }
function animateStats() {
  const stats = {
    years: new Set(state.records.map(record => record.yearKey)).size,
    records: state.records.length,
    cbse: state.records.filter(record => record.board === "CBSE").length,
    icse: state.records.filter(record => record.board === "ICSE" || record.board === "ISC").length
  };
  const section = $("#results-overview");
  if (!section || !("IntersectionObserver" in window)) { Object.entries(stats).forEach(([key, value]) => setStat(key, value)); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const started = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - started) / 720), eased = 1 - (1 - progress) ** 3;
      Object.entries(stats).forEach(([key, value]) => setStat(key, Math.round(value * eased)));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, { threshold: 0.2 });
  observer.observe(section);
}

function recordsForYear(key) { return state.records.filter(record => record.yearKey === key); }
function defaultClassForYear(key) {
  const classes = recordsForYear(key).map(record => record.class);
  return classes.includes("Class X") ? "Class X" : classes.includes("Class XII") ? "Class XII" : "all";
}
function renderYearCards() {
  const cards = ACADEMIC_YEARS.map(([key, label], index) => {
    const records = recordsForYear(key), boards = [...new Set(records.map(record => record.board))];
    const latest = index === ACADEMIC_YEARS.length - 1, hasRows = records.length > 0;
    return `<button type="button" class="results-year-card${latest ? " is-latest" : ""}${state.year === key ? " is-selected" : ""}${hasRows ? " has-public-results" : " is-pending"}" data-year-card="${key}" style="--year-index:${index}"${hasRows ? "" : ` aria-label="${label}, publication approval pending"`}>
      <span class="year-card-top"><span class="year-cap" aria-hidden="true">⌑</span>${latest ? '<span class="year-latest">LATEST</span>' : ""}</span>
      <strong>${label}</strong><span class="year-record-count">${hasRows ? `${records.length} ${records.length === 1 ? "record" : "records"}` : "Awaiting approval"}</span>
      <span class="year-board-list">${boards.length ? boards.map(board => `<i>${esc(board)}</i>`).join("") : '<i class="year-board-pending">Publication pending</i>'}</span>
      <span class="year-card-action">${hasRows ? "Explore results" : "Not published yet"}<b aria-hidden="true">${hasRows ? "↗" : "·"}</b></span>
    </button>`;
  }).join("");
  $("#results-year-grid").innerHTML = cards;
  $("#results-year-grid").querySelectorAll("[data-year-card]").forEach(button => button.addEventListener("click", () => {
    const key = button.dataset.yearCard;
    if (!recordsForYear(key).length) {
      const status = $("#results-status");
      status.textContent = `Results for ${labelForYear(key)} are not approved for publication yet.`;
      status.classList.add("is-notice");
      return;
    }
    setYear(key);
    $("#results-highlights").scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }));
}

function reducedMotion() { return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; }
function yearClassRecords() { return state.records.filter(record => (state.year === "all" || record.yearKey === state.year) && (state.grade === "all" || record.class === state.grade)); }
function tableRecords() { return state.records.filter(record => (state.year === "all" || record.yearKey === state.year) && (state.board === "all" || record.board === state.board) && (state.grade === "all" || record.class === state.grade)); }

function availablePerformance(record) {
  const entries = [];
  for (const summary of record.summaryValues || []) {
    const value = asNumber(summary.value);
    if (value === null) continue;
    if (summary.metricType === "cgpa" && value >= 0 && value <= 10) entries.push({ label: summary.label, value, scale: "cgpa10" });
    if (summary.metricType === "percentage" && value >= 0 && value <= 100) entries.push({ label: summary.label, value, scale: "percentage100" });
  }
  for (const subject of record.subjects || []) {
    const value = asNumber(subject.value);
    if (value !== null && (subject.outOf === 100 || (subject.outOf == null && value >= 0 && value <= 100))) entries.push({ label: subject.subject, value, scale: "subject100" });
  }
  const bands = entries.map(entry => {
    if (entry.scale === "cgpa10") return entry.value >= 9 ? { ...entry, category: "outstanding" } : entry.value >= 8 ? { ...entry, category: "excellent" } : null;
    return entry.value >= 90 ? { ...entry, category: "outstanding" } : entry.value >= 80 ? { ...entry, category: "excellent" } : null;
  }).filter(Boolean);
  const best = bands.find(entry => entry.category === "outstanding") || bands.find(entry => entry.category === "excellent") || null;
  return { bands, best, category: best?.category || "unclassified" };
}

function renderFilters() {
  const yearSelect = $("#filter-year"), boardSelect = $("#filter-board"), performanceSelect = $("#filter-performance");
  const years = ACADEMIC_YEARS.filter(([key]) => state.records.some(record => record.yearKey === key));
  yearSelect.innerHTML = '<option value="all">All available years</option>' + years.map(([key, label]) => `<option value="${key}">${label}</option>`).join("");
  yearSelect.value = years.some(([key]) => key === state.year) ? state.year : "all";
  if (state.year !== "all" && !recordsForYear(state.year).some(record => record.class === state.grade)) state.grade = defaultClassForYear(state.year);
  const boards = [...new Set(yearClassRecords().map(record => record.board))].sort((a, b) => ["CBSE", "ICSE", "ISC"].indexOf(a) - ["CBSE", "ICSE", "ISC"].indexOf(b));
  boardSelect.innerHTML = '<option value="all">All available boards</option>' + boards.map(board => `<option value="${esc(board)}">${esc(board)}</option>`).join("");
  if (!boards.includes(state.board)) state.board = "all";
  boardSelect.value = state.board;
  const categories = [...new Set(tableRecords().map(record => availablePerformance(record).category))];
  const categoryLabels = { outstanding: "Outstanding", excellent: "Excellent", unclassified: "No verified category" };
  performanceSelect.innerHTML = '<option value="all">All performance levels</option>' + ["outstanding", "excellent", "unclassified"].filter(category => categories.includes(category)).map(category => `<option value="${category}">${categoryLabels[category]}</option>`).join("");
  if (!categories.includes(state.category) && state.category !== "all") state.category = "all";
  performanceSelect.value = state.category;
  renderClassTabs();
  renderSortOptions();
}

function renderClassTabs() {
  const classes = [...new Set(recordsForYearSelection().map(record => record.class))].sort((a, b) => a.localeCompare(b));
  const tabs = [{ key: "all", label: "All classes" }, ...classes.map(grade => ({ key: grade, label: grade }))];
  $("#results-class-tabs").innerHTML = tabs.map(tab => `<button type="button" role="tab" aria-controls="results-table-wrap" aria-selected="${state.grade === tab.key}" class="results-class-tab${state.grade === tab.key ? " is-active" : ""}" data-class-tab="${esc(tab.key)}">${esc(displayClass(tab.label))}</button>`).join("");
  $("#results-class-tabs").querySelectorAll("[data-class-tab]").forEach(button => button.addEventListener("click", () => {
    state.grade = button.dataset.classTab; state.board = "all"; state.category = "all"; state.visible = PAGE_SIZE;
    renderFilters(); renderHighlights(); renderResults();
  }));
}
function recordsForYearSelection() { return state.records.filter(record => state.year === "all" || record.yearKey === state.year); }

function groupRows(records) {
  const groups = new Map();
  records.forEach(record => {
    const key = `${record.class}|${record.board}`;
    if (!groups.has(key)) groups.set(key, { className: record.class, board: record.board, records: [] });
    groups.get(key).records.push(record);
  });
  return [...groups.values()].sort((a, b) => a.className.localeCompare(b.className) || ["CBSE", "ICSE", "ISC"].indexOf(a.board) - ["CBSE", "ICSE", "ISC"].indexOf(b.board));
}

function topMetrics(group) {
  const metrics = new Map();
  group.records.forEach(record => {
    (record.subjects || []).forEach(subject => {
      const value = asNumber(subject.value); if (value === null || !subject.subject) return;
      const key = `subject:${subject.subject.toLocaleLowerCase()}`;
      if (!metrics.has(key)) metrics.set(key, { label: subject.subject, values: [] });
      metrics.get(key).values.push({ record, value, sourceLabel: subject.subject });
    });
    (record.summaryValues || []).filter(summary => summary.verifiedForRanking).forEach(summary => {
      const value = asNumber(summary.value); if (value === null || !summary.label) return;
      const key = `summary:${summary.label.toLocaleLowerCase()}`;
      if (!metrics.has(key)) metrics.set(key, { label: summary.label, values: [] });
      metrics.get(key).values.push({ record, value, sourceLabel: summary.label });
    });
  });
  return [...metrics.values()].map(metric => {
    const highest = Math.max(...metric.values.map(item => item.value));
    return { label: metric.label, highest, winners: metric.values.filter(item => item.value === highest) };
  }).sort((a, b) => a.label.localeCompare(b.label));
}

function renderHighlights() {
  const topContainer = $("#results-topscorers"), bestContainer = $("#results-bestperformers");
  if (state.year === "all") {
    $("#highlights-description").textContent = "Select an academic year to compare each class and board separately.";
    topContainer.innerHTML = '<div class="highlight-empty">Select a year above to view subject toppers and verified overall leaders.</div>';
    bestContainer.innerHTML = '<div class="highlight-empty">Performance groups are shown only when the source includes a verified CGPA, percentage, or subject maximum.</div>';
    return;
  }
  const yearLabel = labelForYear(state.year);
  $("#highlights-description").textContent = `${yearLabel} · Leaders and verified performance groups are separated by class and board.`;
  const selected = state.records.filter(record => record.yearKey === state.year && (state.grade === "all" || record.class === state.grade) && (state.board === "all" || record.board === state.board));
  if (!selected.length) {
    topContainer.innerHTML = '<div class="highlight-empty">No public results are available for this year, class and board selection.</div>';
    bestContainer.innerHTML = '<div class="highlight-empty">No verified performance values are available for this selection.</div>';
    return;
  }
  topContainer.innerHTML = groupRows(selected).map(group => {
    const metrics = topMetrics(group);
    const cards = metrics.length ? metrics.map(metric => `<article class="top-scorer-card"><span class="top-scorer-label">${esc(metric.label)} · highest</span><strong>${esc(fmt(metric.highest))}</strong><div class="top-scorer-winners">${metric.winners.map(winner => `<span>${esc(winner.record.studentName)}</span>`).join("")}</div><small>${metric.winners.length > 1 ? `${metric.winners.length} tied students` : `${esc(group.className)} · ${esc(group.board)}`}</small></article>`).join("") : '<div class="highlight-empty">No numeric subject marks or verified aggregate values to rank.</div>';
    return `<section class="highlight-group"><div class="highlight-group-heading"><span>${esc(displayClass(group.className))}</span><b>${esc(group.board)}</b></div><div class="top-scorer-grid">${cards}</div></section>`;
  }).join("");
  bestContainer.innerHTML = groupRows(selected).map(group => {
    const performers = group.records.map(record => ({ record, performance: availablePerformance(record) })).filter(item => item.performance.best);
    const cards = performers.length ? performers.map(({ record, performance }) => `<article class="best-performer-card is-${performance.best.category}"><span>${performance.best.category === "outstanding" ? "OUTSTANDING" : "EXCELLENT"}</span><strong>${esc(record.studentName)}</strong><small>${esc(performance.best.label)} · ${esc(fmt(performance.best.value))}${performance.best.scale === "cgpa10" ? " / 10" : "%"}</small></article>`).join("") : '<div class="highlight-empty">No records meet the verified 80% or CGPA 8 performance bands in this group.</div>';
    return `<section class="highlight-group"><div class="highlight-group-heading"><span>${esc(displayClass(group.className))}</span><b>${esc(group.board)}</b></div><div class="best-performer-grid">${cards}</div></section>`;
  }).join("");
}

function numericColumns(records) {
  const subjects = new Map(), summaries = new Map();
  records.forEach(record => {
    (record.subjects || []).forEach(subject => { if (asNumber(subject.value) !== null && subject.subject) subjects.set(subject.subject.toLocaleLowerCase(), subject.subject); });
    (record.summaryValues || []).forEach(summary => { if (asNumber(summary.value) !== null && summary.label) summaries.set(summary.label.toLocaleLowerCase(), summary.label); });
  });
  return { subjects: [...subjects.values()].sort((a, b) => a.localeCompare(b)), summaries: [...summaries.values()].sort((a, b) => a.localeCompare(b)) };
}

function renderSortOptions() {
  const columns = numericColumns(tableRecords()), select = $("#filter-sort");
  const options = [{ value: "score-desc", label: "Highest available score first" }, { value: "score-asc", label: "Lowest available score first" }, { value: "name-asc", label: "Student name · A to Z" }, { value: "name-desc", label: "Student name · Z to A" }];
  columns.subjects.forEach((subject, index) => {
    options.push({ value: `subject-${index}-desc`, label: `Highest ${subject} first` });
    options.push({ value: `subject-${index}-asc`, label: `Lowest ${subject} first` });
  });
  columns.summaries.forEach((label, index) => {
    options.push({ value: `summary-${index}-desc`, label: `Highest ${label} first` });
    options.push({ value: `summary-${index}-asc`, label: `Lowest ${label} first` });
  });
  if (!options.some(option => option.value === state.sort)) state.sort = "score-desc";
  select.innerHTML = options.map(option => `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join("");
  select.value = state.sort;
}

function valueForColumn(record, type, label) {
  if (type === "subject") return asNumber((record.subjects || []).find(item => item.subject.toLocaleLowerCase() === label.toLocaleLowerCase())?.value);
  return asNumber((record.summaryValues || []).find(item => item.label.toLocaleLowerCase() === label.toLocaleLowerCase())?.value);
}
function rankableScore(record) {
  const verified = (record.summaryValues || []).flatMap(item => {
    const value = asNumber(item.value);
    if (value === null) return [];
    if (item.metricType === "cgpa" && value >= 0 && value <= 10) return [value * 10];
    if (item.metricType === "percentage" && value >= 0 && value <= 100) return [value];
    return [];
  });
  if (verified.length) return Math.max(...verified);
  const marks = (record.subjects || []).flatMap(item => {
    const value = asNumber(item.value);
    return value !== null && (item.outOf === 100 || (item.outOf == null && value >= 0 && value <= 100)) ? [value] : [];
  });
  return marks.length ? Math.max(...marks) : null;
}
function sortRecords(records) {
  const sorted = [...records], sort = state.sort;
  if (sort === "name-desc" || sort === "name-asc") return sorted.sort((a, b) => sort === "name-asc" ? a.studentName.localeCompare(b.studentName) : b.studentName.localeCompare(a.studentName));
  if (sort === "score-desc" || sort === "score-asc") return sorted.sort((a, b) => {
    const av = rankableScore(a), bv = rankableScore(b);
    if (av === null && bv === null) return a.studentName.localeCompare(b.studentName);
    if (av === null) return 1;
    if (bv === null) return -1;
    return (av - bv) * (sort === "score-desc" ? -1 : 1) || a.studentName.localeCompare(b.studentName);
  });
  const match = sort.match(/^(subject|summary)-(\d+)-(asc|desc)$/); if (!match) return sorted;
  const columns = numericColumns(tableRecords()), label = (match[1] === "subject" ? columns.subjects : columns.summaries)[Number(match[2])];
  if (!label) return sorted;
  const direction = match[3] === "asc" ? 1 : -1;
  return sorted.sort((a, b) => {
    const av = valueForColumn(a, match[1], label), bv = valueForColumn(b, match[1], label);
    if (av === null && bv === null) return a.studentName.localeCompare(b.studentName);
    if (av === null) return 1; if (bv === null) return -1;
    return (av - bv) * direction || a.studentName.localeCompare(b.studentName);
  });
}

function matchingRecords() {
  const query = state.query.trim().toLocaleLowerCase();
  return state.records.filter(record =>
    (state.year === "all" || record.yearKey === state.year) &&
    (state.board === "all" || record.board === state.board) &&
    (state.grade === "all" || record.class === state.grade) &&
    (state.category === "all" || availablePerformance(record).category === state.category) &&
    (!query || record.studentName.toLocaleLowerCase().includes(query))
  );
}

function summaryMarkup(record) {
  return (record.summaryValues || []).filter(item => item.label && item.value !== "").map(item => `<span class="result-overall"><span>${esc(item.label)}</span><strong>${esc(fmt(item.value))}</strong></span>`).join("");
}
function subjectMarkup(record) {
  const values = (record.subjects || []).filter(subject => subject.subject && subject.value !== "").map(subject => `<span class="result-subject"><span>${esc(subject.subject)}</span><strong>${esc(fmt(subject.value))}</strong></span>`).join("");
  return values || '<span class="result-no-marks">No subject marks in source row</span>';
}
function performanceMarkup(record) {
  const { best } = availablePerformance(record);
  return best ? `<span class="performance-pill is-${best.category}">${best.category === "outstanding" ? "Outstanding" : "Excellent"}<small>${esc(best.label)} ${esc(fmt(best.value))}</small></span>` : '<span class="performance-unverified">Not categorised</span>';
}
function performanceClass(record) {
  const category = availablePerformance(record).best?.category;
  return category ? ` is-${category}` : "";
}
function columnsForTable(records) {
  const subjects = [...new Set(records.flatMap(record => (record.subjects || []).map(item => item.subject).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
  const summaries = [...new Set(records.flatMap(record => (record.summaryValues || []).map(item => item.label).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
  return { subjects, summaries };
}

function renderRows(records, columns) {
  return records.map(record => {
    const subjectCells = columns.subjects.map(label => {
      const item = (record.subjects || []).find(value => value.subject.toLocaleLowerCase() === label.toLocaleLowerCase());
      return `<td class="result-mark-cell">${item && item.value !== "" ? esc(fmt(item.value)) : '<span aria-label="Not listed in source">—</span>'}</td>`;
    }).join("");
    const summaryCells = columns.summaries.map(label => {
      const item = (record.summaryValues || []).find(value => value.label.toLocaleLowerCase() === label.toLocaleLowerCase());
      return `<td class="result-mark-cell result-summary-cell">${item && item.value !== "" ? esc(fmt(item.value)) : '<span aria-label="Not listed in source">—</span>'}</td>`;
    }).join("");
    return `<tr class="result-row${performanceClass(record)}"><td><strong class="result-student-name">${esc(record.studentName)}</strong></td>${subjectCells}${summaryCells}<td><span class="result-board-pill board-${esc(record.board.toLowerCase())}">${esc(record.board)}</span></td><td>${esc(displayClass(record.class))}</td><td>${esc(record.academicYear)}</td><td>${performanceMarkup(record)}</td><td><details class="result-detail"><summary aria-label="View full result for ${esc(record.studentName)}">Details <span>＋</span></summary><div class="result-detail-body"><p>${esc(record.board)} · ${esc(displayClass(record.class))} · ${esc(record.academicYear)}</p><div class="result-detail-scores">${subjectMarkup(record)}${summaryMarkup(record)}</div></div></details></td></tr>`;
  }).join("");
}

function renderMobileCards(records) {
  return records.map(record => `<article class="result-mobile-card${performanceClass(record)}"><div class="result-mobile-card-top"><span class="result-board-pill board-${esc(record.board.toLowerCase())}">${esc(record.board)}</span><span>${esc(displayClass(record.class))}</span><span>${esc(record.academicYear)}</span></div><h3>${esc(record.studentName)}</h3><div class="result-score-list">${subjectMarkup(record)}${summaryMarkup(record)}</div><div class="result-mobile-performance">${performanceMarkup(record)}</div><details class="result-detail"><summary>View full result <span>＋</span></summary><div class="result-detail-body"><p>${esc(record.board)} · ${esc(displayClass(record.class))} · ${esc(record.academicYear)}</p><div class="result-detail-scores">${subjectMarkup(record)}${summaryMarkup(record)}</div></div></details></article>`).join("");
}

function renderResults() {
  state.filtered = sortRecords(matchingRecords());
  const visible = state.filtered.slice(0, state.visible), columns = columnsForTable(tableRecords());
  const table = $("#results-table-wrap"), tableBody = $("#results-table-body"), cardList = $("#results-card-list"), status = $("#results-status");
  status.classList.remove("is-notice", "is-error");
  if (!state.available) {
    table.hidden = true; cardList.innerHTML = "";
    status.innerHTML = '<span class="results-status-icon">✦</span><div><strong>The complete register is being prepared.</strong><p>Records appear here only after private storage is connected and publication permission has been approved.</p></div>';
    return;
  }
  if (!state.records.length) {
    table.hidden = true; cardList.innerHTML = "";
    status.innerHTML = '<span class="results-status-icon">✦</span><div><strong>No student records have been approved for publication yet.</strong><p>The imported register remains private until the Tutelage team completes publication review.</p></div>';
    $("#results-load-more").hidden = true;
    return;
  }
  if (!state.filtered.length) {
    table.hidden = true; cardList.innerHTML = "";
    status.innerHTML = '<span class="results-status-icon">⌕</span><div><strong>No published results match those filters.</strong><p>Try another year, class, board, category or student name.</p></div>';
    $("#results-load-more").hidden = true;
    return;
  }
  status.textContent = `Showing ${visible.length.toLocaleString("en-IN")} of ${state.filtered.length.toLocaleString("en-IN")} approved student records. Use “Show more” to continue through every matching row.`;
  $("#results-table-head").innerHTML = `<tr><th scope="col">Student name</th>${columns.subjects.map(label => `<th scope="col">${esc(label)}</th>`).join("")}${columns.summaries.map(label => `<th scope="col">${esc(label)}</th>`).join("")}<th scope="col">Board</th><th scope="col">Class</th><th scope="col">Academic year</th><th scope="col">Performance</th><th scope="col"><span class="sr-only">Details</span></th></tr>`;
  tableBody.innerHTML = renderRows(visible, columns);
  cardList.innerHTML = renderMobileCards(visible);
  table.hidden = false;
  $("#results-load-more").hidden = state.visible >= state.filtered.length;
}

function syncUrl() {
  const params = new URLSearchParams(window.location.search);
  state.year === "all" ? params.delete("year") : params.set("year", state.year);
  const query = params.toString();
  history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
}
function setYear(year, sync = true) {
  state.defaultToLatest = false;
  state.year = year; state.grade = year === "all" ? "all" : defaultClassForYear(year); state.board = "all"; state.category = "all"; state.visible = PAGE_SIZE;
  $("#filter-year").value = year;
  renderFilters(); renderHighlights(); renderResults();
  if (sync) syncUrl();
}

function bindPage() {
  $("#filter-year").addEventListener("change", event => setYear(event.target.value));
  $("#filter-board").addEventListener("change", event => { state.board = event.target.value; state.visible = PAGE_SIZE; renderHighlights(); renderResults(); });
  $("#filter-performance").addEventListener("change", event => { state.category = event.target.value; state.visible = PAGE_SIZE; renderResults(); });
  $("#filter-sort").addEventListener("change", event => { state.sort = event.target.value; state.visible = PAGE_SIZE; renderResults(); });
  let timer;
  $("#filter-search").addEventListener("input", event => { clearTimeout(timer); timer = setTimeout(() => { state.query = event.target.value; state.visible = PAGE_SIZE; renderResults(); }, 140); });
  $("#results-load-more").addEventListener("click", () => { state.visible += PAGE_SIZE; renderResults(); });
  const toggle = $(".results-menu-toggle"), menu = $("#nav-links"), backdrop = $(".nav-backdrop");
  const closeMenu = () => { toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "Open navigation"); menu.classList.remove("is-open"); backdrop.classList.remove("is-open"); document.body.classList.remove("menu-open"); };
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open)); toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    menu.classList.toggle("is-open", open); backdrop.classList.toggle("is-open", open); document.body.classList.toggle("menu-open", open);
  });
  backdrop.addEventListener("click", closeMenu);
  menu.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
  const initialYear = new URLSearchParams(window.location.search).get("year") || "all";
  const yearInUrl = new URLSearchParams(window.location.search).has("year");
  state.defaultToLatest = false;
  state.year = ACADEMIC_YEARS.some(([key]) => key === initialYear) ? initialYear : "all";
  window.addEventListener("popstate", () => {
    const key = new URLSearchParams(window.location.search).get("year") || "all";
    setYear(ACADEMIC_YEARS.some(([year]) => year === key) ? key : "all", false);
  });
}

async function loadArchive() {
  bindPage(); renderYearCards();
  try {
    const response = await fetch("/api/results", { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) throw new Error("Archive API unavailable");
    const payload = await response.json();
    const apiRecords = Array.isArray(payload.records) ? payload.records.filter(record => record && record.approvalStatus === "approved") : [];
    if (apiRecords.length || payload.initialized === true) {
      state.records = apiRecords;
      state.available = true;
    } else {
      throw new Error("Private archive has not been initialized");
    }
  } catch {
    try {
      const response = await fetch("/assets/data/results.json", { headers: { Accept: "application/json" }, cache: "no-cache" });
      if (!response.ok) throw new Error("Published results dataset unavailable");
      const payload = await response.json();
      state.records = Array.isArray(payload.records) ? payload.records.filter(record => record && record.approvalStatus === "approved") : [];
      state.available = true;
    } catch { state.available = false; }
  }
  if (state.defaultToLatest) {
    const latest = [...ACADEMIC_YEARS].reverse().find(([key]) => recordsForYear(key).length)?.[0];
    state.year = latest || "all";
    state.grade = latest ? defaultClassForYear(latest) : "all";
  } else if (state.year !== "all") {
    state.grade = defaultClassForYear(state.year);
  }
  renderFilters(); renderYearCards(); renderHighlights(); animateStats(); renderResults();
}

loadArchive();
