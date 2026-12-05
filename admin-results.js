const loginCard = document.querySelector("#admin-login-card");
const dashboard = document.querySelector("#admin-dashboard");
const setupNotice = document.querySelector("#admin-setup-notice");
const loginMessage = document.querySelector("#login-message");
const notice = document.querySelector("#admin-notice");
const list = document.querySelector("#admin-results-list");
const PAGE_SIZE = 30;
const admin = { records: [], report: null, visible: PAGE_SIZE, importPayload: null };
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

async function requestJson(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options, headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}
function showNotice(message, kind = "info") { notice.textContent = message; notice.className = `admin-notice is-visible is-${kind}`; }
function dashboardOn() { loginCard.hidden = true; dashboard.hidden = false; }
function loginOn() { dashboard.hidden = true; loginCard.hidden = false; }

async function checkSession() {
  try {
    const data = await requestJson("/api/admin/session");
    if (!data.configured) {
      setupNotice.hidden = false;
      setupNotice.textContent = "Results approval needs a private Vercel Blob store and the gallery admin environment variables. Configure them on the deployment, then reload this page.";
      document.querySelector("#admin-login-form").hidden = true;
      return;
    }
    if (data.authenticated) { dashboardOn(); await loadData(); }
  } catch {
    setupNotice.hidden = false;
    setupNotice.textContent = "The secure results service is not available on this server. Private student records cannot be shown or approved here.";
    document.querySelector("#admin-login-form").hidden = true;
  }
}

function renderAudit() {
  const body = document.querySelector("#results-audit-body");
  const report = admin.report;
  if (!report?.files?.length) {
    body.innerHTML = '<tr><td colspan="7">No import report available.</td></tr>';
    document.querySelector("#results-audit-summary").textContent = "Import a dataset to compare source worksheet rows with normalized records.";
    return;
  }
  document.querySelector("#results-audit-summary").textContent = `${report.workbooksInspected} workbooks · ${report.importedRecords} imported records · ${report.potentialDuplicateRecords} possible duplicate(s) · ${report.rowsRequiringReview} row(s) needing review.`;
  const publishedBySource = new Map();
  admin.records.filter(record => record.approvalStatus === "approved").forEach(record => {
    const key = `${record.source.workbook}|${record.source.worksheet}`;
    publishedBySource.set(key, (publishedBySource.get(key) || 0) + 1);
  });
  body.innerHTML = report.files.flatMap(file => file.worksheets.map(sheet => {
    const candidates = sheet.sourceCandidateRows === null ? "Not counted" : sheet.sourceCandidateRows;
    const review = sheet.sourceCandidateRows === null ? "—" : Math.max(0, sheet.sourceCandidateRows - sheet.importedRows);
    const badgeClass = sheet.status === "mapped" || sheet.status === "empty worksheet" ? "" : " is-review";
    const sourceKey = `${file.workbook}|${sheet.worksheet}`;
    const published = publishedBySource.get(sourceKey) || 0;
    return `<tr><td><strong>${esc(file.workbook)}</strong><small>${esc(sheet.worksheet)}</small></td><td>${esc(file.academicYear)}<small>${esc(sheet.board || "Unmapped")} · ${esc(sheet.class || "Unmapped")}</small></td><td>${esc(candidates)}</td><td>${Number(sheet.importedRows) || 0}</td><td>${published}</td><td>${esc(review)}</td><td><span class="results-audit-status${badgeClass}">${esc(sheet.status)}</span></td></tr>`;
  })).join("");
}

function populateFilters() {
  const years = [...new Set(admin.records.map(record => record.yearKey))].sort();
  const classes = [...new Set(admin.records.map(record => record.class))].sort((a, b) => a.localeCompare(b));
  const boards = [...new Set(admin.records.map(record => record.board))].sort((a, b) => ["CBSE", "ICSE", "ISC"].indexOf(a) - ["CBSE", "ICSE", "ISC"].indexOf(b));
  document.querySelector("#admin-filter-year").innerHTML = '<option value="all">All years</option>' + years.map(key => `<option value="${esc(key)}">${esc(admin.records.find(record => record.yearKey === key)?.academicYear || key)}</option>`).join("");
  document.querySelector("#admin-filter-class").innerHTML = '<option value="all">All classes</option>' + classes.map(grade => `<option value="${esc(grade)}">${esc(grade)}</option>`).join("");
  document.querySelector("#admin-filter-board").innerHTML = '<option value="all">All boards</option>' + boards.map(board => `<option value="${esc(board)}">${esc(board)}</option>`).join("");
}

