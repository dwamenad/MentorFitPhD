"""Recover public academic units and directories from campus links, independent of evaluation."""
import collections,json,re,runpy,sys,time
from urllib.parse import urlsplit,urljoin
from pathlib import Path
d=runpy.run_path('tools/resolve-department-gaps.py')
h,w,key=d['h'],d['w'],d['key']
fields='''anthropology archaeology architecture astronomy biochemistry biology biophysics chemistry classics communication economics education engineering english finance geography geology history linguistics mathematics microbiology neuroscience nursing philosophy physics psychology sociology statistics zoology music ecology management accounting marketing nutrition pharmacology physiology religion literature journalism'''.split()+'''political science|computer science|data science|social work|public health|environmental science|psychological sciences|biological sciences|chemical engineering|mechanical engineering|civil engineering|electrical engineering|biomedical engineering|materials science|public policy|criminal justice|art history|gender studies|urban planning|public administration|cognitive science|applied mathematics|earth sciences|international relations|international studies|modern languages|comparative literature|environmental studies|cell biology|molecular biology|biomedical sciences|educational psychology|special education|atmospheric sciences|health sciences'''.split('|')
# Canonical phrases come from the national program fields and campus department labels.
schools=h['schools']
labels={s.lower():s for school in schools.values() for s in school['fields'] if len(s)<55}
for pages in json.loads((w/'campus-map.json').read_text()).values():
 for item in pages.values():
  if item['kind']=='department':
   title=re.sub(r'^(?:School|Department|College) of ','',item['label'],flags=re.I)
   if len(title)<60:labels[title.lower()]=title
for f in fields:
 if len(f)>=5:labels.setdefault(f,f.title())
labels={s:k for s,k in labels.items() if len(s)>3 and not re.search(r'faculty|directory|program|department|school|college|undergraduate|other|general$|admission|staff|campus|overview|research$|student|career|university|office|^science$|^studies$|^public$|^health$|^academic|^design$',s)}
def classify(url,title):
 path=urlsplit(url).path.lower()
 if re.search('intranet|student|login|alumni|emerit|retired|adjunct|former|visiting|award|past-faculty|news|resources|employment|support|portal|vacanc|opportunities|openings',url+' '+title,re.I):return
 if re.search(r'/(?:faculty(?:-and-staff|-staff|-directory|-members|-profiles)?|people|professors|directory)(?:/index)?(?:\.html?|\.php|\.aspx)?/?$',path) and re.search('faculty|people|directory|professors',title,re.I):return 'directory'
 label=re.sub(r'^(?:the )?(?:school|department|division|college) of ','',title.lower())
 if label in labels and not re.search('degree|/major|catalog|/program|/minor|/course',url,re.I):return labels[label]
def scan():
 observed={}
 paths=[(w/u,False) for u in schools]+[(h['cache']/u,True) for u in schools]
 for folder,old in paths:
  u=folder.name
  if d['hosts'][schools[u]['host']]!=1:continue
  for meta in folder.glob('*.json'):
   try:
    base,links=json.loads(meta.read_bytes())[:2]
    if not isinstance(base,str) or not h['allowed'](u,base):continue
    if isinstance(links,dict):pairs=links.items()
    elif not old:
     path=meta.with_suffix('')
     if not path.exists():continue
     data=path.read_bytes()
     if not re.search(b'faculty|academic|department|directory|people',data,re.I):continue
     if not re.search('faculty|people|directory|department|school|academic|college|program|about|catalog',base,re.I) and urlsplit(base).path.count('/')>2:continue
     doc=h['parse'](path)
     pairs=((a.get('href'),h['clean'](a.text_content())) for a in doc.xpath('//a[@href]'))
    else:continue
    for raw,title in pairs:
     if not isinstance(title,str) or not 2<len(title)<75 or raw.startswith(('#','mailto:','tel:')):continue
     if title.lower() not in labels and not re.search('faculty|people|department|professors|directory|school of',title,re.I):continue
     url=urljoin(base,raw).split('#')[0]
     if '?' in url or url==base or not h['allowed'](u,url):continue
     kind=classify(url,title)
     if kind:observed[u,url]=(kind,base)
   except (ValueError,OSError,TypeError,AttributeError,IndexError):continue
 (w/'observed-academic.json').write_text(json.dumps([[*k,*v] for k,v in observed.items()]))
 print(len(observed),'observed links')
