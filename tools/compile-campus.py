"""Build a portable preview from existing university snapshots and reviewed program pages."""
import gzip,json,re,sys
from pathlib import Path
from lxml import html
from urllib.parse import urlparse
from datetime import date
data=Path('.data/mentorfit')
def load(key):
    return json.loads((data/(key+'.json')).read_text())
def write(key,rows):
    Path('server/faculty/us-'+key+'.json.gz').write_bytes(gzip.compress(json.dumps(rows,separators=(',',':')).encode(),mtime=0))
    print(key,len(rows))
schools={s['name']:s for s in json.load(open('server/faculty/us-schools.json'))}
def valid(school,url):
    host=schools.get(school,{}).get('host')
    u=urlparse(url)
    return host and u.scheme=='https' and ('.'+u.netloc).endswith('.'+host) and not u.query and not u.fragment
research=[]
for country,school,name,url,checked,topics in load('auto-research'):
    if country!='US' or not valid(school,url):continue
    topics=[t for t in topics if 4<=len(t)<=300 and not re.search(r'@|https?:|^(?:academic background|publications?|research interests?|biography|education|several important questions|contact|curriculum vitae|about me)$',t,re.I)]
    if topics:research.append([country,school,name,url,checked,topics])
write('campus-interests',research)
# Inputs were crawled before sampling. No evaluation pages are supplied to this compiler.
rows=[]
for key in ['wide','wide-indexed','sweep']:
    for r in load(key):
        if re.search(r'^(clinical|certified|licensed|practicing|chief|consulting|senior|general|medical|faculty|department|school|college|program|professor|university|assistant|associate)\b',r[1],re.I):continue
        if re.search(r'(?:/archive[s]?/|/20(?:0\d|1\d|2[0-4])[-/]|[?]year=|@)',r[4],re.I):continue
        rows.append(r)
write('campus-candidates',rows)
programs=[]
def program(host,school,field,pattern):
    f=Path(sys.argv[1])/host
    url=Path(str(f)+'.url').read_text()
    if not valid(school,url) or urlparse(url).hostname!=host:raise ValueError(url)
    d=html.parse(str(f))
    if pattern not in ' '.join(' '.join(d.xpath('//p//text()')).split()):raise ValueError(host)
    for a in d.xpath('//p/a'):
        name=' '.join(a.text_content().split()).split(',')[0]
        if host=='med.nyu.edu':
            text=(a.tail or '').strip()
            if not re.match(r'^, (?:Assistant |Associate )?Professor\b',text) or '. ' not in text:continue
            interest=text.split('. ',1)[1].strip('. ')
            if len(interest)<5 or len(interest)>240:continue
        else:
            if 'Ph.D.' not in a.text_content():continue
            interest=''
        programs.append([schools[school]['id'],school,name,field,url,date.fromtimestamp(f.stat().st_mtime).isoformat(),interest])
program('med.nyu.edu','New York University','Neural Science','Students in our PhD program have the opportunity to work with')
program('psychsciences.case.edu','Case Western Reserve University','Clinical Psychology','recruiting a new Clinical Psychology PhD student')
if len(programs)<60:raise ValueError('Review program markup')
write('program-mentors',programs)