function filterSelection() {
  const status = document.querySelector("#admin-filter-status").value;
  const year = document.querySelector("#admin-filter-year").value;
  const grade = document.querySelector("#admin-filter-class").value;
  const board = document.querySelector("#admin-filter-board").value;
  const query = document.querySelector("#admin-filter-search").value.trim().toLocaleLowerCase();
  return { status, year, grade, board, query };
}
function filteredRecords() {
  const { status, year, grade, board, query } = filterSelection();
  return admin.records.filter(record => (status === "all" || record.approvalStatus === status) && (year === "all" || record.yearKey === year) && (grade === "all" || record.class === grade) && (board === "all" || record.board === board) && (!query || record.studentName.toLocaleLowerCase().includes(query)));
}
function updateBulkApproval() {
  const checked = document.querySelector("#bulk-results-consent").checked;
  const pendingCount = filteredRecords().filter(record => record.approvalStatus === "pending" && !record.potentialDuplicateOf).length;
  const button = document.querySelector("#approve-filtered-results");
  button.disabled = !checked || !pendingCount;
  button.textContent = pendingCount ? `Approve ${pendingCount} matching pending record${pendingCount === 1 ? "" : "s"}` : "No matching pending records to approve";
}

function renderRecords() {
  const records = filteredRecords();
  const visible = records.slice(0, admin.visible);
  document.querySelector("#admin-results-count").textContent = `${records.length.toLocaleString("en-IN")} matching record(s) · ${admin.records.filter(record => record.approvalStatus === "approved").length.toLocaleString("en-IN")} published`;
  document.querySelector("#admin-results-more").hidden = admin.visible >= records.length;
  updateBulkApproval();
  if (!visible.length) { list.innerHTML = '<div class="admin-empty">No records match these filters.</div>'; return; }
  list.innerHTML = visible.map(record => {
    const scores = [...(record.subjects || []).map(subject => `<span class="admin-mark-chip">${esc(subject.subject)} <b>${esc(subject.value)}</b></span>`), ...(record.summaryValues || []).map(summary => `<span class="admin-mark-chip is-overall">${esc(summary.label)} <b>${esc(summary.value)}</b></span>`)].join("") || '<span class="admin-mark-empty">No subject marks</span>';
    const duplicate = record.potentialDuplicateOf ? '<p class="admin-duplicate-warning">Possible duplicate by student name and class/year. Check the source workbook; no row was removed.</p>' : "";
    return `<article class="admin-result-card" data-record-id="${esc(record.id)}">
      <div class="admin-result-heading"><div><span class="admin-result-status is-${esc(record.approvalStatus)}">${esc(record.approvalStatus)}</span><h3>${esc(record.studentName)}</h3><p>${esc(record.board)} · ${esc(record.class)} · ${esc(record.academicYear)}</p></div><small>${esc(record.source.workbook)} · ${esc(record.source.worksheet)} · row ${Number(record.source.row)}</small></div>
      <div class="admin-result-marks">${scores}</div>${duplicate}
      <div class="admin-result-controls"><label class="admin-consent-confirm"><input type="checkbox" data-consent${record.consentGranted ? " checked" : ""}><span>I confirm this student’s name and results are approved for public publication.</span></label><label class="admin-result-status-select">Status<select data-status><option value="pending"${record.approvalStatus === "pending" ? " selected" : ""}>Pending</option><option value="approved"${record.approvalStatus === "approved" ? " selected" : ""}>Approved</option><option value="hidden"${record.approvalStatus === "hidden" ? " selected" : ""}>Hidden</option></select></label><button class="admin-secondary" type="button" data-save-record>Save approval</button></div>
    </article>`;
  }).join("");
}

async function loadData() {
  const data = await requestJson("/api/admin/results");
  admin.records = Array.isArray(data.records) ? data.records : [];
  admin.report = data.report || null;
  populateFilters(); renderAudit(); renderRecords();
}

