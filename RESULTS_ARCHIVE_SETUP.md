# Tutelage Results Archive

The public archive is `/results` and the teacher review page is `/admin-results.html`. The results API stores its manifest in the private Vercel Blob store and returns only records whose `approvalStatus` is `approved`. Imported records always start as `pending` with `consentGranted: false`.

## Import the source workbooks

Run this from the project folder on the computer that has the source workbooks:

```powershell
python tools/import-results.py
```

The importer reads the ten workbooks from `C:\Users\ASUS\Downloads` and writes:

- `../tutelage-private-results/results.pending.json` — normalized private records, all pending.
- `../tutelage-private-results/results-import-report.json` — workbook, worksheet, row-count, duplicate, and review information without student names or marks.

The generated files are written beside the website project, outside its public static root. They are not shipped with the site. To use another source folder, pass its path as the command argument. The importer does not edit the workbooks.

Generate the counts-only reconciliation after updating the source workbook import or public archive:

```powershell
python tools/reconcile-results.py
```

The report is `assets/data/results-import-reconciliation.json`. It compares valid source records with displayed public rows by academic year, class, and board and contains no student names, marks, or identifiers.

The current source pass found 572 nonblank name cells, including 2 numeric-only entries that are withheld pending correction, 6 blank-name rows requiring source review, and 1 possible duplicate. The public archive contains 570 usable named records. The importer retains duplicate candidates and records every excluded source row in the audit file. An empty worksheet is reported but does not create a student record.

## Publish approved records

After approval, run:

```powershell
python tools/publish-approved-results.py --confirm-all-records-approved
```

This writes `assets/data/results.json`, which is part of the public website. It contains all approved names, class/board/year values, source subject marks, and source summary values. It omits roll numbers, dates of birth, school/admit/centre identifiers, source row numbers, and duplicate-link metadata. The public page uses this static file when the Vercel results API is unavailable or has not yet been initialized; an initialized API takes precedence and returns approved records only.

The website currently contains 570 approved result rows, including the retained possible duplicate. The 6 blank-name rows and 2 numeric-only name cells remain source-review items and are not presented as student results.

## Connect the archive

The archive reuses the private Blob store and teacher login configured for the gallery. Follow the one-time environment setup in `GALLERY_SETUP.md` (`BLOB_READ_WRITE_TOKEN`, `GALLERY_ADMIN_PASSWORD`, and `GALLERY_SESSION_SECRET`), then deploy this project as a Vercel app so the `/api` functions run.

1. Open `/admin-results.html` and sign in.
2. Choose `../tutelage-private-results/results.pending.json` and import it. This replaces the stored result set and resets approvals to pending.
3. Review the source audit report, potential duplicates, student name and marks.
4. Confirm you have publication permission for an individual result, select **Approved**, check the publication confirmation, and save. Choose **Hidden** to keep a record private.
5. Open `/results` to review only approved records.

The approval checkbox is an administrator attestation; it does not obtain consent. Keep the actual permission records with the school. Avoid uploading the pending JSON to any public hosting or committing it to source control.

## Source mapping

| Workbook | Academic year |
| --- | --- |
| `2013_X_XII.xlsx` | 2013–14 |
| `2018.xlsx` | 2017–18 |
| `2019.xlsx` | 2018–19 |
| `2020.xlsx` | 2019–20 |
| `2021.xlsx` | 2020–21 |
| `2022.xlsx` | 2021–22 |
| `2023.xlsx` | 2022–23 |
| `2023-24.xlsx` | 2023–24 |
| `2024_25.xlsx` | 2024–25 |
| `2025-26.xlsx` | 2025–26 |
