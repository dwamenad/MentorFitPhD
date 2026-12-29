"""Breadth-first campus discovery from cached links, then two bounded live passes."""
import collections, hashlib, json, re, runpy, sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

h=runpy.run_path('tools/enrich-us.py')
work=h['work']
def key(unit,url):
    return work/unit/hashlib.sha256(url.encode()).hexdigest()

def priority(url,label):
    if not re.search(r'faculty|professors|people|departments|directory|[?&]page=',url+' '+label,re.I):
        return
    parts=urlsplit(url)
    if parts.query and not re.fullmatch(r'(?:page|paged|p)=\d{1,3}',parts.query):
        return
    path=parts.path.rstrip('/').lower()
    if re.search(r'/(?:people/)?(?:core-|our-|all-|current-|tenure-track-)?(?:faculty|professors|faculty-directory|people|faculty-and-staff|faculty-staff|faculty-members|faculty-list|faculty-profiles|faculty-research)(?:/index)?(?:\.html?|\.php|\.aspx)?$',path):
        return 0
    if re.fullmatch(r'(?:meet (?:our )?|our |department |core |all )?(?:faculty|faculty members|faculty directory|professors|people|faculty and staff)',label,re.I):
        return 1
    if re.search(r'/(?:academic-)?(?:departments|departments-and-programs|schools-and-departments|directory)(/index)?(\.html?)?$',path):
        return 2

def links(previous):
    if not previous:
        for unit,_,_,items in h['pages']():
            if isinstance(items,dict):
                for url,label in items.items():
                    if isinstance(label,str):yield unit,url,label
        previous=json.loads((work/'departments.json').read_text())
    for unit,rows in previous.items():
        for url,_ in rows:
            p=key(unit,url)
            if not p.exists():continue
            try:
                for a in h['parse'](p).xpath('//a[@href]'):
                    yield unit,urljoin(url,a.get('href')).split('#')[0],h['clean'](a.text_content())
            except (ParserError,ValueError,TypeError):continue

def discover(previous):
    pool=collections.defaultdict(dict)
    prior={url for rows in (previous or {}).values() for url,_ in rows}
    hosts=collections.Counter(s['host'] for s in h['schools'].values())
    for u,url,label in links(previous):
        if url in prior:continue
        if hosts[h['schools'][u]['host']]!=1:continue
        try:rank=priority(url,label)
        except ValueError:continue
        if rank is None or not h['allowed'](u,url):continue
        p=key(u,url)
        if p.exists() or p.with_suffix('.attempt').exists():continue
        pool[u][url]=min(rank,pool[u].get(url,3))
    return {u:[[url,''] for url in sorted(rows,key=lambda x:(rows[x],len(x),x))[:6]] for u,rows in pool.items()}

if __name__=='__main__':
    previous=None
    for i in range(2):
        path=work/f'campus-wave-{i}.json'
        tasks=discover(previous)
        if not tasks:break
        if path.exists():raise SystemExit('Archive existing wave before replacing it')
        path.write_text(json.dumps(tasks))
        print(i,len(tasks),sum(map(len,tasks.values())),flush=True)
        if '--fetch' not in sys.argv:break
        h['fetch'](6,tasks)
        previous=tasks
