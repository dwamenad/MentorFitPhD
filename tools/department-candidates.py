"""Stage campus directory appointments from cached official department lists.

Run after enrich-us.py resume. No benchmark data or network access. Source
review is separate from extraction. Repeated names and shared domains are
withheld. Never infer doctoral eligibility or recruiting status here.
"""
from pathlib import Path
import collections, csv, datetime, gzip, hashlib, json, re, runpy, sys
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

helpers = runpy.run_path(str(Path(__file__).with_name('enrich-us.py')))
work, schools, root = (helpers[k] for k in ('work','schools','root'))
clean, norm, allowed = (helpers[k] for k in ('clean','norm','allowed'))
appointment = re.compile(r'^(?:(?:Assistant|Associate|Full|Distinguished|Research|Clinical|Teaching) ){0,2}Professor (?:of|in) ([A-Z][a-zA-Z &-]{4,75})$')
bad = re.compile(r'\b(?:emerit\w*|former|visiting|adjunct|retired|memorial|deceased|honorary|chair|coordinator|director|practice|teaching|residence|department|college|professor|program|school|university|instruction|staff|and$|of$)\b', re.I)
person = re.compile(r"[A-ZÀ-Ž][a-zA-ZÀ-ž'’.-]+(?: (?:[A-ZÀ-Ž][a-zA-ZÀ-ž'’.-]*|de|van|von|del)){1,4}")

def profile_key(link):
    # CMS front-controller aliases share the same campus and full profile path.
    return link.rstrip('/').replace('/index.php/','/',1)

def structured_cards(unit,url,doc):
    # CMS profile cards may store their target as a data attribute. Keep each
    # role and its department in the same nested position, never the whole page.
    headings=[clean(t).lower() for t in doc.xpath('//h1/text()')]
    for card in doc.xpath('//*[@data-entity-path or @data-profile-url or @itemtype="https://schema.org/Person" or @itemtype="http://schema.org/Person"]'):
        schema=card.get('itemtype','').endswith('/Person')
        names=card.xpath('.//*[@itemprop="name"]' if schema else './/h2 | .//h3 | .//h4')
        if len(names)!=1 or helpers['invalid'].search(card.text_content()):continue
        name=clean(names[0].text_content())
        if not person.fullmatch(name) or bad.search(name):continue
        try:
            targets=card.xpath('.//a[@itemprop="url"]/@href') if schema else [card.get('data-entity-path') or card.get('data-profile-url')]
            if len(targets)!=1 or not targets[0]:continue
            link=urljoin(url,targets[0])
            path=urlsplit(link).path
        except ValueError:continue
        if not allowed(unit,link) or link==url or not norm(name) or norm(name)[-1] not in helpers['url_words'](path):continue
        pairs={}
        for node in card.xpath('.//*[@class="position__secondary-label" or @itemprop="department" or @itemprop="workLocation"]'):
            field=clean(node.text_content())
            if not re.fullmatch(r'[A-Z][A-Za-z ,&-]{3,75}',field) or bad.search(field):continue
            if node.get('itemprop')=='workLocation':
                # A location alone may be a building. Require discipline terms in the page heading.
                heading=norm(' '.join(doc.xpath('//title/text()|//h1/text()')))
                if 'faculty' not in heading or len(set(norm(field)) & set(heading) - {'and','of','the'})<2:continue
            group=node.getparent()
            if len(group.xpath('.//*[@class="position__secondary-label" or @itemprop="department" or @itemprop="workLocation"]'))!=1:continue
            for title in group.xpath('.//*[@class="position__title" or @itemprop="jobTitle"]'):
                role=clean(title.text_content())
                endowed=re.fullmatch(r"(?:[A-Z][a-zA-Z.'-]+ ){2,5}Professor",role)
                if endowed and not bad.search(role.removesuffix('Professor')) and not re.search(r'\b(?:Acting|Courtesy|Affiliate|Affiliated|Part|Temporary|Honorary|Adjunct|Visiting|Retired)\b',role):
                    pairs.setdefault(field,role)
                if re.fullmatch(r'(?:(?:Assistant|Associate|Full) )?(?:(?:Clinical|Teaching|Research|Distinguished(?: University)?) )?Professor(?: - Instructional)?(?: and (?:(?:Department|Graduate|Associate) Chair|(?:Assistant )?Director of [A-Za-z0-9+ ]{3,85}|[A-Za-z ]+ Faculty Advisor))?',role):
                    pairs.setdefault(field,role)
        if len(pairs)>1:
            pairs={field:role for field,role in pairs.items() if any(title in
                (field.lower(), 'department of '+field.lower(),field.lower()+' department directory') for title in headings)}
        if len(pairs)==1:
            field,role=pairs.popitem()
            yield name,role,field,link

