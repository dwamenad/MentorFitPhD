"""Compile normalized university pages [unit, relative file, URL, title, rows].
Each row contains name, role, subject, explicit doctoral flag.
Usage: python3 tools/build-campus-rosters.py .cache/rosters/safe.json YYYY-MM-DD
"""
import datetime
import gzip
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

root = Path('server/faculty')
pages = Path(sys.argv[1])
checked = datetime.date.fromisoformat(sys.argv[2]).isoformat()
hosts = {s['id']: s['host'] for s in json.loads((root/'us-schools.json').read_text())}
mentors = {
    '114549': '/five-hundred-questionnaires-and-a-science-lab-in-india',
    '484613': '/research/about/fellows/dr-scott-mccalla.html',
    '135081': '/articles/graduate-faculty-profiles-and-their-contributions-to-the-field',
    '190576': '/psychology/training-areas/health-psychology-and-clinical-science',
    '196088': '/psychology/apply.graduate-admissions.html',
    '131450': '/ph-d-in-clinical-psychology/faculty-mentors-psychology',
    '204796': '/ms-and-phd-faculty-advisors',
    '190150': '/vagelos-institutes-biomedical-research-education-phd-programs/faculty-mentors',
    '117636': ('/rehabilitation-science-faculty-mentors','/speech-language-pathology-doctorate/faculty-mentors'),
    '164988': ('/phd-in-slhs/mentors', '/doctor-of-philosophy-phd-in-human-physiology/faculty-mentors'),
    '178396': '/phd-in-health-and-rehabilitation-science/faculty-mentors',
}
best = {}
hashes = {}
for unit, file, url, title, rows in json.loads(pages.read_text()):
    link = urlsplit(url)
    if link.scheme != 'https' or not ('.'+link.hostname).endswith('.'+hosts[unit]):
        continue
    if re.search(r'(_uat|/news/|/events/|test[.-]|/20[12]\d/|/archive/|/alumni/)', url, re.I):
        continue
    hashes[url] = hashlib.sha256((pages.parent/file).read_bytes()).hexdigest()
    for name, role, field, doctoral in rows:
        if re.search(r'[@<>\d]|\b(DrPH|PhD|EdD|MBA|MPH|DPT|MD|MS|RN|Dr|Staff|Faculty|Director|Program|Department|Contact|Science|Professor|Student|Services|Office|College|School|Administration|Research)\b', name, re.I):
            continue
        if not re.search(r'professor|mentor|advisor', role, re.I):
            continue
        if doctoral:
            assert unit in mentors and link.path.rstrip('/').endswith(mentors[unit]), url
            assert re.search('mentor|Category P|dissertation chair', role, re.I)
        key = unit, re.sub(r'[\W_]', '', name.casefold())
        rank = (doctoral, field != 'University faculty', len(role))
        if key not in best or rank > best[key][0]:
            best[key] = rank, [unit,name,role,field,url,doctoral]
sources = sorted({row[4] for _,row in best.values()})
indices = {s:i for i,s in enumerate(sources)}
people = [[u,n,r,f,indices[s],d] for _,(u,n,r,f,s,d) in sorted(best.values())]
snapshot = dict(checked=checked, sources=sources, sha256=[hashes[s] for s in sources], people=people)
print(len(people), sum(p[-1] for p in people), len(set(p[0] for p in people)), len(sources))
(root/'us-rosters.json.gz').write_bytes(gzip.compress(json.dumps(snapshot,ensure_ascii=False).encode(),mtime=0))
