"""Complement chronological discovery with a bounded sample of research articles."""
import os,runpy,time,requests,datetime,json,sys
a=runpy.run_path('tools/institution-authors.py')
def expand(db,limit=197,fetch=requests.get):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS article_samples(id TEXT PRIMARY KEY,checked TEXT,works INTEGER);
    CREATE TABLE IF NOT EXISTS article_text(work TEXT PRIMARY KEY,abstract TEXT,expires TEXT);
    """)
    cutoff=(a['now']()-datetime.timedelta(days=25)).isoformat()
    ids=db.execute("""SELECT i.id FROM institutions i LEFT JOIN article_samples s USING(id)
        WHERE unit IS NOT NULL AND (s.checked IS NULL OR s.checked<?) ORDER BY s.checked,i.id""",(cutoff,)).fetchall()
    for (iid,) in ids[:limit]:
        if not a['ready'](db):return False
        params={'filter':'institutions.id:'+iid.split('/')[-1]+',type:article,has_abstract:true,is_retracted:false,from_publication_date:2022-01-01',
                'sort':'cited_by_count:desc','select':'id,display_name,publication_year,authorships,abstract_inverted_index','per_page':100}
        if os.getenv('OPENALEX_API_KEY'):params['api_key']=os.environ['OPENALEX_API_KEY']
        for attempt in range(3):
            try:
                r=fetch('https://api.openalex.org/works',params=params,timeout=45,allow_redirects=False)
                if r.status_code<500:break
            except requests.RequestException:
                if attempt==2:return False
            time.sleep(2**attempt)
        if r.status_code!=200:
            a['pause'](db,r)
            print('OpenAlex',r.status_code);return False
        now=a['now']()
        end=(now+datetime.timedelta(days=30)).isoformat()
        works=r.json()['results']
        accepted=0
        with db:
            for work in works:
                matched=False
                for byline in work.get('authorships') or []:
                    for inst in byline.get('institutions') or []:
                        if inst.get('id')!=iid:continue
                        a['record'](db,byline.get('author') or {},inst,work,now.isoformat(),end)
                        matched=True
                if matched:
                    accepted+=1
                    words=sorted((idx,word) for word,indices in (work.get('abstract_inverted_index') or {}).items() for idx in indices if idx<300)
                    db.execute('INSERT OR REPLACE INTO article_text VALUES(?,?,?)',(work['id'],' '.join(w for _,w in words),end))
            db.execute('INSERT OR REPLACE INTO article_samples VALUES(?,?,?)',(iid,now.isoformat(),accepted))
            db.execute('DELETE FROM article_text WHERE expires<=?',(now.isoformat(),))
        print(iid,len(works),accepted,flush=True)
        time.sleep(.3)
    return True
if __name__=='__main__':
    if not expand(a['connect']()):sys.exit(1)
