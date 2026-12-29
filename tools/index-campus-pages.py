"""Identify candidate directory pages by content even under nonstandard URLs."""
import json, re, runpy
from pathlib import Path
h=runpy.run_path('tools/enrich-us.py')
work=h['work']
def candidates():
    for unit,url,path,_ in h['pages']():
        yield unit,url,path
    for meta in sorted(work.glob('[0-9]*/*.json')):
        unit=meta.parent.name
        path=meta.with_suffix('')
        if not path.exists() or unit not in h['schools']:continue
        url,label=json.loads(meta.read_text())
        if label!='sitemap' and h['allowed'](unit,url):yield unit,url,path

def index():
    seen=set()
    for unit,url,path in candidates():
        if (unit,url) in seen:continue
        if re.search(r'/publications|/courses|/staff-only|/obituaries|/commencement|/retired|/past-|/emerit',url,re.I):continue
        data=path.read_bytes()
        if data.count(b'Professor')<4 or data.count(b'href=')<4:continue
        seen.add((unit,url))
        yield [unit,url,str(path)]

if __name__=='__main__':
    records=list(index())
    (work/'campus-content.json').write_text(json.dumps(records))
    print(len(records),len({r[0] for r in records}))
