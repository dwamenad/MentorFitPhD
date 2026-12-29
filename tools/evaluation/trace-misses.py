"""Read-only investigation of missing faculty on a frozen evaluation."""
import csv,json,sys,sqlite3,collections,re,unicodedata,hashlib
from pathlib import Path
root=Path(sys.argv[1]); wave=root.name
after=root/'after'
db=sqlite3.connect('file:.data/mentorfit/researchers.sqlite?mode=ro',uri=True)
schools={s['name']:s['id'] for s in json.load(open('server/faculty/us-schools.json'))}
rows=json.load(open(after/'diagnosis.json'))
names=json.load(open(after/'name-lookup.json'))
sources=json.load(open('tools/evaluation/us-'+wave+'-sources.json'))
def key(n):
 parts=re.findall('[a-z]+',unicodedata.normalize('NFKD',n.lower()).encode('ascii','ignore').decode())
 return (parts[0],parts[-1]) if parts else ()
def link(s):return (s or '').rstrip('/').replace('https://www.','https://')
pages={(u,link(url)):status for u,url,status in db.execute('select unit,url,status from campus_pages')}
known=collections.defaultdict(set);profiles=set()
for u,n,p in db.execute('select unit,name,profile from campus'):
 known[u,key(n)].add(n);profiles.add((u,link(p)))
oa={u for u, in db.execute('select unit from institutions where unit is not null')}
counts=collections.Counter();groups=collections.Counter()
with (after/'miss-trace.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['name','unit','field','directory','profile','stage','openalex_mapped','possible_names'])
 for r,n,s in zip(rows,names,sources):
  assert r['name']==s[0]==n['name']
  if r['coverage']!='missing' or n['source']:continue
  u=schools[r['school']];url=s[4]
  p=Path('.cache/profile-refresh')/u/hashlib.sha256(url.encode()).hexdigest()
  status=pages.get((u,link(url)))
  possibles=known[u,key(s[0])]
  stage='profile indexed' if (u,link(s[2])) in profiles else 'possible name variant' if possibles else 'saved directory' if p.exists() or status=='saved' else 'mapped unsaved' if status else 'unmapped URL'
  counts[stage]+=1;groups[s[1],r['topic'],stage,u in oa]+=1
  w.writerow([s[0],u,r['topic'],url,s[2],stage,u in oa,' | '.join(sorted(possibles))])
print(counts)
for k,v in groups.items():print(*k,v)
