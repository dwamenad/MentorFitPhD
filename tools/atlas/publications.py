"""Start at dated bylines. Queue unresolved authors without assigning appointments."""
import csv,sqlite3,json,re,datetime,collections,unicodedata
from pathlib import Path
from inventory import out
cache=Path('.cache/w10')
def key(s):
 return ' '.join(re.findall('[a-z]+',unicodedata.normalize('NFKD',s.lower())))
if __name__=='__main__':
 db=sqlite3.connect('file:.data/mentorfit/researchers.sqlite?mode=ro',uri=True)
 groups=collections.defaultdict(list)
 for a,n,u,w,title,y,start,end in db.execute("""SELECT e.author,e.name,i.unit,e.work,e.title,e.year,e.observed,e.expires FROM evidence e JOIN institutions i ON i.id=e.institution WHERE i.unit IS NOT NULL AND e.title IS NOT NULL AND e.work!='' AND datetime(e.expires)>datetime('now') AND datetime(e.observed)<=datetime('now') ORDER BY e.year DESC,e.work"""):
  groups[str(u),key(n),a].append([w,title,y,start,end])
 with open(out/'authors.csv','w') as f:
  writer=csv.writer(f);writer.writerow(['unit','normalized_name','author','works'])
  for k,v in groups.items():writer.writerow([*k,len(set(w[0] for w in v))])
 works={}
 for p in Path('.cache/campus-dois').glob('*.json'):
  for r in json.load(open(p)):
   works[r['DOI'].lower()]=r
 json.dump(works,open(cache/'crossref.json','w'))
 print(len(groups),len(works))