if __name__=='__main__' and '--scan' in sys.argv:scan()

def deferred_urls(log,now):
    # Robots failures may not create .attempt files. Do not let them monopolize
    # a campus budget or retry them on every round of a single refresh.
    deferred=set()
    if log.exists():
        with log.open() as stream:
            for line in stream:
                stamp,u,url,status=json.loads(line)
                if stamp>=now-86400 and status not in ('saved','cached','limit'):
                    deferred.add((u,url))
    return deferred

def expand(fetch=False):
    deferred=deferred_urls(w/'fetch-outcomes.jsonl',time.time()) if fetch else set()
    observed=json.loads((w/'observed-academic.json').read_text())
    subsites=w/'campus-subsites.json'
    if subsites.exists():
        observed.extend([u,url,label,base] for u,url,base,label in json.loads(subsites.read_text()))
    graph=collections.defaultdict(dict)
    tasks=collections.defaultdict(dict)
    for u,url,label,base in observed:
        if not d['safe'](u,url):continue
        host=urlsplit(url).hostname.removeprefix('www.')
        path=urlsplit(url).path.rstrip('/')
        if re.search(r'/about/history|/administration/|/hr/|/certificates?|/campus-life|/athletics|/alumni|/admissions|/policies|/careers|/employees|/services|/library|/intranet|/police|/portal|/graduate/|/jobs',url,re.I):continue
        if label.lower() in ('administration','public safety','information technology','admissions','financial aid','business','research','support','international','library','contact','publications','facilities','resources'):continue
        dedicated=host!=schools[u]['host'].removeprefix('www.') and host.split('.')[0] not in ('catalog','bulletin','news','events','admissions','apply','directory','registrar','library','grad','courses','calendar','giving')
        directory=label=='directory'
        if not (dedicated or '/departments/' in path or '/department/' in path):continue
        if not directory and not (not path or '/department' in path):continue
        if not path and not dedicated:continue
        if not directory and not path and not set(h['norm'](label)).intersection(host.replace('.',' ').split()) and len(host.split('.')[0])<3:continue
        graph[u][url]=dict(kind='directory' if directory else 'department',parent=base,label='Faculty' if directory else label,status='pending')
        p=key(u,d['resolve'](u,url))
        if (u,url) in deferred or p.exists() or p.with_suffix('.attempt').exists():continue
        tasks[u][url]=(0 if directory else 1 if dedicated else 2,len(path),url)
    if '--new-hosts' in sys.argv:
        prior=json.loads((w/'expanded-academic.json').read_text())
        for u,urls in tasks.items():
            for url in list(urls):
                if url in prior.get(u,{}):del urls[url]
    if fetch:
        first={(u,url) for u,urls in tasks.items() for url in sorted(urls,key=urls.get)[:3]}
        print('First pass',len(first),len(tasks),flush=True)
        d['retrieve'](first,True)
    edges=set()
    for u,pages in graph.items():
        for url,item in list(pages.items()):
            dest=d['resolve'](u,url)
            if not key(u,dest).exists():continue
            item['status']='saved'
            if dest!=url:
                pages.setdefault(dest,{**item,'parent':url})
                item['resolved_url']=dest
            if item['kind']!='department':continue
            matches=sorted(set(target for target,_ in d['links'](u,dest,item['label']) if 'intranet' not in target),key=lambda x:(len(x),x))
            for target in matches[:2]:edges.add((u,url,target,item['label']))
    if fetch:
        tasks=collections.defaultdict(set)
        for u,dept,target,label in sorted(edges):
            if '--new-hosts' in sys.argv and target in prior.get(u,{}):continue
            if (u,target) not in deferred and not key(u,target).exists() and not key(u,target).with_suffix('.attempt').exists():tasks[u].add(target)
        d['retrieve']([(u,t) for u,urls in tasks.items() for t in sorted(urls)[:4]],True)
    for u,dept,target,label in sorted(edges):
        dest=d['resolve'](u,target)
        graph[u].setdefault(dest,dict(kind='directory',label='Faculty',parent=dept,status='pending'))
    (w/'expanded-academic.json').write_text(json.dumps(graph))
    print('campuses',len(graph),'observed pages',sum(map(len,graph.values())),'paths',len(edges))
if __name__=='__main__' and '--expand' in sys.argv:expand('--fetch' in sys.argv)
