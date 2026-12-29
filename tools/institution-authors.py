"""Local OpenAlex evidence store. No appointment or grant claims."""
import os,sys,json,sqlite3,datetime,re,time,requests,unicodedata
from pathlib import Path
from collections import defaultdict

root=Path('.data/mentorfit')
root.mkdir(parents=True,exist_ok=True)
def norm(name):
    return ' '.join(re.findall(r'[a-z0-9]+',unicodedata.normalize('NFKD',name.lower()).encode('ascii','ignore').decode()))
def now():return datetime.datetime.now(datetime.timezone.utc)
def connect():
    db=sqlite3.connect(root/'researchers.sqlite')
    db.executescript("""
    CREATE TABLE IF NOT EXISTS cooldown(bucket TEXT PRIMARY KEY,until_epoch REAL);
    CREATE TABLE IF NOT EXISTS institutions(id TEXT PRIMARY KEY,name TEXT,ror TEXT,unit TEXT);
    CREATE TABLE IF NOT EXISTS evidence(author TEXT,institution TEXT,name TEXT,orcid TEXT,work TEXT,title TEXT,year INTEGER,observed TEXT,expires TEXT,PRIMARY KEY(author,institution,work));
    CREATE INDEX IF NOT EXISTS evidence_by_institution ON evidence(institution,author);
    CREATE TABLE IF NOT EXISTS work_progress(id TEXT PRIMARY KEY,cursor TEXT,updated TEXT);
    CREATE TABLE IF NOT EXISTS progress(id TEXT PRIMARY KEY,cursor TEXT,updated TEXT);
    """)
    return db
def record(db,person,institution,work,observed,expires):
    aid=person.get('id') or ''
    iid=institution.get('id') or ''
    name=person.get('display_name')
    if not name or not re.fullmatch(r'https://openalex.org/A[0-9]+',aid) or not re.fullmatch(r'https://openalex.org/I[0-9]+',iid):return
    if institution.get('country_code')!='US' or institution.get('type')!='education' or not institution.get('display_name'):return
    if work and not re.fullmatch(r'https://openalex.org/W[0-9]+',work.get('id') or ''):return
    db.execute('INSERT INTO institutions VALUES(?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET name=excluded.name,ror=coalesce(excluded.ror,ror)',(iid,institution['display_name'],institution.get('ror')))
    db.execute('''INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(author,institution,work)
        DO UPDATE SET name=excluded.name,orcid=excluded.orcid,title=excluded.title,year=excluded.year,
        observed=excluded.observed,expires=excluded.expires WHERE excluded.observed>=observed''',(aid,iid,name,person.get('orcid'),work.get('id',''),work.get('display_name'),work.get('publication_year'),observed,expires))
def ingest(db):
    t=now()
    for src in ['openalex-author-works-v3','openalex-work-search-v3','openalex-author-v2']:
        for p in sorted((root/'api-cache'/src).glob('*.json')):
            entry=json.loads(p.read_text())
            if entry.get('source')!=src or entry.get('status')!='success':continue
            start,end=[datetime.datetime.fromisoformat(entry[k].replace('Z','+00:00')) for k in ['createdAt','expiresAt']]
            if not start<=t<end:continue
            payload=entry['payload']
            if isinstance(payload,list):
                for work in payload:
                    for a in work.get('authorships') or []:
                        for inst in a.get('institutions') or []:record(db,a.get('author') or {},inst,work,start.isoformat(),end.isoformat())
            else:
                for inst in payload.get('last_known_institutions') or []:record(db,payload,inst,{},start.isoformat(),end.isoformat())
    db.execute('DELETE FROM evidence WHERE expires<=?',(t.isoformat(),))
    schools=defaultdict(list)
    for row in json.loads(Path('server/faculty/us-schools.json').read_text()):schools[norm(row['name'])].append(row['id'])
    rows=db.execute('SELECT id,name FROM institutions').fetchall()
    ids=defaultdict(list)
    for iid,name in rows:ids[norm(name)].append(iid)
    db.execute('UPDATE institutions SET unit=NULL')
    for label,units in schools.items():
        if len(units)==len(ids[label])==1:db.execute('UPDATE institutions SET unit=? WHERE id=?',(units[0],ids[label][0]))
    db.commit()
def bucket():
    return 'key' if os.getenv('OPENALEX_API_KEY') else 'anonymous'

def remaining(db):
    row=db.execute('SELECT until_epoch FROM cooldown WHERE bucket=?',(bucket(),)).fetchone()
    return max(0,row[0]-time.time()) if row else 0

def pause(db,response):
    from email.utils import parsedate_to_datetime
    if response.status_code!=429:return
    raw=response.headers.get('Retry-After')
    if not isinstance(raw,str):raw='60'
    try:delay=int(raw)
    except ValueError:
        try:delay=parsedate_to_datetime(raw).timestamp()-time.time()
        except (ValueError,TypeError,OverflowError):delay=60
    with db:
        db.execute('INSERT OR REPLACE INTO cooldown VALUES(?,?)',(bucket(),time.time()+max(1,delay)+5))

