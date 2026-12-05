import { fail, json, requireAdmin, requireSameOrigin } from "../../lib/gallery.js";
import { updateResultsManifest, readResultsManifest } from "../../lib/results.js";

const YEAR_LABELS = new Map([
  ["2013-14", "2013–14"], ["2017-18", "2017–18"], ["2018-19", "2018–19"], ["2019-20", "2019–20"],
  ["2020-21", "2020–21"], ["2021-22", "2021–22"], ["2022-23", "2022–23"], ["2023-24", "2023–24"],
  ["2024-25", "2024–25"], ["2025-26", "2025–26"]
]);
const BOARDS = new Set(["CBSE", "ICSE", "ISC"]);
const CLASSES = new Set(["Class X", "Class XII"]);
const text = (value, max = 160) => String(value ?? "").trim().slice(0, max);
const problem = (statusCode, message) => Object.assign(new Error(message), { statusCode });

function sanitizeReport(report) {
  if (!report || typeof report !== "object") return null;
  const files = Array.isArray(report.files) ? report.files.slice(0, 10).map(file => ({
    workbook: text(file.workbook, 80), academicYear: text(file.academicYear, 20),
    importedRecords: Math.max(0, Number(file.importedRecords) || 0),
    worksheets: Array.isArray(file.worksheets) ? file.worksheets.slice(0, 30).map(sheet => ({
      worksheet: text(sheet.worksheet, 80), sourceNonEmptyRows: Math.max(0, Number(sheet.sourceNonEmptyRows) || 0),
      headerRow: Number.isInteger(sheet.headerRow) ? sheet.headerRow : null,
      sourceCandidateRows: Number.isFinite(Number(sheet.sourceCandidateRows)) ? Number(sheet.sourceCandidateRows) : null,
      importedRows: Math.max(0, Number(sheet.importedRows) || 0), board: BOARDS.has(sheet.board) ? sheet.board : null,
      class: CLASSES.has(sheet.class) ? sheet.class : null, status: text(sheet.status, 80),
      excludedRows: Array.isArray(sheet.excludedRows) ? sheet.excludedRows.slice(0, 250).map(item => ({
        sourceRow: Math.max(0, Number(item.sourceRow) || 0), reason: "Row was not imported; review its source worksheet before publication."
      })) : []
    })) : []
  })) : [];
  return {
    generatedAt: text(report.generatedAt, 50), workbooksInspected: Math.max(0, Number(report.workbooksInspected) || files.length),
    importedRecords: Math.max(0, Number(report.importedRecords) || 0), potentialDuplicateRecords: Math.max(0, Number(report.potentialDuplicateRecords) || 0),
    rowsRequiringReview: Math.max(0, Number(report.rowsRequiringReview) || 0), files
  };
}

