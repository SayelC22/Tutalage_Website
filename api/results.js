import { json } from "../lib/gallery.js";
import { readResultsManifest } from "../lib/results.js";

function publicRecord(record) {
  return {
    studentName: record.studentName,
    board: record.board,
    class: record.class,
    academicYear: record.academicYear,
    yearKey: record.yearKey,
    subjects: (record.subjects || []).map(subject => ({ subject: subject.subject, value: subject.value, outOf: subject.outOf ?? null })),
    summaryValues: (record.summaryValues || []).map(summary => ({ label: summary.label, value: summary.value,
      metricType: summary.metricType, verifiedForRanking: summary.verifiedForRanking === true,
      performanceScale: summary.performanceScale || null })),
    approvalStatus: "approved"
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." }, { Allow: "GET" });
  try {
    const { manifest } = await readResultsManifest();
    const records = manifest.records.filter(record => record.approvalStatus === "approved").map(publicRecord);
    return json(res, 200, { initialized: Boolean(manifest.importedAt), records });
  } catch (error) {
    if (error?.status === 503) return json(res, 503, { error: "Results archive is not configured yet." });
    console.error("Public results API error:", error);
    return json(res, 500, { error: "Results could not be loaded." });
  }
}
