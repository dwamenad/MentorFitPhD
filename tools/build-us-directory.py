"""Rebuild the public US directory from checksum-pinned sources. Python 3.12 + beautifulsoup4 + lxml."""
import csv, io, re, json, hashlib, zipfile, sys, subprocess
from pathlib import Path
from collections import defaultdict,Counter
from bs4 import BeautifulSoup
from datetime import date
root=Path('server/faculty')
cache=Path('.cache/us')
cache.mkdir(parents=True,exist_ok=True)
manifest=json.loads(Path('tools/us-directory-sources.json').read_text())
checked=manifest['checked']
schools={s['id']:s for s in json.loads((root/'us-schools.json').read_text())}
def load(k):
    item=manifest['files'][k]
    p=cache/k
    if not p.exists() and k.startswith('nsf'):raise ValueError('Run node tools/download-nsf.mjs '+k[3:7])
    if not p.exists():
        subprocess.run(['curl','-fsSL','--proto','=https','--proto-redir','=https','--max-time','180',item['url'],'-o',str(p)],check=True)
    if hashlib.sha256(p.read_bytes()).hexdigest()!=item['sha256']:
        raise ValueError('Source changed; inspect before refreshing '+k)
    return p
def clean(x):
    return ' '.join(x.split()).strip(' ,;.')
def rev(n):
    a,_,b=n.partition(',')
    return clean(b+' '+a)
def safe(n):
    return 3<len(n)<80 and ' ' in n and not re.search(r'[0-9@<>;/=()]|https?:|unknown|^and |^the ',n,re.I)
def records(i,s):
    if i==0:
        for p in s.select('.keeptogether p'):
            a=list(p.stripped_strings)
            if len(a)>=2 and a[0].count(',')>=2:
                last,given,role=a[0].split(',',2)
                yield given+' '+last,role,a[1]
    elif i==1:
        for p in s.select('#textcontainer li p'):
            a=list(p.stripped_strings)
            if len(a)>=3:yield rev(a[0]).title(),a[1],a[2]
    elif i in (3,7):
        for x in s.select('#textcontainer strong'):
            line=str(x.next_sibling)
            m=re.search(r', ((?:[\w -]+ )?Professor(?: of [^,]+)?), ([^,]+)',line)
            if m:yield rev(x.text.rstrip(', ')),m[1],m[2]
    elif i==4:
        for tr in s.select('#textcontainer tr'):
            a=[p.text for p in tr.select('td')]
            if len(a)>=2:yield rev(a[0]),a[1],'Faculty roster'
    elif i==5:
        for p in s.select('.faculty-item strong'):
            a=str(p.next_sibling).split(',',2)
            if len(a)==3:yield rev(p.text),a[1],a[2]
    elif i==6 or i>=14:
        for p in s.select('.faculty_entry'):
            a=[x.text for x in p.select('span')]
            if len(a)>=4:yield a[0],a[1],a[-2]
    elif i==9:
        for p in s.select('.tab_content p strong'):
            a=str(p.next_sibling).split('.')[0]
            m=re.match(r'\s*([^,]+?Professor)(?: of |, )(.+)',a)
            if m:yield rev(p.text.strip(' ,\xa0')),m[1],m[2]
    elif i==11:
        for td in s.select('.facextra'):
            prev=td.parent.find_previous_sibling('tr')
            a=td.text.split(',')
            if prev and prev.select_one('.namecol') and len(a)>1:
                yield rev(prev.select_one('.namecol').text),a[1],a[0]
    elif i==13:
        for p in s.select('#textcontainer h4'):
            t=p.find_next_sibling()
            if t and t.name=='p' and ',' in p.text:
                a=t.text.split('.')[0].split(' of ',1)
                if len(a)==2: yield rev(p.text).title(),a[0],a[1]
def key(unit,name):
    return (unit,re.sub(r'[^\w]','',name.casefold()))
seen={key(r[10],r[0]) for f in ('directory.json','research-profiles.json') for r in json.loads((root/f).read_text()) if r[2]=='US' and r[4]!='Grant lead'}
people={}
sources=[]
for k,item in manifest['files'].items():
    if not k.endswith('.html'):continue
    i=int(k.split('.')[0])
    unit=item['unit']
    s=BeautifulSoup(load(k).read_bytes(),'lxml')
    sources.append(item['url'])
    for n,r,f in records(i,s):
        n,r,f=map(clean,[n,r,f])
        if not safe(n) or not re.search(r'\bprofessor\b',r,re.I) or re.search('emerit|retired|visiting|adjunct|honorary|former|deceased',r+' '+f,re.I):continue
        if not 2<len(f)<180 or len(r)>100 or re.search(r'@|https?:|^\d|^(ph\.?d|b\.?s|m\.?s|b\.?a|m\.?a|md)\b',f,re.I):continue
        if key(unit,n) not in seen:people.setdefault(key(unit,n),[unit,n,r,f,len(sources)-1])
