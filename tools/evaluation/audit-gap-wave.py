"""Reconcile each frozen gap against the local ledger and the final import."""
import collections,csv,gzip,json,re,sqlite3,sys
from pathlib import Path
root=Path(sys.argv[1])
after=root/'after'
work=Path('.cache/profile-refresh')
def rows(path):
    with path.open() as f:return list(csv.DictReader(f))
def key(r):return r['unit'],r['department_url']
def field(label):
    return re.sub(r'^(department|school|college|division) of ','',' '.join(re.findall('[a-z0-9]+',label.lower().replace('&',' and '))))
before=rows(root/'before/coverage-gaps.csv')
remaining={key(r):r for r in rows(after/'coverage-gaps.csv')}
assert remaining.keys()<={key(r) for r in before}
aliases={(u,d):t for u,d,t,_ in json.loads((work/'gap-departments.json').read_text())}
paths=collections.defaultdict(set)
for r in rows(after/'department-paths.csv'):
    if r['directory']:paths[key(r)].add(r['directory'])
db=sqlite3.connect('file:.data/mentorfit/researchers.sqlite?mode=ro',uri=True)
people=collections.defaultdict(list)
for u,url,name,subject in db.execute('select unit,source,name,subject from campus'):
    people[u,url].append((name,field(subject)))
old=set(map(tuple,json.load(gzip.open(root/'before/us-departments.json.gz'))))
new=set(map(tuple,json.load(gzip.open(after/'us-departments.json.gz'))))
assert old<=new
added=new-old
imports={(u,url,name) for u,name,_,_,url,*_ in added}
counts=collections.Counter()
with (after/'queue-audit.csv').open('w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['unit','department','department_url','initial_step','outcome','resolved_url','linked_directories','listing_sources','same_field_names','new_same_field_names'])
    for r in before:
        k=key(r)
        u,d=k
        resolved=aliases.get(k,d)
        sources=sorted(url for url in paths[k]|{resolved,d} if people[u,url])
        matched={(url,name) for url in sources for name,subject in people[u,url] if subject==field(r['department'])}
        fresh={name for url,name in matched if (u,url,name) in imports}
        state=remaining[k]['next_step'] if k in remaining else 'new same field' if fresh else 'existing same field' if matched else 'check discipline'
        counts[state]+=1
        w.writerow([u,r['department'],d,r['next_step'],state,resolved,len(paths[k]),' | '.join(sources),len({name for _,name in matched}),len(fresh)])
print(counts)
schools={r['name']:r['id'] for r in json.loads(Path('server/faculty/us-schools.json').read_text())}
sample=json.loads((after/'diagnosis.json').read_text())
units={r[0] for r in added}
pairs={(r[0],field(r[3])) for r in added}
print('unmapped',set(r['school'] for r in sample)-schools.keys())
print('schools with additions',set(r['school'] for r in sample if schools.get(r['school']) in units))
print('targets by campus and by exact field',sum(schools.get(r['school']) in units for r in sample),sum((schools.get(r['school']),field(r['topic'])) in pairs for r in sample))
with (after/'next-queue.csv').open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=['unit','department','department_url','status','directories','saved','next_step'])
    writer.writeheader()
    writer.writerows(remaining.values())
    for r in rows(after/'queue-audit.csv'):
        if r['outcome']=='check discipline':
            writer.writerow({**{k:r[k] for k in ('unit','department','department_url')},'directories':r['linked_directories'],'next_step':'check discipline'})
