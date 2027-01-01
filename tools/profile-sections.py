"""Screen individual university pages independently of search results."""
import json,re,runpy,datetime,concurrent.futures
from pathlib import Path
h=runpy.run_path('tools/enrich-us.py')
work=h['work']
excluded=set(json.load(open(work/'ambiguous-hosts.json')))
def page(p):
    u=p.parent.name
    url,_=json.loads(p.read_text())
    f=p.with_suffix('')
    if url in excluded or not f.exists() or not h['allowed'](u,url):return
    raw=f.read_bytes()
    if len(raw)>2000000 or b'professor' not in raw.lower():return
    try:doc=h['parse'](f)
    except (ValueError,TypeError):return
    title=' '.join(doc.xpath('//title/text()'))
    for el in doc.xpath('//script|//style|//nav|//footer|//svg|//noscript|//aside|//*[@hidden]'):el.drop_tree()
    main=(doc.xpath('//main|//*[@role="main"]') or [doc])[0]
    lines=[h['clean'](t) for t in main.itertext() if h['clean'](t)]
    for el in main.xpath('.//h1|.//h2')[:5]:
        name=re.split(r',|\s+(?:Ph\.?D|MD|EdD|MBA|MFA|JD)\b|\s+[|–—-]\s+',h['clean'](el.text_content()))[0]
        name=re.sub(r'^Dr\.? ','',name)
        if not re.fullmatch(r"[A-Z][a-zA-Z’'-]+ (?:[A-Z][a-zA-Z.-]* ){0,2}[A-Z][a-zA-Z’'-]{2,}",name):continue
        first,last=h['norm'](name)[::len(name.split())-1][:2] if len(h['norm'](name))==len(name.split()) else ('','')
        if not first or last not in h['url_words'](url) or not {first,last}<=set(h['norm'](title)):continue
        j=next((i for i,t in enumerate(lines[:90]) if t.startswith(name)),None)
        if j is None:continue
        near=lines[j:j+10]
        if re.search('emerit|retired|visiting|adjunct|in memoriam|former professor',' '.join(near),re.I):continue
        role=next((m[0] for t in near if (m:=re.match(r'(?:(?:Assistant|Associate|Full|Clinical|Research|Distinguished|Teaching) )*Professor\b',t)) and len(t)<110),None)
        if not role:continue
        date=datetime.datetime.fromtimestamp(f.stat().st_mtime,datetime.timezone.utc).date().isoformat()
        return [u,name,role,url,date,lines[j:j+150]]
if __name__=='__main__':
    with concurrent.futures.ProcessPoolExecutor(6) as pool,open('.cache/sections.ndjson','w') as out:
        for row in pool.map(page,sorted(work.glob('[0-9]*/*.json')),chunksize=80):
            if row:print(json.dumps(row),file=out)