print('University listings',len(people),Counter(x[0] for x in people.values()),flush=True)
def norm(n):
    return re.sub('[^A-Z]','',re.sub(r'\b(AT|THE|MAIN CAMPUS)\b','',n.upper()).replace('UNIVERSITY','UNIV').replace('SAINT','ST'))
byname=defaultdict(list)
for unit,s in schools.items():byname[norm(s['name']),s['state']].append(unit)
aliases={'WASHINGTON UNIVERSITY':'179867','UNIVERSITY OF PITTSBURGH AT PITTSBURGH':'215293',
'COLUMBIA UNIVERSITY HEALTH SCIENCES':'190150','UNIVERSITY OF WASHINGTON':'236948',
'UNIVERSITY OF MINNESOTA':'174066','UNIVERSITY OF COLORADO DENVER':'126562',
'NEW YORK UNIVERSITY SCHOOL OF MEDICINE':'193900','UT SOUTHWESTERN MEDICAL CENTER':'228635',
'WEILL MEDICAL COLL OF CORNELL UNIV':'190424','UTAH STATE HIGHER EDUCATION SYSTEM--UNIVERSITY OF UTAH':'230764',
'UNIV OF MASSACHUSETTS MED SCH WORCESTER':'166708','UNIVERSITY OF MIAMI SCHOOL OF MEDICINE':'135726',
'UNIVERSITY OF TEXAS HLTH SCI CTR HOUSTON':'229300','BOSTON UNIVERSITY MEDICAL CAMPUS':'164988',
'HARVARD MEDICAL SCHOOL':'166027','WAKE FOREST UNIVERSITY HEALTH SCIENCES':'199847',
'STATE UNIVERSITY OF NEW YORK AT BUFFALO':'196088','STATE UNIVERSITY NEW YORK STONY BROOK':'196097'}
for n,u in aliases.items():byname[norm(n),schools[u]['state']]=[u]
def campus(n,state):
    a=byname[norm(n),state]
    return a[0] if len(a)==1 else None
projects=defaultdict(dict)
spellings={}
def add(unit,name,title,agency,aid,end):
    if not unit or not (aid.isdigit() or (agency=='NEH' and re.fullmatch('[A-Z]+-[0-9]+-[0-9]+',aid))) or not safe(name) or not title or '@' in title or end<=checked:return
    date.fromisoformat(end)
    identity=spellings.setdefault((unit,name.casefold()),(unit,name))
    projects[identity].setdefault(agency+aid,[clean(title)[:320],agency,aid,end])
with zipfile.ZipFile(load('nih2025.zip')) as z:
    with io.TextIOWrapper(z.open(z.namelist()[0]),encoding='utf-8-sig',errors='replace') as f:
        for p in csv.DictReader(f):
            if p['ORG_COUNTRY']!='UNITED STATES' or p['PROJECT_END']<=checked: continue
            u=campus(p['ORG_NAME'],p['ORG_STATE'])
            if not u:continue
            for pi in p['PI_NAMEs'].split(';'):
                if ',' in pi:add(u,rev(pi.replace('(contact)','')).title(),p['PROJECT_TITLE'],'NIH',p['APPLICATION_ID'],p['PROJECT_END'])
print('NIH',len(projects),len(set(x[0] for x in projects)),flush=True)
for k in manifest['files']:
    if not k.startswith('nsf'):continue
    with zipfile.ZipFile(load(k)) as z:
        for file in z.namelist():
            if not file.endswith('.json'):continue
            r=json.loads(z.read(file))
            inst=r.get('inst') or {}
            u=campus(inst.get('inst_name') or '',inst.get('inst_state_code'))
            if not u:continue
            for pi in r.get('pi') or []:
                if pi.get('pi_end_date') or pi.get('pi_role') not in ('Principal Investigator','Co-Principal Investigator'):continue
                add(u,clean(pi.get('pi_full_name') or ''),r.get('awd_titl_txt') or '','NSF',str(r['awd_id']),r.get('awd_exp_date') or '')
from datetime import datetime
with load('neh.csv').open(encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        u=campus(r['Institution'],r['InstState'])
        if not u or not r['EndGrant']:continue
        end=datetime.strptime(r['EndGrant'].split()[0],'%m/%d/%Y').date().isoformat()
        for n in r['Participants'].split(';'):
            if n.strip().endswith('[Project Director]'):
                add(u,clean(n.split('[')[0]),r['PrimaryDiscipline']+' · '+r['ProjectTitle'],'NEH',r['AppNumber'],end)
print('Investigator leads',len(projects),'campuses',len(set(x[0] for x in projects)),flush=True)
import gzip
if len(people)<15000 or len(projects)<30000:raise ValueError('Incomplete release')
payload=dict(checked=checked,sources=sources,people=list(people.values()),investigators=[[u,n,list(rows.values())] for (u,n),rows in sorted(projects.items())])
out=root/'us-index.json.gz'
tmp=out.with_suffix('.tmp')
tmp.write_bytes(gzip.compress(json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
tmp.replace(out)
