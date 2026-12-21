"""Build the US institution and faculty snapshots from reviewed local files."""
import csv
import hashlib
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

from bs4 import BeautifulSoup

cache = Path(sys.argv[1])
manifest = json.loads(Path('tools/us-sources.json').read_text())
review = date.fromisoformat(manifest['checked'])
destination = Path(sys.argv[2])
destination.mkdir(exist_ok=True)


def source(key):
    raw = (cache / key).read_bytes()
    if hashlib.sha256(raw).hexdigest() != manifest['files'][key]['sha256']:
        raise ValueError(f'Unreviewed input {key}')
    return raw


def records(key):
    with zipfile.ZipFile(io.BytesIO(source(key))) as archive:
        data = archive.read(archive.namelist()[0])
        try:
            text = data.decode('utf-8-sig')
        except UnicodeDecodeError:
            text = data.removeprefix(b'\xef\xbb\xbf').decode('cp1252')
        yield from csv.DictReader(io.StringIO(text))


def labels():
    with zipfile.ZipFile(io.BytesIO(source('C2024_A_Dict.zip'))) as outer:
        book = zipfile.ZipFile(io.BytesIO(outer.read(outer.namelist()[0])))
    strings = [''.join(x.itertext()) for x in ElementTree.fromstring(book.read('xl/sharedStrings.xml'))]
    sheet = ElementTree.fromstring(book.read('xl/worksheets/sheet4.xml'))
    for row in sheet.findall('.//{*}row'):
        values = [strings[int(c.findtext('{*}v'))] if c.get('t') == 's' else c.findtext('{*}v')
                  for c in row.findall('{*}c')]
        if values[1] == 'CIPCODE':
            yield values[2], values[3]


research = {r['UNITID'] for r in records('xIC2024.zip') if r['LEVEL17'] == '1'}
schools = {}
for row in records('xHD2024.zip'):
    uid = row['UNITID']
    if uid not in research or int(row['FIPS']) > 56 or any(row[k] != '1' for k in ('GROFFER','CYACTIVE','DEGGRANT')):
        continue
    website = row['WEBADDR'].strip()
    host = urlsplit(website if '://' in website else 'https://'+website).hostname.removeprefix('www.')
    if not re.fullmatch(r'[a-z0-9.-]+\.[a-z]+', host):
        raise ValueError(host)
    schools[uid] = dict(id=uid, name=row['INSTNM'].strip(), city=row['CITY'].strip(),
                        state=row['STABBR'], host=host, fields=[], faculty2023=None)

if len(schools) != 891:
    raise ValueError('Unexpected research institution count')
for row in records('S2023_IS.zip'):
    if row['UNITID'] in schools and row['SISCAT'].strip() == '100' and row['HRTOTLT'].strip():
        schools[row['UNITID']]['faculty2023'] = int(row['HRTOTLT'])

fields = dict(labels())
for row in records('C2024_A.zip'):
    code = row['CIPCODE']
    if (row['UNITID'] in schools and row['MAJORNUM'] == '1' and row['AWLEVEL'] == '17'
            and len(code) == 7 and code != '99.0000' and int(row['CTOTALT'] or 0) > 0):
        schools[row['UNITID']]['fields'].append(fields[code])

def text(element):
    return ' '.join(element.get_text(' ', strip=True).split())


def parsed(value):
    for fmt in ('%m/%d/%Y','%m/%d/%y'):
        try:
            return datetime.strptime(value,fmt).date()
        except ValueError:
            continue
    return None


def people(key, meta):
    page = BeautifulSoup(source(key).decode('utf8'), 'html.parser')
    if key.startswith('mem'):
        if 'Only Full graduate faculty members may chair doctoral committees' not in text(page):
            return
        for tag in page.select('main p'):
            heading = tag.find_previous(['h2','h3','h4'])
            line = text(tag)
            if not heading or text(heading).upper() != 'FULL MEMBERS':
                continue
            match = re.fullmatch(r'([^,]+),[^\[\]]*\[(\d{4})\]', line)
            if match and int(match[2]) > review.year and 'emerit' not in line.lower():
                yield re.sub(r' \(\d{4}\)$', '', match[1]), meta['field'], match[2]+'-01-01'
        return
    for tr in page.select('tr'):
        cells = [text(td) for td in tr.select('td')]
        if not cells:
            continue
        expiry = ''
        if key == 'mines':
            name, field, _, role = cells
            if role != 'Full Graduate Faculty':
                continue
        elif key == 'mtsu':
            name, start, end, _, _, role, field = cells
            if role != 'Full' or not parsed(start) or not parsed(end):
                continue
            expiry = parsed(end).isoformat()
            if not parsed(start) <= review < date.fromisoformat(expiry):
                continue
        elif key == 'coastal':
            college, dept, name, role, start = cells
            if role != 'Full Member' or not parsed(start) or parsed(start) > review:
                continue
            field = college+' / '+dept
        else:
            raise ValueError(key)
        last, sep, first = name.partition(', ')
        if sep and first and last and field:
            yield first.replace(', ', ' ')+' '+last, field, expiry


groups = defaultdict(lambda: defaultdict(set))
for key, meta in manifest['files'].items():
    if 'unit' in meta:
        for name, field, expiry in people(key, meta):
            if '@' not in name and len(name.split()) >= 2:
                groups[meta['unit']][name.casefold()].add((name,field,expiry,meta['url']))
profiles = []
for uid, group in sorted(groups.items()):
    for _, entries in sorted(group.items()):
        if len(entries) == 1:
            name, field, expiry, url = next(iter(entries))
            profiles.append(dict(id=uid,name=name,field=field,expiry=expiry,source=url,checked=manifest['checked']))

for filename, data in [('us-schools',sorted(schools.values(),key=lambda s:s['name'])),('us-people',profiles)]:
    with (destination/(filename+'.json')).open('w') as out:
        out.write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False) for r in data)+'\n]\n')
