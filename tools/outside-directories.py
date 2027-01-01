"""Build a local preview index from official department directories only.
Requires beautifulsoup4. No name, profile URL or evaluation file inputs.
"""
import argparse,concurrent.futures,datetime,hashlib,json,re,subprocess,time
from pathlib import Path
from urllib.parse import urljoin,urlsplit
from urllib.robotparser import RobotFileParser
from bs4 import BeautifulSoup

cache=Path('.cache/outside-directories')
cache.mkdir(parents=True,exist_ok=True)
agent='MentorFitPreview'
def clean(value):
    return ' '.join(value.split())

def fetch(url,delay=0):
    file=cache/hashlib.sha256(url.encode()).hexdigest()
    if file.exists() and time.time()-file.stat().st_mtime<86400:
        return file.read_bytes()
    if not url.endswith('/robots.txt'):
        time.sleep(max(.3,delay))
    options=['-L','--max-redirs','5'] if url.endswith('/robots.txt') else []
    result=subprocess.run(['curl',*options,'-s','--proto','=https','--max-time','15','--max-filesize','5000000',
                           '-A',agent,'-w','%{http_code}',url],capture_output=True)
    status=result.stdout[-3:]
    # RFC 9309 section 2.3.1.2 permits treating five redirects as unavailable.
    if url.endswith('/robots.txt') and (status==b'404' or result.returncode==47):return b''
    if result.returncode or status!=b'200':raise ValueError((url,status))
    file.write_bytes(result.stdout[:-3])
    return result.stdout[:-3]

def roster(source,page):
    sel=source['selector']
    kind=source['container']
    for tag in page.select(sel):
        name=clean(tag.get_text(' ',strip=True))
        if kind=='doctor' and not name.startswith('Dr.'):continue
        if not name:continue
        link=tag if tag.name=='a' else tag.select_one('a[href]')
        if kind=='section':
            start=tag.parent if tag.parent.name=='span' else tag
            nodes=[]
            for sibling in start.next_siblings:
                if not getattr(sibling,'name',None):continue
                if sibling.name==tag.name or sibling.select_one(sel):break
                nodes.append(sibling)
            text=clean(' '.join(n.get_text(' ') for n in nodes))
            link=next((a for n in nodes for a in n.select('a[href]') if a.text.strip()=='Biography'),None)
        else:
            card=tag if kind=='doctor' else tag.find_parent(class_=kind[1:]) if kind.startswith('.') else tag.find_parent(kind)
            if card is None:continue
            text=clean(card.get_text(' '))
            tags=card.select('.field--name-field-research-interest li')
            if not tags:tags=card.select('.field--name-field-research-interest p')
            if tags:text='Research Interests '+ '; '.join(clean(t.text) for t in tags)
        name=re.sub(r' - (?:Associate )?Chair.*$', '',name)
        if name.count(', ')==1 and len(name.split(', ')[0].split())==1:
            name=' '.join(reversed(name.split(', ')))
        name=re.sub(r'^Dr\. | OC,.*|, FRSC.*','',name).strip()
        if not 2<=len(name.split())<=7 or '@' in name:continue
        yield name,text,link.get('href','') if link else ''

def interests(text):
    match=re.search(r'\b(?:Areas of Interest|Research Interest/Specialization|Research Interests?|Research Areas?|Research Themes?|Research Focus|Teaching Division)\b[: ]*',text)
    if not match:return ''
    s=re.split(r'\b(?:Please see|Website|Group Website|Research Website|Research and Teaching|Degrees and Institutions|About|Selected Publications|Publications|Current & Upcoming|Faculty Profile|Teaching|Office|Department of|Contact Information|Awards|Courses|People Directory)\b',text[match.end():])[0]
    s=re.split(r"Master['’]s |Doctoral Level |Academic Background:",s)[0]
    if ' Profile ' in s:
        areas,profile=s.split(' Profile ',1)
        relevant=[sentence for sentence in re.split(r'(?<=[.!?]) +',profile)
                  if re.search(r'interest|research|investigat|studies|examines|focuses|explores',sentence,re.I)
                  and not re.search(r'graduated|degree|fellowship|PhD|appointed|received|earned',sentence,re.I)]
        s='; '.join([areas]+relevant)
    s=clean(s)
    if re.search(r'@|https?://|\d{3}[- ]\d{4}',s):return ''
    return s[:550].rsplit(' ',1)[0] if len(s)>550 else s

