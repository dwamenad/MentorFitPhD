"""Local discovery audit tables. Navigation edges are observations, not reporting lines."""
import csv
import datetime as dt
import uuid


def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS researchers(
        researcher TEXT PRIMARY KEY, author TEXT UNIQUE NOT NULL, first_seen TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS appointment_reviews(
        person TEXT, source TEXT, checked TEXT, decision TEXT, reviewer TEXT, lab TEXT,
        PRIMARY KEY(person, checked));
    CREATE TABLE IF NOT EXISTS directory_edges(unit TEXT,department TEXT,url TEXT,PRIMARY KEY(unit,department,url));
    CREATE TABLE IF NOT EXISTS campus_pages(
        unit TEXT, url TEXT, parent TEXT, kind TEXT, label TEXT, status TEXT,
        last_saved TEXT, last_extracted TEXT, listings INTEGER, in_map INTEGER,
        PRIMARY KEY(unit,url));
    CREATE INDEX IF NOT EXISTS pages_by_parent ON campus_pages(unit,parent);
    CREATE VIEW IF NOT EXISTS researcher_profiles AS
        SELECT DISTINCT r.researcher,r.author,c.*,
          CASE WHEN v.decision='current' AND date(v.checked)>date('now','-180 days')
            AND date(v.checked)<=date('now') THEN 'current'
            WHEN v.decision='former' THEN 'former' ELSE 'unverified' END AS appointment,
          v.source AS review_url,v.checked AS review_date,v.lab
        FROM researchers r
        LEFT JOIN matches m ON m.author=r.author AND m.status='corroborated'
          AND EXISTS (SELECT 1 FROM evidence e JOIN institutions i ON i.id=e.institution
            JOIN campus x ON x.person=m.person AND x.unit=i.unit
            WHERE e.author=m.author AND datetime(e.expires)>datetime('now') AND e.orcid IS NOT NULL)
        LEFT JOIN campus c ON c.person=m.person
        LEFT JOIN appointment_reviews v ON v.person=c.person AND v.checked=(
            SELECT max(checked) FROM appointment_reviews WHERE person=c.person);
    """)


def refresh(db, graph, reviews, today):
    for author, observed in db.execute('SELECT author,min(observed) FROM evidence GROUP BY author'):
        rid = str(uuid.uuid5(uuid.NAMESPACE_URL, author))
        db.execute('INSERT OR IGNORE INTO researchers VALUES(?,?,?)', (rid, author, observed))

    for row in reviews:
        checked = dt.date.fromisoformat(row['checked'])
        if checked > today or not row['reviewer'].strip() or row['decision'] not in ('current','former','unclear'):
            raise ValueError('Invalid appointment review')
        if not db.execute('SELECT 1 FROM campus WHERE person=? AND (source=? OR profile=?)',
                          (row['person'],row['source'],row['source'])).fetchone():
            raise ValueError('Review must cite a known campus source for this identity')
        if row['lab'] and not row['lab'].startswith('https://'):
            raise ValueError('Expected HTTPS laboratory URL')
        db.execute('''INSERT INTO appointment_reviews VALUES(:person,:source,:checked,:decision,:reviewer,:lab)
                      ON CONFLICT(person,checked) DO NOTHING''', row)
        stored = db.execute('SELECT source,decision,reviewer,lab FROM appointment_reviews WHERE person=? AND checked=?',
                            (row['person'],row['checked'])).fetchone()
        if stored != tuple(row[k] for k in ('source','decision','reviewer','lab')):
            raise ValueError('Conflicting same-day reviews')

    if graph:
        db.execute('UPDATE campus_pages SET in_map=0')
    listings = {(u,url):(n,date) for u,url,n,date in db.execute(
        'SELECT unit,source,count(distinct person),max(checked) FROM campus GROUP BY unit,source')}
    for unit, pages in graph.items():
        for url, item in pages.items():
            saved = dt.datetime.fromtimestamp(item['fetched'],dt.timezone.utc).isoformat() if item.get('fetched') else None
            count, extracted = listings.get((unit,item.get('resolved_url',url)),listings.get((unit,url),(0,None)))
            parent = item.get('parent')
            db.execute('''INSERT INTO campus_pages VALUES(?,?,?,?,?,?,?,?,?,1)
                ON CONFLICT(unit,url) DO UPDATE SET parent=excluded.parent,kind=excluded.kind,
                label=excluded.label,status=excluded.status,in_map=1,listings=excluded.listings,
                last_saved=coalesce(excluded.last_saved,last_saved),
                last_extracted=coalesce(excluded.last_extracted,last_extracted)''',
                (unit,url,None if parent==url else parent,item['kind'],item['label'],item['status'],saved,extracted,count))


def publish(db, folder):
    queries = {
        'campus-pages': """SELECT unit,parent,kind,label,url,status,last_saved,last_extracted,listings,
            CASE WHEN listings>0 THEN 'indexed' WHEN status='saved' THEN 'no indexed listing'
            ELSE 'awaiting fetch' END AS extraction FROM campus_pages WHERE in_map ORDER BY unit,kind,url""",
        'appointments': """SELECT DISTINCT c.person,c.unit,c.name,c.role,c.source,c.profile,c.checked,
            v.decision,v.checked AS reviewed,v.reviewer,v.lab FROM campus c
            LEFT JOIN appointment_reviews v ON v.person=c.person AND v.checked=(
              SELECT max(checked) FROM appointment_reviews WHERE person=c.person)
            ORDER BY c.unit,c.name""",
        'researchers': """SELECT p.*,e.name AS author_name,e.orcid,e.institution,i.name AS institution_name,
            i.ror,e.observed,e.expires FROM researcher_profiles p LEFT JOIN (
              SELECT *,row_number() OVER(PARTITION BY author,institution ORDER BY observed DESC,work) AS seq
              FROM evidence WHERE datetime(expires)>datetime('now')) e ON p.author=e.author AND e.seq=1
            LEFT JOIN institutions i ON i.id=e.institution ORDER BY p.author,p.unit""",
        'department-paths': """WITH RECURSIVE paths(unit,department,label,url,depth) AS (
            SELECT unit,url,label,url,0 FROM campus_pages WHERE kind='department' AND in_map
            UNION ALL
            SELECT e.unit,e.department,c.label,e.url,1 FROM directory_edges e
              JOIN campus_pages c ON c.unit=e.unit AND c.url=e.department
            UNION ALL
            SELECT p.unit,p.department,p.label,c.url,p.depth+1 FROM paths p JOIN campus_pages c
              ON c.unit=p.unit AND c.parent=p.url AND c.in_map
              WHERE c.kind IN ('catalog','directory') AND p.depth<6)
            SELECT DISTINCT p.unit,coalesce(s.label,ancestor.label) AS school,p.label AS department,p.department AS department_url,
              d.url AS directory,d.status,d.last_saved,d.last_extracted,d.listings
            FROM paths p JOIN campus_pages dept ON dept.unit=p.unit AND dept.url=p.department
            LEFT JOIN campus_pages s ON s.unit=p.unit AND s.url=dept.parent AND s.kind='school' AND s.in_map
            LEFT JOIN campus_pages catalog ON catalog.unit=p.unit AND catalog.url=dept.parent AND catalog.kind='catalog' AND catalog.in_map
            LEFT JOIN campus_pages ancestor ON ancestor.unit=p.unit AND ancestor.url=catalog.parent AND ancestor.kind='school' AND ancestor.in_map
            LEFT JOIN campus_pages d ON d.unit=p.unit AND d.url=p.url AND d.kind='directory'
            WHERE d.url IS NOT NULL OR (p.depth=0 AND NOT EXISTS (
              SELECT 1 FROM paths q JOIN campus_pages z ON z.unit=q.unit AND z.url=q.url
              WHERE q.unit=p.unit AND q.department=p.department AND z.kind='directory'))
            ORDER BY p.unit,p.label""",
    }
    for name, query in queries.items():
        result = db.execute(query)
        with (folder/(name+'.csv')).open('w',newline='') as stream:
            writer = csv.writer(stream)
            writer.writerow([col[0] for col in result.description])
            writer.writerows(result)


    # Reuse the exported paths so indirect catalog links and repeated URLs
    # receive the same treatment as direct directory links.
    groups={}
    with (folder/'department-paths.csv').open(newline='') as stream:
        for row in csv.DictReader(stream):
            groups.setdefault((row['unit'],row['department_url']),[]).append(row)
    with (folder/'coverage-gaps.csv').open('w',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['unit','department','department_url','status','directories','saved','next_step'])
        for unit,url,label,status in db.execute("SELECT unit,url,label,status FROM campus_pages WHERE in_map AND kind='department' AND listings=0 ORDER BY unit,url"):
            rows=groups.get((unit,url),[])
            if any(int(r['listings'] or 0) for r in rows):continue
            linked={r['directory'] for r in rows if r['directory']}
            saved={r['directory'] for r in rows if r['status']=='saved'}
            step=('review extraction' if saved else 'directory fetch' if linked else
                  'find directory' if status=='saved' else 'department fetch')
            writer.writerow([unit,label,url,status,len(linked),len(saved),step])


def overlap(titles,works):
    proof={title:end for title,end in works if title and len(title)>30 and title in titles}
    return proof if len(proof)>=2 else {}


def review_profiles(db,folder,root,schools):
    import json
    from urllib.parse import urlsplit
    with open('tools/reviewed-profiles.csv') as f:
        reviews=list(csv.DictReader(f))
    records={}
    now=dt.datetime.now(dt.timezone.utc)
    for path in (root/'api-cache/orcid-record').glob('*.json'):
        entry=json.loads(path.read_text())
        if entry.get('source')!='orcid-record' or entry.get('status')!='success':continue
        if not entry['createdAt']<=now.isoformat()<entry['expiresAt']:continue
        payload=entry['payload']
        records[payload['orcid-identifier']['uri']]=(payload['activities-summary'],entry['expiresAt'])
    db.execute("""CREATE TABLE IF NOT EXISTS reviewed_links(person TEXT,author TEXT,orcid TEXT,source TEXT,role TEXT,
        checked TEXT,reviewer TEXT,titles TEXT,expires TEXT,PRIMARY KEY(person,author))""")
    db.execute('CREATE INDEX IF NOT EXISTS reviewed_by_author ON reviewed_links(author,person)')
    with db:
        db.execute('DELETE FROM reviewed_links')
        for row in reviews:
            person,author,oid=(row[k] for k in ('person','author','orcid'))
            match=db.execute("""SELECT DISTINCT c.unit FROM matches m JOIN campus c USING(person)
                WHERE m.person=? AND m.author=? AND m.status='employment evidence; review'
                AND NOT EXISTS(SELECT 1 FROM matches other WHERE other.author=m.author AND other.person!=m.person)
                AND NOT EXISTS(SELECT 1 FROM appointment_reviews a WHERE a.person=m.person
                    AND a.checked>=? AND a.decision!='current')""",(person,author,row['checked'])).fetchall()
            if len(match)!=1 or oid not in records:continue
            unit=match[0][0]
            profile=urlsplit(row['source'])
            age=(now.date()-dt.date.fromisoformat(row['checked'])).days
            if not (0<=age<180 and profile.scheme=='https' and ('.'+(profile.hostname or '')).endswith('.'+schools[unit]['host'])
                    and not profile.username and not profile.port and row['role'] and row['reviewer']):continue
            activities,expires=records[oid]
            titles={s['title']['title']['value'] for g in (activities.get('works') or {}).get('group',[])
                    for s in g.get('work-summary',[]) if (s.get('title') or {}).get('title')}
            works=db.execute("""SELECT DISTINCT title,expires FROM evidence e JOIN institutions i ON i.id=e.institution
                WHERE author=? AND unit=? AND orcid=? AND work!='' AND datetime(expires)>datetime('now')""",
                (author,unit,oid))
            proof=overlap(titles,works)
            if proof:
                db.execute('INSERT INTO reviewed_links VALUES(?,?,?,?,?,?,?,?,?)',
                           (person,author,oid,row['source'],row['role'],row['checked'],row['reviewer'],
                            json.dumps(sorted(proof)),min(expires,*proof.values())))
    result=db.execute("""SELECT DISTINCT r.researcher,c.unit,c.name,v.* FROM reviewed_links v
            JOIN researchers r USING(author) JOIN campus c USING(person)
            WHERE datetime(v.expires)>datetime('now') AND date(v.checked)>date('now','-180 days')""")
    with (folder/'verified-profiles.csv').open('w',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow([col[0] for col in result.description])
        writer.writerows(result)
