"""Recover direct directory links from departmental HTML without overwriting the crawl graph."""
import json, runpy, sys, collections
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

campus=runpy.run_path('tools/campus-map.py')
h,w,key=campus['h'],campus['w'],campus['d']['key']
graph=json.loads((w/'campus-map.json').read_text())
queue=collections.defaultdict(list)
departments=[]
for unit,pages in graph.items():
    if campus['hosts'][h['schools'][unit]['host']]!=1:continue
    for url,item in pages.items():
        if item['kind']!='department' or not h['allowed'](unit,url):continue
        departments.append((unit,url))
        if item['status']=='pending' and not key(unit,url).exists() and not key(unit,url).with_suffix('.attempt').exists():
            queue[unit].append((url,''))
if '--fetch' in sys.argv:
    print(len(queue),'campuses',sum(min(5,len(v)) for v in queue.values()),'department requests',flush=True)
    h['fetch'](5,queue)
import re
edges=set()
updates={}
for unit,url in departments:
    path=key(unit,url)
    if not path.exists():continue
    updates[unit,url]=path.stat().st_mtime
    try:doc=h['parse'](path)
    except (ValueError,ParserError):continue
    base=urlsplit(url)
    prefix=re.sub(r'/(index|home|default)\.[^/]+$','',base.path.rstrip('/'),flags=re.I)
    for link in doc.xpath('//a[@href and not(ancestor::footer)]'):
        label=h['clean'](link.text_content())
        try:
            target=urljoin(url,link.get('href')).split('#')[0]
            parts=urlsplit(target)
        except ValueError:continue
        if not h['allowed'](unit,target) or target==url or parts.query:continue
        if parts.hostname!=base.hostname:continue
        if not prefix and parts.hostname.removeprefix('www.')==h['schools'][unit]['host']:continue
        if not parts.path.startswith(prefix+'/'):continue
        if not re.fullmatch(r'(?:our |meet (?:our |the )?|department |all |core )?(?:people|professors|faculty)(?: (?:and |& )?staff| directory| members| listing| profiles)?',label,re.I):continue
        edges.add((unit,url,target,label))
out={'links':sorted(edges),'saved':[[u,url,t] for (u,url),t in updates.items()]}
(w/'department-links.json').write_text(json.dumps(out))
print(len(updates),'saved departments',len(edges),'edges',len({e[:2] for e in edges}),'departments linked')
if '--directories' in sys.argv:
    targets=collections.defaultdict(dict)
    for unit,dept,target,label in sorted(edges):
        path=key(unit,target)
        if not path.exists() and not path.with_suffix('.attempt').exists():
            targets[unit][target]=''
    h['fetch'](4,{u:list(v.items()) for u,v in targets.items()})
