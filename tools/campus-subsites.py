"""Follow official department subsites linked by a campus, even from generic navigation."""
import json,runpy,re,collections,sys
from urllib.parse import urlsplit
m=runpy.run_path('tools/expand-campus-map.py')
w,h,d=m['w'],m['h'],m['d']
# Require a department-specific host label and an actual link from the same institution.
subjects={s.replace(' ',''):v.title() for s,v in m['labels'].items() if len(s)>4}
subjects.update({'econ':'Economics','psych':'Psychology','sociology':'Sociology','soc':'Sociology','polisci':'Political Science','poli':'Political Science','anthro':'Anthropology','bio':'Biology','chem':'Chemistry','biochem':'Biochemistry','math':'Mathematics','stats':'Statistics','stat':'Statistics','philosophy':'Philosophy','philos':'Philosophy','cs':'Computer Science','compbio':'Computational Biology','cogsci':'Cognitive Science','neuro':'Neuroscience','ling':'Linguistics','ece':'Electrical and Computer Engineering','physics':'Physics','me':'Mechanical Engineering','ce':'Civil Engineering','bme':'Biomedical Engineering','eecs':'Electrical Engineering and Computer Science','psychology':'Psychology','education':'Education','history':'History','politicalscience':'Political Science','english':'English'})
def collect():
 for u,school in h['schools'].items():
    host=school['host']
    if d['hosts'][host]!=1:continue
    links={}
    pattern=re.compile(rb'https://([a-z0-9-]+)\.'+re.escape(host.encode())+rb'/',re.I)
    for folder in [w/u,h['cache']/u]:
        for meta in folder.glob('*.json'):
            path=meta.with_suffix('')
            if not path.exists():continue
            try:base=json.loads(meta.read_bytes())[0]
            except (ValueError,IndexError):continue
            if not isinstance(base,str) or not h['allowed'](u,base):continue
            for raw in set(pattern.findall(path.read_bytes())):
                sub=raw.decode().lower()
                if sub not in subjects or sub in ('office','library','admin','finance','giving','admin','public','admissions','alumni','business','enterprise','health','support','international','research','media','service','safety','advising','marketing','communications','housing','athletics','facilities','operations','parking','events','development'):continue
                url='https://'+sub+'.'+host+'/'
                if d['safe'](u,url) and urlsplit(base).hostname!=urlsplit(url).hostname:
                    links.setdefault(url,(base,subjects[sub]))
    for url,(base,label) in links.items():yield [u,url,base,label]
if __name__=='__main__':
    links=list(collect())
    (w/'campus-subsites.json').write_text(json.dumps(links))
    print(len(links),len(set(r[0] for r in links)))
