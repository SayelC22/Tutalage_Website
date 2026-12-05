"""Read the supplied Excel workbooks and create a privacy-safe pending import.

Uses the XLSX Open XML format with Python's standard library, so the source
workbooks remain unchanged and no spreadsheet package is required.
"""
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from datetime import datetime, timedelta
import hashlib
import json
import re
import sys

SOURCE_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(r'C:\Users\ASUS\Downloads')
OUTPUT_DIR = Path(__file__).resolve().parents[2] / 'tutelage-private-results'
OUTPUT_FILE = OUTPUT_DIR / 'results.pending.json'
REPORT_FILE = OUTPUT_DIR / 'results-import-report.json'
YEAR_MAP = {
    '2013_X_XII.xlsx': '2013–14', '2018.xlsx': '2017–18', '2019.xlsx': '2018–19',
    '2020.xlsx': '2019–20', '2021.xlsx': '2020–21', '2022.xlsx': '2021–22',
    '2023.xlsx': '2022–23', '2023-24.xlsx': '2023–24', '2024_25.xlsx': '2024–25',
    '2025-26.xlsx': '2025–26'
}
YEAR_KEYS = {filename: label.replace('–', '-') for filename, label in YEAR_MAP.items()}
MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
NS = {'m': MAIN_NS}

def col_number(ref):
    letters = re.match(r'[A-Z]+', ref or '')
    number = 0
    for char in letters.group(0) if letters else '': number = number * 26 + ord(char) - 64
    return number - 1

def parse_value(cell, shared):
    kind = cell.attrib.get('t', '')
    value_node = cell.find(f'{{{MAIN_NS}}}v')
    if kind == 'inlineStr': return ''.join(node.text or '' for node in cell.findall(f'.//{{{MAIN_NS}}}t'))
    if value_node is None or value_node.text is None: return ''
    value = value_node.text
    if kind == 's': return shared[int(value)] if value else ''
    if kind in ('str', 'e', 'b'): return value
    try:
        number = float(value)
        return int(number) if number.is_integer() else number
    except ValueError:
        return value

def load_workbook(path):
    with ZipFile(path) as archive:
        workbook = ET.fromstring(archive.read('xl/workbook.xml'))
        relationships = ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))
        targets = {}
        for relation in relationships:
            target = relation.attrib['Target'].lstrip('/')
            if not target.startswith('xl/'): target = 'xl/' + target
            targets[relation.attrib['Id']] = target
        shared = []
        if 'xl/sharedStrings.xml' in archive.namelist():
            shared_root = ET.fromstring(archive.read('xl/sharedStrings.xml'))
            shared = [''.join(node.text or '' for node in item.findall(f'.//{{{MAIN_NS}}}t')) for item in shared_root.findall(f'{{{MAIN_NS}}}si')]
        sheets = []
        for sheet in workbook.findall('m:sheets/m:sheet', NS):
            relation_id = sheet.attrib[f'{{{REL_NS}}}id']
            root = ET.fromstring(archive.read(targets[relation_id]))
            rows = []
            data = root.find('m:sheetData', NS)
            if data is not None:
                for row in data.findall('m:row', NS):
                    cells = []
                    for cell in row.findall('m:c', NS):
                        index = col_number(cell.attrib.get('r', ''))
                        while len(cells) <= index: cells.append('')
                        cells[index] = parse_value(cell, shared)
                    rows.append({'row': int(row.attrib.get('r', '0')), 'cells': cells})
            sheets.append({'name': sheet.attrib['name'], 'rows': rows})
        return sheets

