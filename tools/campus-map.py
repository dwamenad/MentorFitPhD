"""Bounded program and department traversal. No evaluation data."""
import json,runpy,re,collections,sys
from urllib.parse import urljoin,urlsplit
from lxml.etree import ParserError
d=runpy.run_path('tools/discover-departments.py')
h,w=d['h'],d['work']
schools=h['schools']
hosts=collections.Counter(s['host'] for s in schools.values())
fields={u:{' '.join(h['norm'](s.split(',')[0])) for s in v['fields']} for u,v in schools.items()}

def classify(u,url,label):
    if not h['allowed'](u,url) or len(label)>95:return
    rank=d['priority'](url,label)
    if rank is not None:return ('directory' if rank<2 else 'catalog',rank)
    if '?' in url:return
    if re.fullmatch(r'(academic )?(departments and programs|academic units|departments & programs|areas of study|schools and departments|degree programs|all majors|departments|academics)',label,re.I):return 'catalog',2
    if re.match(r"^(School|College) of [A-Z]",label):return "school",3
    field=' '.join(h['norm'](re.sub(r'^(department|school|college) of ','',label,flags=re.I)))
    if len(field)>4 and field in fields[u]:return 'department',3
    if re.match('^Department of [A-Z]',label):return 'department',4

def walk():
    graph={u:{} for u in schools}
    previous=collections.defaultdict(dict)
    for path in sorted(w.glob('campus-wave-*.json')):
        if 'map-' in path.name:continue
        for u,rows in json.loads(path.read_text()).items():previous[u].update(rows)
    seen={(u,url) for u,urls in previous.items() for url in urls}
    for i in range(3):
        queue={}
        for u,urls in previous.items():
            if hosts[schools[u]['host']]!=1:continue
            pool={}
            for src in urls:
                p=d['key'](u,src)
                if not p.exists():continue
                try:
                    for a in h['parse'](p).xpath('//a[@href]'):
                        url=urljoin(src,a.get('href')).split('#')[0]
                        label=h['clean'](a.text_content())
                        kind=classify(u,url,label)
                        if not kind:continue
                        graph[u].setdefault(url,dict(parent=src,label=label,kind=kind[0]))
                        key=d['key'](u,url)
                        if (u,url) not in seen and not key.exists() and not key.with_suffix('.attempt').exists():
                            pool[url]=kind[1]
                except (ValueError,ParserError,TypeError):continue
            if pool:queue[u]=[[url,''] for url in sorted(pool,key=lambda x:(pool[x],len(x),x))[:3]]
        path=w/f'campus-wave-map-{i}.json'
        if path.exists():queue=json.loads(path.read_text())
        elif '--fetch' in sys.argv:
            path.write_text(json.dumps(queue))
            print(i,len(queue),sum(map(len,queue.values())),flush=True)
            h['fetch'](3,queue)
        else:break
        seen.update((u,url) for u,rows in queue.items() for url,_ in rows)
        previous={u:dict(rows) for u,rows in queue.items()}
    for u,links in graph.items():
        for url,item in links.items():
            key=d['key'](u,url)
            item['status']='saved' if key.exists() else 'failed' if key.with_suffix('.attempt').exists() else 'unresolved' if (u,url) in seen else 'pending'
            if key.exists():item['fetched']=key.stat().st_mtime
    (w/'campus-map.json').write_text(json.dumps(graph))
if __name__=='__main__':walk()
