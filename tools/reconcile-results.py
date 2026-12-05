"""Create a privacy-safe source-to-public row-count reconciliation."""
from collections import Counter, defaultdict
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r'C:\Users\ASUS\Downloads')
PUBLIC_FILE = ROOT / 'assets' / 'data' / 'results.json'
OUTPUT_FILE = ROOT / 'assets' / 'data' / 'results-import-reconciliation.json'

spec = spec_from_file_location('results_importer', ROOT / 'tools' / 'import-results.py')
importer = module_from_spec(spec)
sys.argv = [str(ROOT / 'tools' / 'import-results.py')]
spec.loader.exec_module(importer)
importer.SOURCE_DIR = SOURCE_DIR

public = json.loads(PUBLIC_FILE.read_text(encoding='utf-8')).get('records', [])
public_counts = Counter((row['academicYear'], row['board'], row['class']) for row in public)
source_groups = defaultdict(lambda: {'sourceCandidateRows': 0, 'validNamedRecords': 0, 'reviewRows': 0, 'worksheets': []})
files = []

for filename, academic_year in importer.YEAR_MAP.items():
    _, sheets = importer.normalize_workbook(filename)
    file_entry = {'workbook': filename, 'academicYear': academic_year, 'worksheets': []}
    for sheet in sheets:
        imported = sheet['importedRows']
        candidate = sheet['sourceCandidateRows'] or 0
        reviewed = len(sheet['excludedRows'])
        entry = {
            'worksheet': sheet['worksheet'],
            'board': sheet.get('board'),
            'class': sheet.get('class'),
            'sourceNonEmptyRows': sheet['sourceNonEmptyRows'],
            'candidateRows': sheet['sourceCandidateRows'],
            'validNamedRecords': imported,
            'reviewRows': reviewed,
            'status': sheet['status'],
        }
        file_entry['worksheets'].append(entry)
        group_key = (academic_year, sheet.get('board'), sheet.get('class'))
        if sheet.get('board') and sheet.get('class'):
            group = source_groups[group_key]
            group['sourceCandidateRows'] += candidate
            group['validNamedRecords'] += imported
            group['reviewRows'] += reviewed
            group['worksheets'].append(sheet['worksheet'])
    files.append(file_entry)

groups = []
for (year, board, grade), counts in sorted(source_groups.items()):
    displayed = public_counts[(year, board, grade)]
    groups.append({
        'academicYear': year,
        'board': board,
        'class': grade,
        **counts,
        'displayedRecords': displayed,
        'reconciled': counts['validNamedRecords'] == displayed,
    })

source_valid = sum(group['validNamedRecords'] for group in groups)
displayed_total = len(public)
if source_valid != displayed_total or any(not group['reconciled'] for group in groups):
    raise SystemExit('Reconciliation failed; public results do not match the source workbook records.')

report = {
    'workbooksInspected': len(files),
    'validSourceRecords': source_valid,
    'displayedPublicRecords': displayed_total,
    'withheldNameReviewRows': sum(group['reviewRows'] for group in groups),
    'groups': groups,
    'files': files,
    'privacy': 'Counts and workbook structure only; no student names, marks, or identifiers.',
}
OUTPUT_FILE.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(f'Reconciled {source_valid} valid source records to {displayed_total} public records across {len(files)} workbooks.')
print(f'Privacy-safe report: {OUTPUT_FILE}')
