"""Build a public metadata snapshot without workspace data or benchmark inputs."""
import gzip,json,sqlite3,re
from pathlib import Path
db=sqlite3.connect('file:.data/mentorfit/researchers.sqlite?mode=ro',uri=True)
out=Path('server/faculty/us-candidates.json.gz')
rows=[]
for author,name,school,unit,work,title,year,start,end in db.execute("""
 SELECT e.author,e.name,i.name,i.unit,e.work,e.title,e.year,e.observed,e.expires
 FROM evidence e JOIN institutions i ON e.institution=i.id
 WHERE datetime(e.expires)>datetime('now') AND datetime(e.observed)<=datetime('now')
 ORDER BY author,unit,i.id,e.observed DESC,work
"""):
    assert re.fullmatch('https://openalex.org/A[0-9]+',author)
    assert not work or re.fullmatch('https://openalex.org/W[0-9]+',work)
    rows.append([author.split('/')[-1],name,school,unit,work.split('/')[-1],title,year,start,end])
if not rows:raise ValueError('No fresh evidence')
tmp=out.with_suffix('.tmp')
tmp.write_bytes(gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
tmp.replace(out)
print(len(rows),len(set(r[0] for r in rows)),len(set(r[0] for r in rows if r[5])))