function normalizeImportedRecords(raw) {
  if (!Array.isArray(raw) || raw.length > 10000) throw problem(400, "The import must contain between 1 and 10,000 records.");
  const ids = new Set();
  return raw.map((record, index) => {
    if (!record || typeof record !== "object") throw problem(400, `Record ${index + 1} is invalid.`);
    const id = text(record.id, 60);
    const board = text(record.board, 8), grade = text(record.class, 20), yearKey = text(record.yearKey, 12);
    if (!id || ids.has(id)) throw problem(400, `Record ${index + 1} has a missing or duplicate source ID.`);
    ids.add(id);
    if (!BOARDS.has(board) || !CLASSES.has(grade) || !YEAR_LABELS.has(yearKey)) throw problem(400, `Record ${index + 1} has an unsupported year, board, or class.`);
    const expectedYear = YEAR_LABELS.get(yearKey);
    const academicYear = text(record.academicYear, 20);
    if (academicYear !== expectedYear) throw problem(400, `Record ${index + 1} has a year label that does not match its year key.`);
    const studentName = text(record.studentName, 120);
    if (!studentName) throw problem(400, `Record ${index + 1} is missing the student name.`);
    if (!Array.isArray(record.subjects) || record.subjects.length > 40) throw problem(400, `Record ${index + 1} has an invalid subject list.`);
    const subjects = record.subjects.map(subject => {
      const label = text(subject?.subject, 80);
      const value = subject?.value;
      if (!label || !(typeof value === "string" || typeof value === "number") || String(value).length > 80) throw problem(400, `Record ${index + 1} has an invalid subject value.`);
      const outOf = subject?.outOf === null || subject?.outOf === undefined ? null : Number(subject.outOf);
      if (outOf !== null && (!Number.isFinite(outOf) || outOf <= 0 || outOf > 1000)) throw problem(400, `Record ${index + 1} has an invalid subject scale.`);
      return { subject: label, value, outOf };
    });
    if (!Array.isArray(record.summaryValues || []) || (record.summaryValues || []).length > 10) throw problem(400, `Record ${index + 1} has an invalid summary value list.`);
    const summaryValues = (record.summaryValues || []).map(summary => {
      if (!(typeof summary?.value === "string" || typeof summary?.value === "number")) throw problem(400, `Record ${index + 1} has an invalid summary value.`);
      const metricType = ["cgpa", "percentage", "average", "unverified"].includes(summary.metricType) ? summary.metricType : "unverified";
      const rankingScale = metricType === "cgpa" ? "cgpa10" : metricType === "percentage" ? "percentage100" : null;
      return { label: text(summary.label || "Source value", 80), value: summary.value, metricType,
        verifiedForRanking: summary.verifiedForRanking === true && metricType !== "unverified",
        performanceScale: rankingScale };
    });
    const source = record.source || {};
    const workbook = text(source.workbook, 80), worksheet = text(source.worksheet, 80), row = Number(source.row);
    if (!YEAR_LABELS.has(yearKey) || !workbook || !worksheet || !Number.isInteger(row) || row < 1) throw problem(400, `Record ${index + 1} is missing source provenance.`);
    return {
      id, studentName, board, class: grade, academicYear, yearKey, subjects, summaryValues,
      source: { workbook, worksheet, row },
      ...(record.potentialDuplicateOf ? { potentialDuplicateOf: text(record.potentialDuplicateOf, 60) } : {}),
      approvalStatus: "pending", consentGranted: false, updatedAt: new Date().toISOString()
    };
  });
}

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  if (!["GET", "POST", "PATCH"].includes(req.method)) return json(res, 405, { error: "Method not allowed." }, { Allow: "GET, POST, PATCH" });
  if (req.method !== "GET" && !requireSameOrigin(req, res)) return;
  try {
    if (req.method === "GET") {
      const { manifest } = await readResultsManifest();
      return json(res, 200, { importedAt: manifest.importedAt, report: manifest.report, records: manifest.records });
    }
    if (req.method === "POST") {
      if (req.body?.action === "approve-filtered") {
        const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids.map(value => text(value, 60)))] : [];
        if (req.body.consentGranted !== true || !ids.length || ids.length > 300) return json(res, 400, { error: "Confirm publication permission and select at least one matching record." });
        await updateResultsManifest(manifest => {
          const selected = ids.map(id => manifest.records.find(record => record.id === id));
          if (selected.some(record => !record)) throw problem(404, "One or more results no longer exist. Refresh the review list.");
          if (selected.some(record => record.potentialDuplicateOf)) throw problem(409, "Possible duplicate records must be reviewed individually before approval.");
          selected.forEach(record => { record.approvalStatus = "approved"; record.consentGranted = true; record.updatedAt = new Date().toISOString(); });
          return true;
        });
        return json(res, 200, { approved: ids.length, approvalStatus: "approved" });
      }
      const records = normalizeImportedRecords(req.body?.records);
      if (!records.length) return json(res, 400, { error: "No records were found in the selected import." });
      const report = sanitizeReport(req.body?.report);
      await updateResultsManifest(manifest => {
        manifest.records = records;
        manifest.report = report;
        manifest.importedAt = new Date().toISOString();
        return true;
      });
      return json(res, 200, { importedRecords: records.length, status: "pending", message: "Imported records are pending publication approval." });
    }
    const id = text(req.body?.id, 60), status = text(req.body?.approvalStatus, 20), consentGranted = req.body?.consentGranted === true;
    if (!id || !["pending", "approved", "hidden"].includes(status)) return json(res, 400, { error: "Choose a record and a valid publication status." });
    if (status === "approved" && !consentGranted) return json(res, 403, { error: "Record and confirm publication approval before making a result public." });
    await updateResultsManifest(manifest => {
      const record = manifest.records.find(item => item.id === id);
      if (!record) throw problem(404, "Result not found.");
      record.approvalStatus = status;
      record.consentGranted = consentGranted;
      record.updatedAt = new Date().toISOString();
      return true;
    });
    return json(res, 200, { updated: true, approvalStatus: status });
  } catch (error) {
    if (error?.statusCode) return json(res, error.statusCode, { error: error.message });
    if (error?.status === 503) return json(res, 503, { error: "Private results storage is not configured." });
    if (error?.status === 409) return json(res, 409, { error: error.message });
    return fail(res, error);
  }
}