def personal_slug(name,path):
    # Require a surname token or a complete first-name/initial + surname
    # slug. Substrings such as "lee" in "college" are not corroboration.
    parts=norm(name)
    if len(parts)<2 or len(parts[-1])<3:return False
    leaf=re.sub(r'\.(?:php|html?|aspx?)$', '',path.rstrip('/').split('/')[-1],flags=re.I)
    slug=helpers['url_words'](leaf)
    first,last=parts[0],parts[-1]
    return last in slug or ''.join(slug) in {first+last,first[0]+last,last+first,last+first[0]}

def mapped_cards(unit,url,doc,labels):
    # Navigation is only a hint. Require the department in the page heading
    # or within the same individual card. Keep labels from adjacent cards out.
    fields=set()
    for label in labels:
        field=re.sub(r'^(?:Department|School|Division) of ','',clean(label),flags=re.I)
        if not re.fullmatch(r'[A-Z][A-Za-z ,&-]{3,69}',field) or bad.search(field):continue
        if re.search(r'faculty|directory|people|undergraduate|graduate|admissions|academic units|student|programs?|staff|overview|majors|careers|apply|contact|about|learn more|^research$',field,re.I):continue
        fields.add(field)
    if not fields:return
    headings=[clean(x.text_content()) for x in doc.xpath('//title|//h1')]
    def tokens(s):return ' '+' '.join(norm(s.replace('&',' and ')))+' '
    backed={f for f in fields if any(tokens(f) in tokens(title) for title in headings)}
    for a in doc.xpath('//a[@href]'):
        raw=clean(a.text_content())
        name=re.sub(r'^(?:Prof|Dr)\.? +','',raw)
        name=re.sub(r',? (?:Ph\.?D\.?|M\.?D\.?|MFA|MBA)$','',name)
        # Inverted names and degree suffixes occur on many faculty indexes.
        name=re.sub(r', (?:D\.?M\.?A\.?|M\.?A\.?|Ed\.?D\.?|PharmD)$','',name)
        inverted=re.fullmatch(r"([A-ZÀ-Ž][a-zA-ZÀ-ž'’.-]+), ([A-ZÀ-Ž][a-zA-ZÀ-ž'’.-]+(?: [A-ZÀ-Ž][a-zA-ZÀ-ž'’.-]*)?)",name)
        if inverted:name=inverted[2]+' '+inverted[1]
        if not person.fullmatch(name) or bad.search(name) or len(norm(name))<2:continue
        if re.search(r'\b(?:Faculty|Research|Website|Profile|Meet|Directory|Office|Staff|View|More|About|Contact|Student|People|Administration|Dean|Professor|Dr)\b',name):continue
        try:
            link=urljoin(url,a.get('href'))
            parts=urlsplit(link)
        except ValueError:continue
        if not allowed(unit,link) or parts.query or link.rstrip('/')==url.rstrip('/'):continue
        if parts.fragment or not personal_slug(name,parts.path):continue
        for el in list(a.iterancestors())[:5]:
            lines=[clean(s) for s in el.itertext() if clean(s)]
            if len(lines)>20 or helpers['invalid'].search(' '.join(lines)):break
            if not any('Professor' in line for line in lines):continue
            if sum('Professor' in line for line in lines)>2 or any(re.search(r'\b(?:part.time|courtesy|affiliate|temporary|in memoriam)\b',line,re.I) for line in lines):break
            indices=[i for i,line in enumerate(lines) if line==raw]
            if len(indices)==2 and indices[1]==indices[0]+1:indices=indices[1:]
            if len(indices)!=1:break
            tail=lines[indices[0]+1:]
            if tail and re.fullmatch(r'(?:Ph\.?D\.?|M\.?D\.?|MFA|MBA)',tail[0]):tail=tail[1:]
            if not tail:break
            if tail[0].lower() in ('he/him','she/her','they/them','he/him/his','she/her/hers','position title','title/position','job title','position','title','academic title'):tail=tail[1:]
            if not tail:break
            role=re.sub(r'^(?:Chair and |Department Chair; )|(?: / (?:Department )?Chair(?:person)?| & Chair)$','',tail[0])
            role=re.sub(r'^\(([^()]+)\)$',r'\1',role)
            role=re.sub(r'^(?:Department Head|Department Chair|Chair), +','',role)
            role=re.sub(r'(?<=Professor)(?:,? (?:and )?(?:Director|Chair|Department Head|Associate Chair)\b.*)$','',role)
            # A comma-delimited specialization must agree with the mapped discipline.
            if ',' in role:
                role,subject=role.split(',',1)
                if not any(tokens(f)==tokens(subject) for f in fields):break
                tail=[role,subject]+tail[1:]
            if role.startswith('Clinical Associate '):role=role.replace('Clinical Associate ','Associate Clinical ')
            if role.startswith('Research Associate '):role=role.replace('Research Associate ','Associate Research ')
            # Some CMS cards repeat the department after the rank. Only
            # strip it when it agrees with the independently backed heading.
            explicit=appointment.fullmatch(role)
            if explicit and any(tokens(f)==tokens(explicit[1]) for f in backed):
                role=role[:role.index('Professor')+len('Professor')]
            if not re.fullmatch(r'(?:(?:Assistant|Associate|Full) )?(?:(?:Research|Teaching|Clinical|Distinguished|University) )?Professor(?: and (?:Department Chair|Director of Graduate Studies|Associate Chair))?',role):break
            local={f for f in fields if any(tokens(f)==tokens(t) for t in tail[1:3])}
            evidence=local or backed
            if len(evidence)==1:
                yield name,role,next(iter(evidence)),link
            break

