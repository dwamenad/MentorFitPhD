"""Build directory-only listings from official roster cards. No benchmark inputs."""
import collections, datetime, gzip, json, re, runpy
from pathlib import Path
from urllib.parse import urljoin, urlsplit

d=runpy.run_path('tools/department-candidates.py')
h=d['helpers']
clean,norm=h['clean'],h['norm']
root=h['root']
forbidden=re.compile(r'\b(?:prior|affiliated|affiliates?|courtesy|visiting|temporary|postdoc\w*|part.time|lecturer|former|adjunct|emerit\w*|retired|deceased|honorary|in memoriam|professor of practice)\b',re.I)
rank=re.compile(r'(?:(?:Assistant|Associate|Full|Distinguished|University|Research|Teaching|Clinical|Regents.?) ){0,3}Professor(?: of [A-Z][A-Za-z &-]{2,65})?$')
labels=re.compile(r'\b(?:Professor|Prof|Dr|Directory|Staff|Faculty|Office|Contact|Meet|View|Department|University|Student|People|Website|Profile|Dean|Research|Center|School|Administration|College|Assistant|Associate|Program|Science|Studies|Education|Chair|Lecturer|Engineering|Director|About|Building|Instructor|Visiting|Read|More|Laboratory)\b',re.I)

def roster_name(raw):
    name=re.sub(r'^(?:(?:Dr|Prof|Mr|Mrs|Ms|Rev)\.? +)+','',raw)
    if ', ' in name:
        left,right=name.rsplit(', ',1)
        suffix=right.replace('.','')
        if suffix in ('MD','DO','MFA','MA','PhD','PHD','MBA','MBBS','EdD','DDS','JD','MS','MSW','MPH','DVM','PharmD','DNP','DMA','DPhil','ScD','MPA','MEd'):
            name=left
        elif not re.fullmatch(r"[A-ZÀ-Ž][a-zà-ž’'-]{1,30}(?: [A-ZÀ-Ž][a-zà-ž.’'-]*)?",right):
            return ''
        else:name=right+' '+left
    if re.search(r'\b(?:Jr|Sr|III|PhD|MD|MS|MBA|DO|MA|MFA|BS|PharmD|MBBS|DDS|EdD|MPH|DVM|Rev|Sister|Father|Emeritus|Affiliate|Ph.D|Staff|Coordinator|Chairperson|Adjunct)\b',name):return ''
    if not d['person'].fullmatch(name) or labels.search(name) or len(norm(name))<2:return ''
    return name

def cards(u,url,doc,field):
    for node in doc.xpath('//nav|//script|//style|//aside|//footer|//form|//noscript|//*[@hidden]'):
        node.drop_tree()
    heading=' '.join(doc.xpath('//title//text()|//h1//text()'))
    if forbidden.search(heading) or h['invalid'].search(heading):return
    if not re.search(r'\b(faculty|directory|people|professors)\b',heading,re.I):return
    if field.lower() not in clean(heading).lower():return
    for a in doc.xpath('//a[@href]|//h2[not(.//a)]|//h3[not(.//a)]|//h4[not(.//a)]'):
        raw=clean(a.text_content())
        name=roster_name(raw)
        if not name:continue
        link=''
        if a.tag=='a':
            try:
                link=urljoin(url,a.get('href'))
                path=urlsplit(link).path
            except ValueError:continue
            if not h['allowed'](u,link) or d['unit_landing'](link) or link.rstrip('/')==url.rstrip('/'):continue
            if not re.search(r'(?:faculty|people|profiles?|directory|staff|person|bio|/~)',path,re.I) and not d['personal_slug'](name,path):continue
        for parent in list(a.iterancestors())[:5]:
            lines=[clean(s) for s in parent.itertext() if clean(s)]
            if len(lines)>22 or forbidden.search(' '.join(lines)) or h['invalid'].search(' '.join(lines)):break
            if not any('Professor' in line for line in lines):continue
            if not link and (len(parent.xpath('.//h2|.//h3|.//h4'))!=1 or not re.search(r'person|profile|faculty|directory|card|member|staff|people',parent.get('class',''),re.I)):break
            if lines[0]!=raw or len(lines)<2 or sum('Professor' in line for line in lines)!=1:break
            if any(clean(other.text_content())!=raw and d['person'].fullmatch(clean(other.text_content())) and not labels.search(clean(other.text_content())) for other in parent.xpath('.//a[@href]') if other!=a):break
            role=re.sub(r'^(?:Department )?Chair,? +(?:and +)?','',lines[1])
            role=re.split(r'(?<=Professor)(?:;|,| and | & | - | / )',role)[0]
            if not rank.fullmatch(role):break
            if ' of ' in role and norm(role.split(' of ')[1])!=norm(field):break
            yield name,role,link
            break

def short(u,n):
    parts=norm(n)
    return (u,parts[0],parts[-1]) if parts else None

def build():
    known=set()
    for file in ['us-index','us-rosters','us-profiles','us-departments']:
        data=json.load(gzip.open(root/(file+'.json.gz')))
        for u,n,*_ in data['people'] if isinstance(data,dict) else data:known.add(short(u,n))
    for file in ['directory','profile-subjects','research-profiles']:
        for row in json.load(open(root/(file+'.json'))):
            if len(row)>10:known.add(short(row[10],row[0]))
    hosts=collections.Counter(s['host'] for s in h['schools'].values())
    candidates=collections.defaultdict(set)
    links=collections.defaultdict(set)
    for u,url,filename,field in json.load(open(h['work']/'roster-headings.json')):
        path=Path(filename)
        if hosts[h['schools'][u]['host']]!=1 or not h['allowed'](u,url) or not path.exists():continue
        if json.load(open(path.with_suffix('.json')))[0]!=url:continue
        if re.search('admissions|academics overview|students|resources|programs|general information|advising|contact|directory|administration|advisors|staff|university|about|faculty|research|alumni',field,re.I):continue
        date=datetime.datetime.fromtimestamp(path.stat().st_mtime,datetime.timezone.utc).date().isoformat()
        rows=set(cards(u,url,h['parse'](path),field))
        if len(rows)<3:continue
        for name,role,link in rows:
            key=short(u,name)
            links[link].add(key)
            if key not in known:candidates[key].add((u,name,role,field,url,link,date))
    records=[]
    for rows in candidates.values():
        if len({(n,r,f,p) for u,n,r,f,s,p,t in rows})!=1:continue
        u,n,r,f,s,p,t=min(rows)
        if not p or len(links[p])==1:records.append([u,n,r,f,s,t])
    print(len(records),'records',len(set(r[0] for r in records)),'campuses',len(set(r[4] for r in records)),'sources')
    if not records:raise ValueError('No roster evidence')
    target=root/'us-supplement.json.gz'
    tmp=target.with_suffix('.tmp')
    tmp.write_bytes(gzip.compress(json.dumps(sorted(records),ensure_ascii=False).encode(),mtime=0))
    tmp.replace(target)

if __name__=='__main__':build()
