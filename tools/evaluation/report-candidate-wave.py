"""Measure unverified candidate availability separately from faculty coverage."""
from pathlib import Path
import json,sys
root=Path(sys.argv[1])
def data(stage,file):return json.loads((root/stage/(file+'.json')).read_text())
def summary(stage):
    diagnosis=data(stage,'diagnosis')
    names=data(stage,'name-lookup')
    pages=data(stage,'results')
    assert len(diagnosis)==len(names)==100 and len(pages)==(8 if root.name=="wave11" else 10)
    assert all(a['name']==b['name'] and a['school']==b['school'] for a,b in zip(diagnosis,names))
    def cards(section):
        rows=[card for run in pages for card in run[section]]
        return dict(total=len(rows),publication_candidates=sum('Publication candidate' in (card.get('evidence') or '') for card in rows))
    return dict(faculty_exact=sum(bool(row['source']) and not row.get('candidateOnly') for row in names),
                author_only_exact=sum(bool(row.get('candidateOnly')) for row in names),
                missing_after_author_search=sum(row['coverage']=='missing' and not hit.get('candidateOnly') for row,hit in zip(diagnosis,names)),
                **{k:cards(k) for k in ('initial','expanded','secondPage')})
stats={stage:summary(stage) for stage in ('before','after')}
(root/'after/candidate-summary.json').write_text(json.dumps(stats,indent=2))
print(stats)
