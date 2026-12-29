"""Compare the same 100 frozen targets in two complete browser runs."""
import json,csv,sys
from pathlib import Path
fixture=json.loads(Path(sys.argv[3] if len(sys.argv)>3 else 'tools/evaluation/us-wave5.json').read_text())
targets=sum(fixture['roster'],[])
def report(folder):
    rows=list(csv.DictReader((folder/'scores.csv').open()))
    lookup=json.loads((folder/'name-lookup.json').read_text())
    diagnosis=json.loads((folder/'diagnosis.json').read_text())
    assert [r['Name'] for r in rows]==[r['name'] for r in lookup]==[r['name'] for r in diagnosis]==[r[0] for r in targets]
    assert [r['University profile'] for r in rows]==[r[2] for r in targets]
    assert len(rows)==100
    keys=['Default rank','Expanded rank','With leads rank','Second page rank with leads']
    return {
      'faculty':sum(r['coverage']=='faculty' for r in diagnosis),
      'project_only':sum(r['coverage']=='project only' for r in diagnosis),
      'missing':sum(r['coverage']=='missing' for r in diagnosis),
      'exact_name':sum(bool(r['source']) for r in lookup),
      'default':sum(bool(r[keys[0]]) for r in rows),
      'expanded':sum(bool(r[keys[1]]) for r in rows),
      'two_pages_with_leads':sum(any(r[k] for k in keys) for r in rows),
    }
before,after=map(Path,sys.argv[1:3])
results={'before':report(before),'after':report(after)}
print(results)
(after/'comparison.json').write_text(json.dumps(results,indent=2))