def norm(text): return re.sub(r'[^a-z0-9]+', ' ', str(text or '').lower()).strip()
def has_word(text, word): return re.search(rf'\b{re.escape(word)}\b', text, re.I) is not None
def header_role(value):
    key = norm(value)
    if key in ('name', 'student name', 'name of student', 'candidate name'): return 'name'
    if 'dob' in key or 'date of birth' in key or 'birth date' in key: return 'private'
    if key in ('id', 'identifier', 'id no', 'ad id', 'admission id', 'admission no') or any(term in key for term in ('roll', 'admit', 'school no', 'centre no', 'center no', 'unique id', 'index no', 'serial', 'sl no')): return 'private'
    if 'school' == key or key.startswith('school '): return 'private'
    if key in ('board', 'class', 'class name', 'academic year', 'year'): return 'metadata'
    if key in ('avg', 'average', 'percentage', 'aggregate', 'cgpa', 'total', 'total marks', 'grand total', 'overall marks', 'sc avg', 'science avg', 'science average'): return 'summary'
    return 'subject' if key else 'blank'

def summary_metadata(label):
    key = norm(label)
    if key == 'cgpa': return 'cgpa', True, 'cgpa10'
    if key == 'percentage': return 'percentage', True, 'percentage100'
    if key == 'average': return 'average', True, None
    return 'unverified', False, None

def subject_maximum(label):
    text = str(label or '')
    match = re.search(r'(?:out of|max(?:imum)?\s*)\s*(\d+(?:\.\d+)?)|\(\s*(\d+(?:\.\d+)?)\s*\)', text, re.I)
    if not match: return None
    value = next((group for group in match.groups() if group), None)
    try: return float(value)
    except (TypeError, ValueError): return None

def find_header(sheet):
    for row in sheet['rows']:
        roles = [header_role(v) for v in row['cells']]
        if 'name' in roles and sum(role in ('private', 'overall', 'subject') for role in roles) >= 2:
            return row, roles
    return None, []

def classify(sheet_name, metadata):
    context = f'{sheet_name} {metadata}'
    if has_word(context, 'ISC'): board = 'ISC'
    elif has_word(context, 'ICSE'): board = 'ICSE'
    elif has_word(context, 'CBSE'): board = 'CBSE'
    else: board = None
    if has_word(context, 'XII') or re.search(r'\b12(?:th)?\b', context, re.I): grade = 'Class XII'
    elif re.search(r'\bX\b|\b10(?:th)?\b', context, re.I): grade = 'Class X'
    else: grade = None
    if board == 'ICSE' and grade is None: grade = 'Class X'
    if board == 'ISC' and grade is None: grade = 'Class XII'
    return board, grade

