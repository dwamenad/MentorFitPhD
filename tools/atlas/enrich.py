import json,gzip,runpy,re,collections
from publications import cache
from inventory import schools
from pathlib import Path
article=runpy.run_path('tools/campus-research.py')['article']
works=json.load(open(cache/'crossref.json'))
rows=[]
for (u,name,url,checked,role,field,topics,ids),new in json.load(open(cache/'resolved.json')):
 papers=[]
 for doi in set(ids):
  item=works.get(doi.lower())
  if item and (p:=article(item,name)) and '@' not in p[1]:papers.append(p)
 if not topics and not papers and not new:continue
 if field.lower() in ('practice','professional','medicine at','the'):field='University faculty'
 rows.append([u,schools[u]['name'],name,url,checked,role,field,topics,sorted(papers)[:20],new])
print(len(rows),sum(r[-1] for r in rows),sum(len(r[8]) for r in rows))
Path('server/faculty/us-atlas.json.gz').write_bytes(gzip.compress(json.dumps(rows,separators=(',',':')).encode(),mtime=0))