def ready(db):
    delay=remaining(db)
    if delay:print('OpenAlex cooldown, seconds remaining:',round(delay))
    return not delay

def sync(db,limit,fetch=requests.get,works=False):
    if not ready(db):return False
    table='work_progress' if works else 'progress'
    endpoint='works' if works else 'authors'
    field='institutions.id' if works else 'last_known_institutions.id'
    select='id,display_name,publication_year,authorships' if works else 'id,display_name,orcid,last_known_institutions'
    cutoff=(now()-datetime.timedelta(days=25)).isoformat()
    ids=db.execute(f"""SELECT i.id,coalesce(p.cursor,'*') FROM institutions i LEFT JOIN {table} p USING(id)
        WHERE unit IS NOT NULL AND (p.updated IS NULL OR p.cursor IS NOT NULL OR p.updated<?)
        ORDER BY p.updated,i.id""",(cutoff,)).fetchall()
    for iid,cursor in ids[:limit]:
        params={'filter':field+':'+iid.split('/')[-1],'cursor':cursor,'per_page':100,'select':select}
        if works:params['sort']='publication_date:desc'
        if os.getenv('OPENALEX_API_KEY'):params['api_key']=os.environ['OPENALEX_API_KEY']
        try:r=fetch('https://api.openalex.org/'+endpoint,params=params,timeout=20,allow_redirects=False)
        except requests.RequestException:
            print('Connection failed. Cursor retained.');return False
        if r.status_code!=200:
            pause(db,r)
            print('OpenAlex HTTP',r.status_code,'cursor retained');return False
        page=r.json()
        stamp=now()
        with db:
            end=(stamp+datetime.timedelta(days=30)).isoformat()
            for item in page['results']:
                if works:
                    for byline in item.get('authorships') or []:
                        for inst in byline.get('institutions') or []:
                            if inst.get('id')==iid:
                                record(db,byline.get('author') or {},inst,item,stamp.isoformat(),end)
                else:
                    for inst in item.get('last_known_institutions') or []:
                        if inst.get('id')==iid:record(db,item,inst,{},stamp.isoformat(),end)
            db.execute(f'INSERT OR REPLACE INTO {table} VALUES(?,?,?)',(iid,page['meta']['next_cursor'],stamp.isoformat()))
        time.sleep(.25)
def discover_institutions(db,limit,fetch=requests.get):
    if not ready(db):raise SystemExit(1)
    from urllib.parse import urlsplit
    schools=json.loads(Path('server/faculty/us-schools.json').read_text())
    mapped={r[0] for r in db.execute('SELECT unit FROM institutions WHERE unit IS NOT NULL')}
    db.execute('CREATE TABLE IF NOT EXISTS examined(unit TEXT PRIMARY KEY,checked TEXT)')
    done={r[0] for r in db.execute('SELECT unit FROM examined WHERE checked>?',((now()-datetime.timedelta(days=30)).isoformat(),))}
    for row in [s for s in schools if s['id'] not in mapped|done][:limit]:
        params={'search':row['name'],'filter':'country_code:us,type:education','per_page':25}
        if os.getenv('OPENALEX_API_KEY'):params['api_key']=os.environ['OPENALEX_API_KEY']
        try:r=fetch('https://api.openalex.org/institutions',params=params,timeout=20,allow_redirects=False)
        except requests.RequestException:raise SystemExit(1)
        if r.status_code!=200:
            pause(db,r)
            print('Institution lookup paused',r.status_code);raise SystemExit(1)
        hits=[i for i in r.json()['results'] if norm(i['display_name'])==norm(row['name']) and
              (urlsplit(i.get('homepage_url') or '').hostname or '').removeprefix('www.')==row['host'].removeprefix('www.')]
        with db:
            if len(hits)==1:
                i=hits[0]
                db.execute('INSERT OR IGNORE INTO institutions VALUES(?,?,?,NULL)',(i['id'],i['display_name'],i.get('ror')))
            db.execute('INSERT OR REPLACE INTO examined VALUES(?,?)',(row['id'],now().isoformat()))
        time.sleep(.25)

if __name__=='__main__':
    db=connect()
    if '--wait' in sys.argv:
        delay=remaining(db)
        if delay:
            print('Waiting for provider reset',round(delay),'seconds',flush=True)
            time.sleep(delay+1)
    ingest(db)
    if '--discover' in sys.argv:
        discover_institutions(db,int(sys.argv[sys.argv.index('--discover')+1]))
        ingest(db)
    for flag in ('--live','--works'):
        if flag in sys.argv:
            if sync(db,int(sys.argv[sys.argv.index(flag)+1]),works=flag=='--works') is False:raise SystemExit(1)
            break
    print(db.execute('SELECT count(distinct author),count(distinct institution),count(distinct unit),count(distinct nullif(work,"")) FROM evidence JOIN institutions ON institution=id').fetchone())