def unit_landing(link):
    path=re.sub(r'/index\.html?$','',urlsplit(link).path.rstrip('/'),flags=re.I)
    return not path or bool(re.search(r'/(?:departments?|schools?|colleges?|divisions?|programs?|subjects?|degrees|majors)/[^/]+$|/(?:faculty|directory|people|staff|departments|programs|about|home)$',path,re.I))

def extract(unit, url, doc, labels=()):
    for row in extract_cards(unit,url,doc,labels):
        if not unit_landing(row[3]) and norm(row[0])!=norm(row[2]) and not re.search(
                r'\b(?:science|sciences|engineering|department|faculty|school|college|administration|program|research|laboratory|lab|university|office|directory|biology|psychology|economics|mathematics|physics|chemistry|studies)\b',row[0],re.I):
            yield row

def extract_cards(unit, url, doc, labels=()):
    if re.search(r'(?i)(?:^|[/_-])(?:past|previous|archives?|former|retired|emerit\w*|in-memoriam|deceased|visiting|adjunct|alumni)(?:[./_-]|$)',urlsplit(url).path):return
    if re.search(r'\b(?:past|previous|archived|former|retired|emerit\w*|deceased|in memoriam)\b',' '.join(doc.xpath('//title//text()|//h1//text()')),re.I):return
    for node in doc.xpath('//nav|//script|//style|//aside|//footer|//form|//noscript|//*[@hidden]'):
        node.drop_tree()
    if helpers['invalid'].search(' '.join(doc.xpath('//title/text()|//h1/text()'))):
        return
    yield from structured_cards(unit,url,doc)
    if labels:yield from mapped_cards(unit,url,doc,labels)
    # Only use an explicit department heading on the listing itself.
    fields=set()
    for label in doc.xpath('//title/text()|//h1/text()'):
        for part in re.split(r'\s+[|–—:-]\s+',clean(label)):
            match=re.fullmatch(r'Department of ([A-Z][A-Za-z &-]{3,64})',part)
            if match and not bad.search(match[1]) and not re.search(r'faculty|people|directory|about|members|contact',part,re.I):
                fields.add(match[1])
    main = (doc.xpath('//main') or [doc])[0]
    for anchor in main.xpath('.//a[@href]'):
        text=clean(anchor.text_content())
        if 'Professor' in text:
            text=next((clean(t) for t in anchor.itertext() if clean(t)), '')
        name = re.sub(r'^(?:About |Meet )?(?:Dr|Mr|Mrs|Ms)\.? +', '', text).split(',')[0]
        name = re.sub(r' (?:M\.?D\.?|Ph\.?D\.?)$', '', name)
        if re.match(r'^(?:About|Meet|View|Contact|Visit|Learn) ', name):
            continue
        if not person.fullmatch(name) or bad.search(name) or re.search(r"\b(?:Dean|Acting|Faculty|Associate|Assistant|Director|Office|Profile)\b",name) or not norm(name) or len(norm(name)[0])<2:
            continue
        try:
            link = urljoin(url,anchor.get('href'))
        except ValueError:
            continue
        if link == url or not allowed(unit,link) or norm(name)[-1] not in helpers['url_words'](urlsplit(link).path):
            continue
        # Require a single name immediately followed by a discipline-bearing
        # appointment in the same small card. Do not cross adjacent cards.
        for parent in [anchor]+list(anchor.iterancestors())[:4]:
            lines = [clean(t) for t in parent.itertext() if clean(t)]
            if len(lines)>18 or helpers['invalid'].search(' '.join(lines)):
                break
            if len(lines)<2 or name not in lines[0]:
                continue
            m=appointment.fullmatch(lines[1])
            if m and not bad.search(m[1]) and len(m[1].split())<=7:
                yield name, lines[1], m[1], link
            elif len(fields)==1 and re.fullmatch(r'(?:(?:Assistant|Associate|Full|Distinguished) )?Professor',lines[1]):
                yield name, lines[1], next(iter(fields)), link
            break