async function importFile() {
  if (!admin.importPayload) return;
  const button = document.querySelector("#results-import-submit");
  button.disabled = true;
  try {
    const result = await requestJson("/api/admin/results", { method: "POST", body: JSON.stringify(admin.importPayload) });
    showNotice(`${result.importedRecords} records imported. All are pending approval and remain private.`, "success");
    await loadData();
  } catch (error) { showNotice(error.message, "error"); }
  finally { button.disabled = false; }
}

async function saveRecord(card) {
  const button = card.querySelector("[data-save-record]");
  button.disabled = true;
  try {
    const approvalStatus = card.querySelector("[data-status]").value;
    const consentGranted = card.querySelector("[data-consent]").checked;
    await requestJson("/api/admin/results", { method: "PATCH", body: JSON.stringify({ id: card.dataset.recordId, approvalStatus, consentGranted }) });
    const record = admin.records.find(item => item.id === card.dataset.recordId);
    if (record) { record.approvalStatus = approvalStatus; record.consentGranted = consentGranted; }
    showNotice(approvalStatus === "approved" ? "Approved result is now available in the public archive." : `Result saved as ${approvalStatus}.`, "success");
    renderRecords();
  } catch (error) { showNotice(error.message, "error"); }
  finally { button.disabled = false; }
}

async function approveFiltered() {
  const ids = filteredRecords().filter(record => record.approvalStatus === "pending" && !record.potentialDuplicateOf).map(record => record.id);
  if (!ids.length || !document.querySelector("#bulk-results-consent").checked) return;
  const button = document.querySelector("#approve-filtered-results"); button.disabled = true;
  try {
    const result = await requestJson("/api/admin/results", { method: "POST", body: JSON.stringify({ action: "approve-filtered", ids, consentGranted: true }) });
    showNotice(`${result.approved} records approved and available to the public archive. Potential duplicates remain for individual review.`, "success");
    document.querySelector("#bulk-results-consent").checked = false;
    await loadData();
  } catch (error) { showNotice(error.message, "error"); updateBulkApproval(); }
}

function bind() {
  document.querySelector("#admin-login-form").addEventListener("submit", async event => {
    event.preventDefault(); loginMessage.textContent = "";
    try {
      await requestJson("/api/admin/session", { method: "POST", body: JSON.stringify({ password: document.querySelector("#admin-password").value }) });
      dashboardOn(); await loadData();
    } catch (error) { loginMessage.textContent = error.message; }
  });
  document.querySelector("#admin-logout").addEventListener("click", async () => {
    try { await requestJson("/api/admin/session", { method: "DELETE" }); } finally { loginOn(); }
  });
  const picker = document.querySelector("#results-import-file");
  picker.addEventListener("change", async () => {
    admin.importPayload = null;
    document.querySelector("#results-import-submit").disabled = true;
    const file = picker.files?.[0];
    document.querySelector("#results-import-name").textContent = file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : "No import file selected";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.version !== 1 || !Array.isArray(parsed.records) || !parsed.report) throw new Error("This file is not a Tutelage normalized results import.");
      admin.importPayload = parsed;
      document.querySelector("#results-import-submit").disabled = false;
      showNotice(`Ready to import ${parsed.records.length} pending records. Importing replaces the current set and clears prior approvals.`, "info");
    } catch (error) { showNotice(error.message || "Could not read the selected JSON file.", "error"); }
  });
  document.querySelector("#results-import-submit").addEventListener("click", importFile);
  document.querySelector("#refresh-results").addEventListener("click", () => loadData().catch(error => showNotice(error.message, "error")));
  ["#admin-filter-status", "#admin-filter-year", "#admin-filter-class", "#admin-filter-board"].forEach(selector => document.querySelector(selector).addEventListener("change", () => { admin.visible = PAGE_SIZE; renderRecords(); }));
  let timer;
  document.querySelector("#admin-filter-search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { admin.visible = PAGE_SIZE; renderRecords(); }, 150); });
  document.querySelector("#bulk-results-consent").addEventListener("change", updateBulkApproval);
  document.querySelector("#approve-filtered-results").addEventListener("click", approveFiltered);
  document.querySelector("#admin-results-more").addEventListener("click", () => { admin.visible += PAGE_SIZE; renderRecords(); });
  list.addEventListener("click", event => { const button = event.target.closest("[data-save-record]"); if (button) saveRecord(button.closest("[data-record-id]")); });
}

bind();
checkSession();
