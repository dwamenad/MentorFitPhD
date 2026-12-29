"""Reach previously unseeded institutions through their listed campus websites."""
from collections import Counter,defaultdict
from urllib.parse import urlsplit
import re,runpy,json
d=runpy.run_path('tools/discover-departments.py')
h,work=d['h'],d['work']

def seeds():
    counts=Counter(s['host'] for s in h['schools'].values())
    for u,s in h['schools'].items():
        host=s['host']
        if counts[host]!=1 or not host.endswith('.edu'):continue
        if any(next((store/u).glob('*.json'),None) for store in (h['cache'],work)):continue
        sites=[host] if host.count('.')>1 else ['www.'+host,host]
        yield u,[['https://'+site+'/',''] for site in sites]

def follow(tasks,seen):
    pool=defaultdict(dict)
    for u,url,label in d['links'](tasks):
        if url in seen or not h['allowed'](u,url):continue
        rank=d['priority'](url,label)
        if rank is None and re.fullmatch(r'(?:academic )?(?:academics|schools (?:&|and) colleges|colleges (?:&|and) schools|departments|departments (?:&|and) programs|areas of study|majors|programs|academic divisions)',label,re.I):
            rank=3
        if rank is None:continue
        pool[u][url]=rank
    return {u:[[url,''] for url in sorted(rows,key=lambda x:(rows[x],len(x),x))[:4]] for u,rows in pool.items()}

if __name__=='__main__':
    tasks=dict(seeds())
    seen=set()
    for n in range(3):
        if not tasks:break
        path=work/f'campus-wave-seed-{n}.json'
        if path.exists():raise SystemExit('Existing seed queue, archive before starting another campaign')
        path.write_text(json.dumps(tasks))
        print(n,len(tasks),sum(map(len,tasks.values())),flush=True)
        h['fetch'](4,tasks)
        seen.update(url for rows in tasks.values() for url,_ in rows)
        tasks=follow(tasks,seen)
