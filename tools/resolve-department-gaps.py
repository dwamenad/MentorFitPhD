"""Process a frozen coverage queue. Never import evaluation inputs."""
import argparse,collections,csv,json,re,runpy
from pathlib import Path
from urllib.parse import urlsplit,urljoin
from lxml.etree import ParserError
d=runpy.run_path('tools/discover-departments.py')
h,w,key=d['h'],d['work'],d['key']
hosts=collections.Counter(s['host'] for s in h['schools'].values())

def safe(unit,url):
    return hosts[h['schools'][unit]['host']]==1 and h['allowed'](unit,url)

def resolve(unit,url):
    seen=set()
    for _ in range(3):
        path=key(unit,url)
        redirect=path.with_suffix('.redirect')
        if path.exists() or not redirect.exists():break
        dest=redirect.read_text()
        if not safe(unit,dest) or dest in seen or urlsplit(dest).query:break
        seen.add(url)
        url=dest
    return url

def retrieve(urls,fetch):
    pending=set(urls)
    for _ in range(4):
        tasks=collections.defaultdict(dict)
        for unit,original in sorted(pending):
            url=resolve(unit,original)
            path=key(unit,url)
            if safe(unit,url) and not path.exists() and not path.with_suffix('.attempt').exists():
                tasks[unit][url]=''
        if not tasks or not fetch:break
        print('Fetching',sum(map(len,tasks.values())),flush=True)
        h['fetch'](1000,{u:list(v.items()) for u,v in tasks.items()})
        pending={(u,url) for u,items in tasks.items() for url in items if key(u,url).with_suffix('.redirect').exists()}

def directory_query(query):
    return not query or bool(re.fullmatch(r'(?:page=\d{1,2}|_sfm_affiliation=Faculty|view=facstaffteams&id=\d+&listingType=default)',query))

def links(unit,url,label):
    path=key(unit,url)
    if not path.exists():return
    try:doc=h['parse'](path)
    except (ValueError,ParserError):return
    source=urlsplit(url)
    parts=set(h['norm'](label))-set('the department school college of and studies program programs'.split())
    for a in doc.xpath('//a[@href and not(ancestor::footer)]'):
        try:
            target=urljoin(url,a.get('href')).split('#')[0]
            dest=urlsplit(target)
        except ValueError:continue
        if target==url or not safe(unit,target) or not directory_query(dest.query):continue
        title=h['clean'](a.text_content())
        if len(title)>90 or re.search(r'intranet|past[- /]faculty|archive|emerit|former|adjunct|retired|alumni|visiting|news|openings|resources|awards|jobs|student',target+' '+title,re.I):continue
        is_roster=re.search(r'\b(?:faculty(?: (?:and|&) staff| members| profiles| directory| listing| and research staff)?|professors|people)$',title,re.I)
        if not is_roster and d['priority'](target,title) not in (0,1) and not re.fullmatch(r'(?:meet (?:the |our )?|our |full.time |core |department )?(?:faculty(?: and staff| & staff| profiles| directory| listing)?|people|professors|academic staff)',title,re.I):continue
        tokens=set(h['url_words'](dest.hostname+' '+dest.path)+h['norm'](title))
        same=source.hostname==dest.hostname
        base=re.sub(r'/(?:index|home|default)\.[^/]+$','',source.path.rstrip('/'),flags=re.I)
        nested=same and base and dest.path.startswith(base+'/')
        if same and is_roster and base.count('/')>=2 and dest.path.startswith(base.rsplit('/',1)[0]+'/') and re.fullmatch(r'(?:people|faculty|directory|faculty-staff)/?',dest.path[len(base.rsplit('/',1)[0])+1:]):nested=True
        dedicated=same and source.hostname.removeprefix('www.')!=h['schools'][unit]['host'] and not source.path.strip('/')
        if re.search(r'/(?:19|20)\d{2}/|(?:spring|fall|summer)-?20\d{2}',target,re.I):continue
        if nested or dedicated or (parts and parts.issubset(tokens)):yield target,title

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--fetch',action='store_true')
    opts=parser.parse_args()
    with (opts.folder/'coverage-gaps.csv').open() as f:rows=list(csv.DictReader(f))
    with (opts.folder/'department-paths.csv').open() as f:known=list(csv.DictReader(f))
    scope={(r['unit'],r['department_url']) for r in rows}
    names={(r['unit'],r['department_url']):r['department'] for r in rows}
    # Retry previous transient failures once per run, never robots or rate-limit decisions.
    if opts.fetch:
        history=w/'fetch-outcomes.jsonl'
        last={}
        if history.exists():
            for line in history.open():
                _,u,url,status=json.loads(line)
                last[u,url]=status
        failed=scope|{(r['unit'],r['directory']) for r in known if (r['unit'],r['department_url']) in scope and r['directory']}
        retry=collections.defaultdict(list)
        for u,src in sorted(failed):
            url=resolve(u,src)
            if safe(u,url) and not key(u,url).exists() and last.get((u,url)) in ('ReadTimeout','ConnectTimeout','ConnectionError','HTTP 502','HTTP 503','HTTP 504'):
                retry[u].append((url,''))
        if retry:h['fetch'](8,retry)
    retrieve(scope,opts.fetch)
    print(len(scope),'gaps',sum(key(u,resolve(u,url)).exists() for u,url in scope),'department pages available',flush=True)
    edges=collections.defaultdict(dict)
    for r in known:
        pair=r['unit'],r['department_url']
        if pair in scope and r['directory']:edges[pair][r['directory']]='Faculty'
    for r in rows:
        pair=r['unit'],r['department_url']
        if not safe(*pair):continue
        unit,dept=pair
        url=resolve(unit,dept)
        for target,title in links(unit,url,r['department']):edges[pair][target]=title
    retrieve(((unit,url) for (unit,dept),urls in edges.items() for url in urls),opts.fetch)
    # Follow one level of explicitly linked faculty subdirectories from directory pages.
    children=set()
    for (unit,dept),urls in edges.items():
        for url in list(urls):
            src=resolve(unit,url)
            if not key(unit,src).exists():continue
            for target,title in links(unit,src,names[unit,dept]):
                if target==dept or target in urls:continue
                if not re.fullmatch(r'(?:core |all |full.time |tenure.track |our |department |research )?faculty(?: members| directory| and staff)?',title,re.I):continue
                urls[target]=title
                children.add((unit,target))
    retrieve(children,opts.fetch)
    path=w/'gap-links.json'
    old=json.loads(path.read_text()) if path.exists() else []
    merged={(u,dept,url):label for u,dept,url,label in old if (u,dept) not in scope}
    for (unit,dept),urls in edges.items():
        for url in urls:
            destination=resolve(unit,url)
            if safe(unit,destination) and destination!=dept and not re.search(r'past[-/]faculty|archive|former[-/]faculty',destination,re.I):
                merged[unit,dept,destination]=names[unit,dept]
    aliases=[[u,url,resolve(u,url),names[u,url]] for u,url in sorted(scope) if safe(u,url)]
    prior=w/'gap-departments.json'
    if prior.exists():aliases.extend(row for row in json.loads(prior.read_text()) if tuple(row[:2]) not in scope)
    (w/'gap-departments.json').write_text(json.dumps(aliases))
    path.write_text(json.dumps([[*k,v] for k,v in sorted(merged.items())]))
    print(len(merged),'observed paths')
if __name__=='__main__':main()
