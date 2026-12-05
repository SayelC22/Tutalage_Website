"""Create the public, identifier-free dataset after explicit publication approval."""
from pathlib import Path
import argparse
import json

ROOT = Path(__file__).resolve().parents[1]
PRIVATE_SOURCE = ROOT.parent / 'tutelage-private-results' / 'results.pending.json'
PUBLIC_TARGET = ROOT / 'assets' / 'data' / 'results.json'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--confirm-all-records-approved', action='store_true', help='Confirm the site owner has approved every imported name and result for public display.')
    args = parser.parse_args()
    if not args.confirm_all_records_approved:
        parser.error('Pass --confirm-all-records-approved only after the records have been approved for publication.')
    source = json.loads(PRIVATE_SOURCE.read_text(encoding='utf-8'))
    records = source.get('records')
    if not isinstance(records, list) or not records:
        raise SystemExit('No normalized source records were found.')
    public_records = []
    withheld_numeric_names = 0
    for row in records:
        if str(row.get('studentName', '')).strip().isdecimal():
            withheld_numeric_names += 1
            continue
        if not row.get('studentName') or row.get('board') not in {'CBSE', 'ICSE', 'ISC'} or row.get('class') not in {'Class X', 'Class XII'}:
            raise SystemExit('A record is missing a student name, board, or supported class; resolve the source audit first.')
        public_records.append({
            'studentName': row['studentName'], 'board': row['board'], 'class': row['class'],
            'academicYear': row['academicYear'], 'yearKey': row['yearKey'],
            'subjects': [{'subject': item['subject'], 'value': item['value'], 'outOf': item.get('outOf')} for item in row.get('subjects', [])],
            'summaryValues': [{
                'label': item['label'], 'value': item['value'], 'metricType': item.get('metricType', 'unverified'),
                'verifiedForRanking': item.get('verifiedForRanking') is True,
                'performanceScale': item.get('performanceScale')
            } for item in row.get('summaryValues', [])],
            'approvalStatus': 'approved'
        })
    payload = {'version': 1, 'records': public_records}
    PUBLIC_TARGET.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_TARGET.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'Published {len(public_records)} approved result rows to {PUBLIC_TARGET}')
    if withheld_numeric_names:
        print(f'Withheld {withheld_numeric_names} rows whose name cell contains only digits; correct these at the source before republishing.')
    print('The public file contains names, academic groupings, marks and source summary values only; source identifiers and worksheet provenance are omitted.')

if __name__ == '__main__':
    main()
