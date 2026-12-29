"""Resolve generic appointment labels from explicit, corroborated profile headings."""
import datetime, gzip, json, re, runpy, sys
from lxml.etree import ParserError

d=runpy.run_path('tools/discover-departments.py')
h=d['h']
generic={'research','university faculty','faculty','instruction','teaching'}
target=h['root']/'us-departments.json.gz'

def subject(doc,name,role):
    titles=doc.xpath('//h1')
    if len(titles)!=1 or h['norm'](titles[0].text_content())!=h['norm'](name):return
    first=doc.xpath('//h1/following::*[1]')
    if not first:return
    lines=[h['clean'](s) for s in first[0].itertext() if h['clean'](s)]
    if not lines or lines[0]!=role or h['invalid'].search(' '.join(lines)):return
    fields=set()
    for heading in doc.xpath('//h2|//h3'):
        if h['clean'](heading.text_content()).lower() not in ('research concentration','research area','research field'):continue
        el=heading.getnext()
        if el is None or el.tag!='p':continue
        text=h['clean'](el.text_content())
        if re.fullmatch('[A-Z][A-Za-z &-]{3,75}',text) and text.lower() not in generic:fields.add(text)
    if len(fields)==1:return fields.pop()

def enrich(rows):
    for row in rows:
        unit,name,role,field,source,profile,checked=row
        if field.lower() not in generic or not profile or not h['allowed'](unit,profile):continue
        path=d['key'](unit,profile)
        if not path.exists() or not path.with_suffix('.json').exists():continue
        if json.loads(path.with_suffix('.json').read_text())[0]!=profile:continue
        try:value=subject(h['parse'](path),name,role)
        except (ValueError,ParserError):continue
        if value:
            row[3]=value
            row[4]=profile
            row[6]=min(checked,datetime.datetime.fromtimestamp(path.stat().st_mtime,datetime.timezone.utc).date().isoformat())

if __name__=='__main__':
    rows=json.load(gzip.open(target))
    if '--fetch' in sys.argv:
        tasks={}
        for unit,name,role,field,source,profile,checked in rows:
            if profile and field.lower() in generic and not d['key'](unit,profile).with_suffix('.attempt').exists():
                tasks.setdefault(unit,[]).append((profile,name))
        h['fetch'](3,tasks)
    enrich(rows)
    print('Remaining generic fields',sum(row[3].lower() in generic for row in rows))
    if '--snapshot' in sys.argv:
        tmp=target.with_suffix('.tmp')
        tmp.write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False).encode(),mtime=0))
        tmp.replace(target)
