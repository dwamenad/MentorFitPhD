"""Index explicit academic headings across all cached faculty directories."""
from pathlib import Path
import re,json,runpy,csv
from lxml.etree import ParserError
from urllib.parse import urlsplit
m=runpy.run_path('tools/expand-campus-map.py')
h,w=m['h'],m['w']
def field(s):
    return re.sub(r'^(?:the )?(?:department|division|school|college) of | department$','',' '.join(s.lower().replace('&',' and ').split())).strip()
subjects={field(s) for school in h['schools'].values() for s in school['fields']}
subjects.update(field(s) for s in m['labels'].values())
subjects.update(['psychological sciences','political science','biological sciences','computer science','mathematical sciences','statistics','cognitive science'])
def heading(doc):
    candidates=set()
    departments=set()
    for node in doc.xpath('//title|//h1'):
        for text in re.split(r'\s*[|–—•:]\s*|\s+-\s+',h['clean'](node.text_content())):
            value=re.sub(r'^(?:(?:our|all|core|meet our|department) )?(?:faculty|people|directory|professors)(?: and staff| & staff| directory| profiles| members)?(?: in| of)? +| +(?:faculty|people|directory|professors)(?: and staff| & staff| directory| profiles| members)?$','',text,flags=re.I)
            value=re.sub(r'^(?:the )?(?:department|school|division|college) of | department$','',value,flags=re.I).strip()
            if not re.fullmatch(r'[A-Z][A-Za-z &,-]{3,65}',value):continue
            if re.search(r'\b(?:graduate|staff|people|about|directory|faculty|admissions|office|academic|school|college|university|people|research|departments?|home|program|students?|login|resources|emerit\w*|campus|undergraduate)\b',value,re.I):continue
            if field(value) in subjects:
                candidates.add(value)
                if re.search(r'\bdepartment of | department$',text,re.I):departments.add(value)
    return departments or candidates

def collect():
    pages={(u,url):Path(p) for u,url,p in json.loads((w/'campus-content.json').read_text())}
    graph=w/'expanded-academic.json'
    if graph.exists():
        for unit,links in json.loads(graph.read_text()).items():
            for url,item in links.items():
                if item['kind']=='directory' and m['key'](unit,url).exists():
                    pages[unit,url]=m['key'](unit,url)
    for p in w.glob('[0-9]*/*.json'):
        url,_=json.loads(p.read_text())
        if re.search('faculty|professors|/people|directory|/staff',url,re.I):pages[p.parent.name,url]=p.with_suffix('')
    for (u,url),path in pages.items():
        if not m['d']['safe'](u,url) or not path.exists():continue
        if re.search(r'intranet|/news|/course|/obituar|/commencement|/past-|/events|/historic|/alumni|/archive|/retired|/emerit|/graduate-student|/student|/20\d\d/',url,re.I):continue
        raw=path.read_bytes()
        if raw.count(b'Professor')<3:continue
        try:doc=h['parse'](path)
        except (ValueError,ParserError):continue
        title=' '.join(doc.xpath('//title//text()|//h1//text()'))
        if not re.search(r'\b(faculty|people|professors|directory|academic staff)\b',title,re.I):continue
        if re.search(r'\b(previous|former|retired|alumni|memoriam|archive|history of the|newsletter|affiliates|visiting|adjunct|past)\b',title,re.I):continue
        labels=heading(doc)
        if len(labels)==1:yield [u,url,str(path),labels.pop()]
if __name__=='__main__':
    out=list(collect())
    (w/'roster-headings.json').write_text(json.dumps(out))
    print(len(out),len(set(x[0] for x in out)))