def crawl(group, *, cached_profiles=False):
    host=urlsplit(group[0]['url']).netloc
    rules=RobotFileParser()
    rules.parse(fetch('https://'+host+'/robots.txt').decode(errors='replace').splitlines())
    def page(url):
        if urlsplit(url).netloc!=host or not rules.can_fetch(agent,url):raise ValueError(url)
        return BeautifulSoup(fetch(url,rules.crawl_delay(agent) or 0),'html.parser')
    rows=[]
    for src in group:
        url=src['url']
        seen=set()
        for _ in range(12):
            if not url or url in seen:break
            seen.add(url)
            b=page(url)
            for name,text,href in roster(src,b):
                if re.search('emerit|adjunct|visiting professor|retired',text[:130],re.I):continue
                profile=urljoin(url,href).replace('http://','https://')
                if urlsplit(profile).netloc!=host:profile=url
                bio=section=''
                # A roster link is not evidence of the identity behind an opaque CMS ID.
                if re.search(r'/node/\d+/?$',profile):profile=url
                cached=(cache/hashlib.sha256(profile.encode()).hexdigest())
                available=not cached_profiles or (cached.exists() and time.time()-cached.stat().st_mtime<86400)
                if available and profile!=url and not interests(text) and (not src.get('facultyList') or src.get('follow')):
                    try:
                        doc=page(profile)
                        specific=doc.select_one('.field--name-field-research-interests')
                        if specific:
                            section=interests('Research Interests '+'; '.join(clean(a.text) for a in specific.select('.field__item')))
                        for heading in doc.select('.people-about h2'):
                            if clean(heading.text).lower()=='research interests':
                                section=interests('Research Interests '+' '.join(clean(el.get_text(' ')) for el in heading.find_next_siblings() if el.name in ['p','ul']))
                                break
                        for heading in doc.select('.grid_9 h2,.grid_9 h3,.grid_9 h4'):
                            if clean(heading.text).lower()=='research':
                                paragraph=heading.find_next_sibling('p')
                                if paragraph:section=interests('Research Interests '+clean(paragraph.text))
                                break
                        for heading in doc.select('article h2'):
                            if clean(heading.text)=='Research':
                                section=interests('Research Interests '+clean(heading.parent.get_text(' '))[8:])
                                break
                        body=doc.select_one('main, .grid_9') or doc
                        bio=clean(body.get_text(' ',strip=True))
                        if doc.h1 and clean(doc.h1.text) in bio:
                            bio=clean(' '.join(doc.h1.find_all_next(string=True)))
                    except ValueError as e:print('skipped',e,flush=True)
                title=text[:160] if 'Professor' in text[:160] else bio[:350]
                if (not src.get('facultyList') and not re.search(r'\bProfessor\b',title)) or re.search('emerit|adjunct|retired|visiting professor',title,re.I):continue
                area=interests(text) or section or interests(bio)
                rows.append(dict(name=name,institution=src['institution'],country=src['country'],department=src['department'],
                    source=url,profile=profile if bio or src.get('facultyList') else url,area=area))
            nxt=next((a for a in b.select('a[href]') if 'Next page' in a.text),None)
            url=urljoin(url,nxt['href']) if nxt else ''
        total=sum(1 for r in rows if r['source'].split('?')[0]==src['url'].split('?')[0])
        if not total:raise ValueError('Empty directory: '+src['url'])
        print(src['url'],total,flush=True)
    return rows

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cached-profiles',action='store_true',help='Only use fresh cached pages for individual biographies')
    args=parser.parse_args()
    groups={}
    for s in json.loads(Path('tools/outside-directories.json').read_text()):
        groups.setdefault(urlsplit(s['url']).netloc,[]).append(s)
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        rows=[r for batch in pool.map(lambda group:crawl(group,cached_profiles=args.cached_profiles),groups.values()) for r in batch]
    dest=Path('.data/mentorfit/outside.json')
    dest.parent.mkdir(parents=True,exist_ok=True)
    tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(checked=datetime.datetime.now(datetime.timezone.utc).date().isoformat(),rows=rows),ensure_ascii=False))
    tmp.replace(dest)
