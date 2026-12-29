"""Compare eligibility, ranking and actual rendered results on a fixed sample."""
from pathlib import Path
import csv,json,sys
root=Path(sys.argv[1])
out={}
for stage in ['before','ranking-only','after']:
    folder=root/stage
    def load(name):return json.loads((folder/(name+'.json')).read_text())
    diagnosis=load('diagnosis')
    scoped=load('scoped')
    lookup=load('name-lookup')
    rendered=list(csv.DictReader((folder/'scores.csv').open()))
    keys=[(r['school'],r['name']) for r in diagnosis]
    if not out:reference=keys
    assert keys==reference and len(set(keys))==100
    assert keys==[(r['school'],r['name']) for r in scoped]==[(r['school'],r['name']) for r in lookup]
    assert keys==[(r['Institution'],r['Name']) for r in rendered]
    faculty=[r for r in diagnosis if r['coverage']=='faculty']
    out[stage]=dict(
        any_record=sum(r['coverage']!='missing' or bool(hit['source']) for r,hit in zip(diagnosis,lookup)),
        faculty=len(faculty), exact=sum(bool(r['source']) for r in lookup),
        exact_faculty=sum(bool(r['source']) and not r['candidateOnly'] for r in lookup),
        eligible_faculty=sum(r['rank']>0 and r.get('connection') in ('field','topic') for r in faculty),
        filtered_faculty=sum(r['rank']>0 for r in scoped),
        default=sum(bool(r['Default rank']) for r in rendered),
        expanded=sum(bool(r['Expanded rank']) for r in rendered),
        through_page_two=sum(any(r[k] for k in r if 'rank' in k.lower()) for r in rendered))
(root/'topic-report.json').write_text(json.dumps(out,indent=2))
print(json.dumps(out,indent=2))
