"""Revisit school catalogs using a bounded frontier per hierarchy level."""
import argparse, collections, json, re, runpy
from urllib.parse import urlsplit

campus=runpy.run_path('tools/campus-map.py')
d,h,w=campus['d'],campus['h'],campus['w']
manifest=w/'academic-paths.json'

def classify_link(unit,parent,url,label):
    if not h['allowed'](unit,url) or urlsplit(url).query:return
    label=re.sub(r'^(?:learn (?:more )?about|explore|visit) (?:the )?', '',label,flags=re.I)
    if len(label)>100:return
    if parent=='root' and re.match(r'^(?:School|College|Faculty) of [A-Z]',label):
        return 'school',label
    if parent=='school' and re.fullmatch(r'(?:academic )?(?:departments(?: (?:and|&) programs)?|academic units|programs and departments)',label,re.I):
        return 'catalog',label
    if parent in ('school','catalog') and campus['classify'](unit,url,label) in [('department',3),('department',4)]:
        return 'department',label
    if parent=='department' and re.fullmatch(r'(?:our |core |meet our |department )?(?:faculty(?: directory| members| and staff)?|people|professors)',label,re.I):
        return 'directory',label

def main():
    args=argparse.ArgumentParser()
    args.add_argument('--fetch',action='store_true')
    args.add_argument('--units',nargs='+')
    args.add_argument('--limit',type=int,default=3)
    opts=args.parse_args()
    if not 1<=opts.limit<=10:args.error('Use a limit from 1 to 10')
    paths=json.loads(manifest.read_text()) if manifest.exists() else {}
    roots=collections.defaultdict(set)
    for path in w.glob('campus-wave-*.json'):
        for unit,rows in json.loads(path.read_text()).items():
            if opts.units and unit not in opts.units:continue
            if campus['hosts'][h['schools'][unit]['host']]!=1:continue
            for url,_ in rows:
                if re.search(r'(?:^https://[^/]+/?$|/(?:academics|schools|colleges|schools-and-colleges|colleges-and-schools)/?$)',url):
                    if d['key'](unit,url).exists():roots[unit].add(url)
    for unit,urls in roots.items():
        for url in sorted(urls):
            paths.setdefault(unit,{}).setdefault(url,dict(kind='root',parent=None,label='Academics'))
    for level,parents in [('school',{'root'}),('catalog',{'school'}),('department',{'school','catalog'}),('directory',{'department'})]:
        queue={}
        for unit in sorted(roots):
            pages=paths[unit]
            for source,item in list(pages.items()):
                if item['kind'] not in parents:continue
                for _,url,label in d['links']({unit:[(source,'')]}):
                    if source==url or url in pages:continue
                    result=classify_link(unit,item['kind'],url,label)
                    if not result or result[0]!=level:continue
                    pages[url]=dict(kind=level,label=result[1],parent=source)
            pending=[]
            for url,item in pages.items():
                path=d['key'](unit,url)
                if item['kind']==level and not path.exists() and not path.with_suffix('.attempt').exists():
                    pending.append((url,''))
            if pending:queue[unit]=pending[:opts.limit]
        if opts.fetch and queue:h['fetch'](opts.limit,queue)
        print(level,sum(map(len,queue.values())),'queued',flush=True)
    for unit,pages in paths.items():
        for url,item in pages.items():
            path=d['key'](unit,url)
            item['status']='saved' if path.exists() else 'failed' if path.with_suffix('.attempt').exists() else 'pending'
            if path.exists():item['fetched']=path.stat().st_mtime
    tmp=manifest.with_suffix('.tmp')
    tmp.write_text(json.dumps(paths))
    tmp.replace(manifest)

if __name__=='__main__':main()
