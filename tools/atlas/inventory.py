"""Index public campus pages separately from the serving snapshots."""
import json, re, csv, collections, datetime
from pathlib import Path
from urllib.parse import urlsplit, urldefrag
out=Path('output/w10')
out.mkdir(exist_ok=True,parents=True)
schools={s['id']:s for s in json.load(open('server/faculty/us-schools.json'))}
def clean(u,url):
 try:
  a=urlsplit(url)
  if a.scheme=='https' and not (a.username or a.password or a.port) and ('.'+a.hostname).endswith('.'+schools[u]['host']) and len(url)<300 and not re.search(r'login|account|auth/|session|token=|@|\.(?:png|jpg|pdf|gif|js|css|docx?)$',url,re.I) and (not a.query or re.fullmatch('page=[0-9]+',a.query)):
   return urldefrag(url)[0].rstrip('/')
 except (TypeError,ValueError):pass
def kind(url,label):
 s=url.lower()
 if re.search(r'/news|/events?|/blog|/alumni|/archives?|/20[012]\d/|emerit|/jobs|/calendar|/athletic',s):return 'excluded'
 if re.search(r'/(?:labs?|laborator\w+)(?:/|$|-)',s):return 'lab'
 if re.search('ph-?d|doctoral|graduate-faculty',s):return 'program'
 if re.search(r'/(?:people|profiles?|faculty|staff|directory|bio|users?)/[\w-]+(?:\.html?)?$',s) and not re.search(r'/(?:faculty|index|directory|staff|people)(?:\.html?)?$',s):return 'profile'
 if re.search('faculty|people|directory|professors',s+' '+label.lower()):return 'directory'
 if re.search('department|school|academics|programs|research',s):return 'department'
 return 'other'
def main():
 pages={};links={};duplicates=0
 for root in ['rosters','profile-refresh','sweep','auto/refresh','auto/directories']:
  for meta in sorted((Path('.cache')/root).glob('[0-9]*/*.json')):
   u=meta.parent.name
   if u not in schools:continue
   try:
    url,label=json.loads(meta.read_bytes())[:2];url=clean(u,url)
   except (ValueError,TypeError,KeyError):continue
   if not url:continue
   if isinstance(label,dict):
    for l,n in label.items():
     if not re.search('professor|faculty|department|research|director|people|phd|doctoral|/lab|profile|/staff',l+' '+str(n),re.I):continue
     c=clean(u,l)
     if c:links[u,c]=kind(c,str(n))
   p=meta.with_suffix('')
   if not p.exists():continue
   day=datetime.date.fromtimestamp(p.stat().st_mtime)
   if (u,url) in pages:duplicates+=1
   if (u,url) not in pages or pages[u,url][1]<day:pages[u,url]=[str(p),day,kind(url,str(label) if isinstance(label,str) else '')]
 with (out/'pages.csv').open('w') as f:
  w=csv.writer(f);w.writerow(['unit','url','path','date','kind']);w.writerows([[*k,*v] for k,v in pages.items()])
 with (out/'pending.csv').open('w') as f:
  w=csv.writer(f);w.writerow(['unit','url','kind']);w.writerows([[*k,v] for k,v in links.items() if k not in pages])
 print(len(pages),duplicates,collections.Counter(v[2] for v in pages.values()),collections.Counter(v for k,v in links.items() if k not in pages))
if __name__=='__main__':main()