def main():
    hosts=collections.Counter(s['host'] for s in schools.values())
    candidates=collections.defaultdict(dict)
    known=set()
    generic=set()
    for file in ['us-rosters','us-index']:
        for unit,n,role,field,index,*confirmed in json.load(gzip.open(root/(file+'.json.gz')))['people']:
            key=unit,tuple(norm(n))
            if field in ('University faculty','Faculty roster') and not any(confirmed):
                generic.add(key)
            else:
                known.add(key)
    for unit,n,*_ in json.load(gzip.open(root/'us-profiles.json.gz')):
        known.add((unit,tuple(norm(n))))
    for file in ['directory','research-profiles','profile-subjects']:
        for row in json.loads((root/(file+'.json')).read_text()):
            if len(row)>10:known.add((row[10],tuple(norm(row[0]))))
    scanned=0
    directories=collections.defaultdict(dict)
    for queue in [work/'departments.json',*sorted(work.glob('campus-wave-*.json'))]:
        for unit,pairs in json.loads(queue.read_text()).items():
            directories[unit].update((url, None) for url,_ in pairs)
    # Consume the discovery maps directly. A successful fetch need not have
    # been in one of the older crawl-wave manifests.
    manifest=work/'academic-paths.json'
    if manifest.exists():
        for unit,pages in json.loads(manifest.read_text()).items():
            for url,item in pages.items():
                if item['kind']=='directory':directories[unit].setdefault(url,None)
    edges=work/'department-links.json'
    if edges.exists():
        for unit,_,url,_ in json.loads(edges.read_text())['links']:
            directories[unit].setdefault(url,None)
    labels=collections.defaultdict(set)
    gap=work/'gap-links.json'
    if gap.exists():
        for unit,dept,url,title in json.loads(gap.read_text()):
            directories[unit].setdefault(url,None)
            labels[unit,url].add(title)
    departments=work/'gap-departments.json'
    if departments.exists():
        for unit,dept,url,title in json.loads(departments.read_text()):
            directories[unit].setdefault(url,None)
            labels[unit,url].add(title)
    content=work/'campus-content.json'
    if content.exists():
        for unit,url,filename in json.loads(content.read_text()):
            path=Path(filename)
            if path.parent in (work/unit,helpers['cache']/unit) and re.fullmatch('[a-f0-9]{32,64}',path.name):
                directories[unit].setdefault(url,filename)
    # A roster can be observed without a department edge (independent sites
    # and centrally managed people indexes). Use its own heading as evidence.
    headings=work/'roster-headings.json'
    if headings.exists():
        for unit,url,filename,label in json.loads(headings.read_text()):
            path=Path(filename)
            if path.parent not in (work/unit,helpers['cache']/unit) or not re.fullmatch('[a-f0-9]{32,64}',path.name):continue
            directories[unit][url]=filename
            labels[unit,url].add(label)
    target=root/'us-departments.json.gz'
    previous=json.load(gzip.open(target)) if target.exists() else []
    incremental='--mapped-only' in sys.argv
    if incremental:
        if not labels or not previous:raise ValueError('Mapped pass requires a baseline and gap manifests')
        for row in previous:
            candidates[row[0],tuple(norm(row[1]))][profile_key(row[5])]=row
    diagnostics=[]
    for unit,pairs in directories.items():
        if hosts[schools[unit]['host']]!=1:continue
        for url in pairs:
            if incremental and (unit,url) not in labels:continue
            path=Path(pairs[url]) if pairs[url] else work/unit/hashlib.sha256(url.encode()).hexdigest()
            if not (allowed(unit,url) and path.exists() and path.with_suffix('.json').exists()):continue
            if b'professor' not in path.read_bytes().lower():
                if (unit,url) in labels:diagnostics.append((unit,url,'no professor title',0))
                continue
            scanned+=1
            try:
                doc=helpers['parse'](path)
                if pairs[url]:
                    heading=' '.join(doc.xpath('//title/text()|//h1//text()'))
                    if not re.search(r'\b(faculty|people|professors|directory|academic staff)\b',heading,re.I):continue
                rows=list(extract(unit,url,doc,labels[unit,url]))
            except (ValueError,ParserError):
                if (unit,url) in labels:diagnostics.append((unit,url,'parse failure',0))
                continue
            if (unit,url) in labels:diagnostics.append((unit,url,'candidates' if rows else 'no supported card',len(set(rows))))
            date=datetime.datetime.fromtimestamp(path.stat().st_mtime,datetime.timezone.utc).date().isoformat()
            for name,role,field,link in rows:
                key=unit,tuple(norm(name))
                if key in generic and (len(key[1])<2 or not personal_slug(name,urlsplit(link).path)):continue
                if key not in known:
                    candidates[key].setdefault(profile_key(link),[unit,name,role,field,url,link,date])
    with (work/'mapped-extraction.csv').open('w',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['unit','url','state','candidates'])
        writer.writerows(diagnostics)
    prior={(r[0],tuple(norm(r[1]))):r for r in previous}
    # Withhold ambiguous middle-name variants, never merge namesakes.
    short=collections.Counter((u,n[0],n[-1]) for u,n in known|generic|set(candidates) if len(n)>=2)
    out=[]
    with (work/'department-conflicts.csv').open('w',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['IPEDS','Name','Role','Field','Directory','Profile','Checked'])
        for key,options in candidates.items():
            u,n=key
            if incremental and key not in prior and (len(n)<2 or short[u,n[0],n[-1]]>1):
                writer.writerows(options.values())
                continue
            if len(options)==1:
                out.append(next(iter(options.values())))
            else:
                writer.writerows(options.values())
                # Preserve only an independently re-extracted existing listing.
                old=prior.get(key)
                if old and any(r[:6]==old[:6] for r in options.values()):out.append(old)
    out.sort()
    counts=collections.Counter(profile_key(r[5]) for r in out)
    old_links={profile_key(r[5]) for r in previous}
    out=[r for r in out if counts[profile_key(r[5])]==1 or
         (incremental and profile_key(r[5]) in old_links and prior.get((r[0],tuple(norm(r[1]))))==r)]
    runpy.run_path('tools/department-subjects.py')['enrich'](out)
    if '--snapshot' in sys.argv:
        keys={(r[0],tuple(norm(r[1]))) for r in out}
        if any((r[0],tuple(norm(r[1]))) not in keys for r in previous):
            raise ValueError('Prior identities missing. Review the candidate diff before replacing the snapshot.')
        if not out:raise ValueError('Refusing an empty snapshot')
        tmp=target.with_suffix('.tmp')
        tmp.write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False).encode(),mtime=0))
        tmp.replace(target)
    with (work/'department-candidates.csv').open('w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['IPEDS','Name','Role','Field','Directory','Profile','Checked'])
        writer.writerows(out)
    print(scanned,len(out),len({r[0] for r in out}))

if __name__=='__main__':main()