def normalize_workbook(filename):
    source_year = YEAR_MAP[filename]
    normalized, sheet_reports = [], []
    for sheet in load_workbook(SOURCE_DIR / filename):
        rows = sheet['rows']
        header, roles = find_header(sheet)
        if not rows:
            sheet_reports.append({'worksheet': sheet['name'], 'sourceNonEmptyRows': 0, 'headerRow': None, 'sourceCandidateRows': 0, 'importedRows': 0, 'excludedRows': [], 'status': 'empty worksheet'})
            continue
        if not header:
            sheet_reports.append({'worksheet': sheet['name'], 'sourceNonEmptyRows': sum(bool(any(str(v).strip() for v in r['cells'])) for r in rows), 'headerRow': None, 'sourceCandidateRows': None, 'importedRows': 0, 'excludedRows': [], 'status': 'needs manual header mapping'})
            continue
        name_index = roles.index('name')
        metadata = ' '.join(str(v) for r in rows if r['row'] < header['row'] for v in r['cells'] if str(v).strip())
        board, grade = classify(sheet['name'], metadata)
        records_in_sheet, excluded = 0, []
        for row in rows:
            if row['row'] <= header['row'] or not any(str(v).strip() for v in row['cells']): continue
            cells = row['cells']
            name = str(cells[name_index]).strip() if name_index < len(cells) else ''
            nonempty_count = sum(1 for v in cells if str(v).strip())
            if not name:
                excluded.append({'sourceRow': row['row'], 'reason': 'Student name is blank; retained in audit count only.'})
                continue
            if name.isdecimal():
                excluded.append({'sourceRow': row['row'], 'reason': 'Name cell contains only digits; withheld pending source correction.'})
                continue
            if board is None or grade is None:
                excluded.append({'sourceRow': row['row'], 'reason': 'Board or class could not be determined from worksheet metadata.'})
                continue
            subjects, summaries = [], []
            for index, role in enumerate(roles):
                if index == name_index or index >= len(cells) or not str(cells[index]).strip(): continue
                value = cells[index]
                label = str(header['cells'][index]).strip() if index < len(header['cells']) else ''
                if role == 'subject': subjects.append({'subject': label, 'value': value, 'outOf': subject_maximum(label)})
                elif role == 'summary':
                    metric_type, verified_for_ranking, performance_scale = summary_metadata(label)
                    summaries.append({'label': label, 'value': value, 'metricType': metric_type,
                                      'verifiedForRanking': verified_for_ranking, 'performanceScale': performance_scale})
            rid_seed = f'{filename}|{sheet["name"]}|{row["row"]}'
            record_id = hashlib.sha256(rid_seed.encode('utf-8')).hexdigest()[:20]
            normalized.append({
                'id': record_id, 'studentName': name, 'board': board, 'class': grade, 'academicYear': source_year,
                'yearKey': YEAR_KEYS[filename],
                'subjects': subjects, 'summaryValues': summaries,
                'source': {'workbook': filename, 'worksheet': sheet['name'], 'row': row['row']},
                'approvalStatus': 'pending', 'consentGranted': False
            })
            records_in_sheet += 1
        sheet_reports.append({'worksheet': sheet['name'], 'sourceNonEmptyRows': sum(bool(any(str(v).strip() for v in r['cells'])) for r in rows), 'headerRow': header['row'], 'sourceCandidateRows': records_in_sheet + len(excluded), 'importedRows': records_in_sheet, 'excludedRows': excluded, 'board': board, 'class': grade, 'status': 'mapped' if not excluded else 'mapped with review items'})
    return normalized, sheet_reports

def main():
    all_records, files_report, global_dupes = [], [], {}
    for filename, year in YEAR_MAP.items():
        path = SOURCE_DIR / filename
        if not path.exists(): raise FileNotFoundError(f'Missing source workbook: {path}')
        records, sheets = normalize_workbook(filename)
        for record in records:
            key = '|'.join([norm(record['studentName']), record['board'], record['class'], year])
            if key in global_dupes:
                record['potentialDuplicateOf'] = global_dupes[key]
            else: global_dupes[key] = record['id']
        all_records.extend(records)
        files_report.append({'workbook': filename, 'academicYear': year, 'sourceSheets': len(sheets), 'importedRecords': len(records), 'worksheets': sheets})
    duplicate_count = sum(1 for record in all_records if record.get('potentialDuplicateOf'))
    report = {
        'generatedAt': datetime.now().astimezone().isoformat(), 'privacy': 'No roll, DOB, admit-card, school, centre, or other identifiers are stored in the normalized dataset.',
        'approvalPolicy': 'All imported records are pending and consentGranted=false. Public API must return approved records only.',
        'workbooksInspected': len(files_report), 'importedRecords': len(all_records), 'potentialDuplicateRecords': duplicate_count,
        'rowsRequiringReview': sum(len(sheet['excludedRows']) for file in files_report for sheet in file['worksheets']),
        'files': files_report
    }
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps({'version': 1, 'records': all_records, 'report': report}, ensure_ascii=False, indent=2), encoding='utf-8')
    REPORT_FILE.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Imported {len(all_records)} pending records from {len(files_report)} workbooks. Potential duplicates: {duplicate_count}.')
    print(f'Private normalized data: {OUTPUT_FILE}')
    print(f'Privacy-safe validation report: {REPORT_FILE}')

if __name__ == '__main__': main()
