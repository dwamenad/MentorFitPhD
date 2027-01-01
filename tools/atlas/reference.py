"""Fresh reference crawl. Only discovery input is a list of public university URLs.
Never reads faculty, search outputs, or training text. No reference data in the app.
"""
import csv,collections,hashlib,json,re,requests,concurrent.futures,sys,time
from pathlib import Path
from urllib.parse import urlsplit,urljoin
from coverage import discipline,fields
from inventory import schools,out,clean
root=Path('.cache/w10/reference');root.mkdir(exist_ok=True)
def fingerprint(s):return hashlib.sha256(('atlas-1|'+s).encode()).hexdigest()
def eligible(url):
 return re.search(r'/(?:[^/]*faculty[^/]*|people|directory|professors|our-team)(?:/index)?(?:\.\w+)?/?$',url) and not re.search(r'affiliat|emerit|adjunct|student|staff-only|/20\d\d|archive|/news|/blog|grants|residenc|fellowship|alumni|awards|employment|job|resources|/law/|/events|research-faculty|visiting|facultysenate|alumn|/reu\.|/faculty-development|/faculty-research-',url,re.I)
def candidates():
 d=collections.defaultdict(dict)
 hosts=collections.Counter(s['host'] for s in schools.values())
 for file in ['pending','pages']:
  for r in csv.DictReader(open(out/(file+'.csv'))):
   u,url=r['unit'],r['url']
   if hosts[schools[u]['host']]!=1 or not eligible(url):continue
   k=discipline(url)
   if k:d[k].setdefault(u,[]).append((file,url))
 return d
def fetch(job):
 u,items=job
 for k,url,label in items:
  p=root/fingerprint(url)
  if p.exists() or p.with_suffix('.fail').exists():continue
  try:
   for attempt in range(4):
    with requests.get(url,timeout=(4,10),stream=True,allow_redirects=False,headers={'User-Agent':'MentorFit academic directory evaluation/1.0'}) as r:
     if r.status_code==429:return
     if r.is_redirect:
      url=urljoin(url,r.headers['location'])
      if not clean(u,url):break
      continue
     if r.ok and 'html' in r.headers.get('content-type',''):
      b=r.raw.read(3000000,decode_content=True)
      if b'rofessor' in b:
       p.write_bytes(b);p.with_suffix('.json').write_text(json.dumps([u,k,url,label]))
     break
  except requests.RequestException:pass
  if not p.exists():p.with_suffix('.fail').touch()
  time.sleep(.7)
if __name__=='__main__':
 selected=collections.defaultdict(list)
 for k,by in candidates().items():
  for u in sorted(by,key=fingerprint)[:int(sys.argv[1])]:
   for file,url in sorted(by[u],key=lambda x:(x[0]!='pending',len(x[1])))[:int(sys.argv[2])]:
    selected[u].append((k,url,file))
 print(len(selected),sum(map(len,selected.values())),flush=True)
 list(concurrent.futures.ThreadPoolExecutor(12).map(fetch,selected.items()))
