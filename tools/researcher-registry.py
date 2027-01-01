"""Build a local identity and review registry, independent of the benchmark."""
import collections,csv,gzip,json,re,runpy,hashlib,uuid
from pathlib import Path
a=runpy.run_path('tools/institution-authors.py')
ledger=runpy.run_path('tools/discovery-ledger.py')
norm=a['norm']
src=Path('server/faculty')
def load(name):return json.load(gzip.open(src/(name+'.json.gz')))
def stable(*parts):return str(uuid.uuid5(uuid.NAMESPACE_URL,json.dumps(parts)))
def campus():
    for file in ['us-rosters','us-index']:
        data=load(file)
        for unit,name,role,field,index,*_ in data['people']:
            yield unit,name,role,field,data['sources'][index],None,data['checked']
    for unit,name,field,profile,date,*_ in load('us-profiles'):
        yield unit,name,'Profile',field,profile,profile,date
    yield from load('us-departments')
    for unit,name,role,field,directory,date in load('us-supplement'):
        yield unit,name,role,field,directory,None,date

    for unit,name,field,directory,profile,date,existing in load('us-department-evidence'):
        if not existing:
            yield unit,name,'Department faculty listing',field,directory,profile or None,date

def independent_orcid(unit,url):
    if not url:return set()
    key=Path('.cache/profile-refresh')/unit/hashlib.sha256(url.encode()).hexdigest()
    if not key.exists() or not key.with_suffix('.json').exists():return set()
    if json.loads(key.with_suffix('.json').read_text())[0]!=url:return set()
    return set(re.findall(r'https://orcid.org/\d{4}-\d{4}-\d{4}-[\dX]{4}',key.read_text(errors='ignore')))

def decide(ids,authors,orcids,official,collision):
    if collision or len(ids)!=1 or len(authors)!=1 or len(orcids)>1 or len(official)>1:return 'ambiguous'
    if official and orcids:return 'corroborated' if official==orcids else 'conflict'
    return 'review'

def employment():
    result=set()
    for path in (a['root']/'api-cache/orcid-record').glob('*.json'):
        row=json.loads(path.read_text())
        if row.get('source')!='orcid-record' or row.get('status')!='success':continue
        if not row['createdAt']<=a['now']().isoformat()<row['expiresAt']:continue
        rec=row['payload']
        oid=rec['orcid-identifier']['uri']
        for group in rec.get('activities-summary',{}).get('employments',{}).get('affiliation-group',[]):
            for summary in group['summaries']:
                item=summary['employment-summary']
                if item.get('end-date') or not item.get('start-date'):continue
                org=item['organization']
                if org['address']['country']=='US':
                    result.add((oid,norm(org['name'])))
    return result

def export(db,folder,graph):
    with (folder/'author-queue.csv').open('w') as f:
        writer=csv.writer(f)
        writer.writerow(['OpenAlex','Name','Institution ID','Institution','Campus ID','ORCID','Papers','Last publication','State'])
        writer.writerows(db.execute("""SELECT author,e.name,institution,i.name,unit,orcid,count(distinct nullif(work,'')),max(year),
          CASE WHEN unit IS NULL THEN 'unmapped institution'
          WHEN EXISTS(SELECT 1 FROM reviewed_links v JOIN campus c USING(person) WHERE v.author=e.author AND c.unit=i.unit AND datetime(v.expires)>datetime('now')) THEN 'reviewed profile and works'
          WHEN EXISTS(SELECT 1 FROM matches m JOIN campus c USING(person) WHERE m.author=e.author AND c.unit=i.unit) THEN 'see review'
          ELSE 'needs campus evidence' END
          FROM evidence e JOIN institutions i ON i.id=e.institution WHERE expires>?
          GROUP BY author,institution,e.name,orcid ORDER BY 4,2""",(a['now']().isoformat(),)))
    counts=dict(db.execute('SELECT unit,count(distinct person) FROM campus GROUP BY unit'))
    authors=dict(db.execute('SELECT unit,count(distinct author) FROM evidence JOIN institutions ON institution=id WHERE expires>? GROUP BY unit',(a['now']().isoformat(),)))
    with (folder/'coverage.csv').open('w') as f:
        writer=csv.writer(f)
        writer.writerow(['Campus','Name','Directory URLs','Saved directories','Source identities','OpenAlex author IDs'])
        for school in json.loads((src/'us-schools.json').read_text()):
            u=school['id']
            dirs=[v for v in graph.get(u,{}).values() if v['kind']=='directory']
            writer.writerow([u,school['name'],len(dirs),sum(r['status']=='saved' for r in dirs),counts.get(u,0),authors.get(u,0)])

def build(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS identifiers(unit TEXT,name TEXT,orcid TEXT,source TEXT,checked TEXT);
    CREATE TABLE IF NOT EXISTS campus(person TEXT,unit TEXT,name TEXT,role TEXT,subject TEXT,source TEXT,profile TEXT,checked TEXT);
    CREATE TABLE IF NOT EXISTS matches(person TEXT,author TEXT,status TEXT,PRIMARY KEY(person,author));
    CREATE INDEX IF NOT EXISTS identity_by_author ON matches(author);
    CREATE INDEX IF NOT EXISTS identity_by_person ON campus(person);
    CREATE TABLE IF NOT EXISTS awards(person TEXT,award TEXT,profile TEXT,PRIMARY KEY(person,award));
    """)
    ledger['initialize'](db)
    review_path=a['root']/'appointment-reviews.csv'
    reviews=list(csv.DictReader(review_path.read_text().splitlines())) if review_path.exists() else []
    graph_path=Path('.cache/profile-refresh/campus-map.json')
    graph=json.loads(graph_path.read_text()) if graph_path.exists() else {}
    direct=[]
    academic=graph_path.with_name('academic-paths.json')
    if academic.exists():
        for unit,pages in json.loads(academic.read_text()).items():
            links=graph.setdefault(unit,{})
            for url,item in pages.items():
                links.setdefault(url,item)
                if item['kind']=='directory' and pages.get(item['parent'],{}).get('kind')=='department':
                    direct.append((unit,item['parent'],url))
    expanded=graph_path.with_name('expanded-academic.json')
    if expanded.exists():
        for unit,pages in json.loads(expanded.read_text()).items():
            links=graph.setdefault(unit,{})
            for url,item in pages.items():
                entry=links.setdefault(url,item)
                if 'resolved_url' in item:entry['resolved_url']=item['resolved_url']
                if item['kind']=='directory' and links.get(item['parent'],{}).get('kind')=='department':
                    direct.append((unit,item['parent'],url))
    headings=graph_path.with_name('roster-headings.json')
    if headings.exists():
        for unit,url,filename,label in json.loads(headings.read_text()):
            source=Path(filename)
            if source.parent not in (graph_path.parent/unit,Path('.cache/rosters')/unit) or not source.exists():continue
            item=graph.setdefault(unit,{}).setdefault(url,dict(kind='directory',parent=None,label=label))
            item.update(status='saved',fetched=source.stat().st_mtime)
    gap=graph_path.with_name('gap-links.json')
    if gap.exists():
        for unit,department,url,label in json.loads(gap.read_text()):
            if graph.get(unit,{}).get(department,{}).get('kind')!='department':continue
            page=graph[unit].setdefault(url,dict(kind='directory',label='Faculty',parent=department,status='pending'))
            if page['kind']=='directory':direct.append((unit,department,url))
    extra=graph_path.with_name('department-links.json')
    if extra.exists():
        for unit,department,url,label in json.loads(extra.read_text())['links']:
            if graph.get(unit,{}).get(department,{}).get('kind')!='department':continue
            page=graph[unit].setdefault(url,dict(kind='directory',label=label,parent=department,status='pending'))
            if page['kind']=='directory':direct.append((unit,department,url))
    aliases=graph_path.with_name('gap-departments.json')
    if aliases.exists():
        for unit,dept,dest,_ in json.loads(aliases.read_text()):
            item=graph.get(unit,{}).get(dept,{})
            if item.get('kind')=='department' and dept!=dest:item['resolved_url']=dest
    for unit,pages in graph.items():
        for url,item in pages.items():
            path=graph_path.parent/unit/hashlib.sha256(item.get('resolved_url',url).encode()).hexdigest()
            if path.exists():item.update(status='saved',fetched=path.stat().st_mtime)
            elif path.with_suffix('.attempt').exists():item.update(status='failed')
    with open('tools/campus-orcid.csv') as f:
        identifiers=list(csv.DictReader(f))
    reviewed_ids=collections.defaultdict(set)
    for row in identifiers:
        reviewed_ids[row['unit'],norm(row['name'])].add(row['orcid'])
    people=collections.defaultdict(set)
    sources=collections.defaultdict(set)
    rows=[]
    for unit,name,role,field,source,profile,checked in campus():
        person=stable(unit,profile or source,norm(name) or name.casefold())
        people[unit,norm(name)].add(person)
        sources[person].add((unit,profile))
        rows.append((person,unit,name,role,field,source,profile,checked))
    authors=collections.defaultdict(set)
    orcids=collections.defaultdict(set)
    owners=collections.defaultdict(set)
    for author,unit,name,oid in db.execute('SELECT DISTINCT author,unit,e.name,orcid FROM evidence e JOIN institutions i ON i.id=e.institution WHERE expires>?',(a['now']().isoformat(),)):
        if unit and norm(name):authors[unit,norm(name)].add(author)
        if oid:
            owners[oid].add(author)
            orcids[author].add(oid)
    affiliations=employment()
    schools={s['id']:norm(s['name']) for s in json.loads((src/'us-schools.json').read_text())}
    links=[]
    for key,options in authors.items():
        ids=people.get(key,set())
        for person in ids:
            official=reviewed_ids[key].union(*(independent_orcid(u,p) for u,p in sources[person]))
            for author in options:
                status=decide(ids,options,orcids[author],official,any(len(owners[o])>1 for o in orcids[author]))
                if status=='review' and any((oid,schools[key[0]]) in affiliations for oid in orcids[author]):
                    status='employment evidence; review'
                links.append((person,author,status))
    # Multiple campus identities sharing an author are not automatically one person.
    candidates=collections.Counter(author for _,author,status in links if status=='corroborated')
    links=[(pid,author,'ambiguous' if status=='corroborated' and candidates[author]>1 else status)
           for pid,author,status in links]
    reviewed=re.findall(r"\['(\d+)','([^']+)','(https://[^']+)',\s*'(https://[^']+)'\]",(src/'us-index.ts').read_text())
    awards=[(pid,url,profile) for u,name,url,profile in reviewed for pid in people.get((u,norm(name)),[]) if (u,profile) in sources[pid]]
    with db:
        for table in ['campus','matches','awards','identifiers']:db.execute('DELETE FROM '+table)
        db.executemany('INSERT INTO identifiers VALUES(:unit,:name,:orcid,:source,:checked)',identifiers)
        db.execute('DROP VIEW IF EXISTS linked_publications')
        db.execute('''CREATE VIEW linked_publications AS
          SELECT DISTINCT m.person,e.author,e.orcid,e.work,e.title,e.year,e.expires FROM researcher_profiles m
          JOIN evidence e USING(author) WHERE m.person IS NOT NULL AND e.work!=''
          AND datetime(e.expires)>datetime('now')''')
        db.executemany('INSERT INTO campus VALUES(?,?,?,?,?,?,?,?)',rows)
        db.executemany('INSERT INTO matches VALUES(?,?,?)',links)
        db.executemany('INSERT OR IGNORE INTO awards VALUES(?,?,?)',awards)
        ledger['refresh'](db,graph,reviews,a['now']().date())
        db.execute('DELETE FROM directory_edges')
        db.executemany('INSERT OR IGNORE INTO directory_edges VALUES(?,?,?)',direct)
    folder=Path('output/identity');folder.mkdir(parents=True,exist_ok=True)
    ledger['review_profiles'](db,folder,a['root'],{s['id']:s for s in json.loads((src/'us-schools.json').read_text())})
    with (folder/'review.csv').open('w') as f:
        writer=csv.writer(f)
        writer.writerow(['Campus ID','Name','Campus evidence','OpenAlex','Status','Publication count'])
        writer.writerows(db.execute("""SELECT DISTINCT c.unit,c.name,c.source,m.author,
          CASE WHEN EXISTS(SELECT 1 FROM reviewed_links v WHERE v.person=m.person AND v.author=m.author
              AND datetime(v.expires)>datetime('now')) THEN 'reviewed profile and works' ELSE m.status END,
          (SELECT count(distinct work) FROM evidence WHERE author=m.author AND work!='')
          FROM matches m JOIN campus c USING(person) ORDER BY 1,2"""))
    export(db,folder,graph)
    ledger['publish'](db,folder)
    print(len(rows),'campus records',len(sources),'source identities',len(awards),'reviewed award links',collections.Counter(x[2] for x in links))
if __name__=='__main__':build(a['connect']())
