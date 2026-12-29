"""Compare equal card budgets as well as the full separated sections."""
import sys,json,subprocess,csv
from pathlib import Path
root=Path(sys.argv[1])
summary={}
for stage in ('before','after'):
    folder=root/stage
    sample=json.loads((folder/'results.json').read_text())
    out=folder/'equal-budget'
    out.mkdir(exist_ok=True)
    counts={}
    for k in ['initial','expanded','inclusive','secondPage']:
        cards=[card for group in sample for card in group[k]]
        counts[k]={'cards':len(cards),'candidates':sum('Publication candidate' in (c.get('evidence') or '') for c in cards),
                   'semantic':sum('Similar paper' in (c.get('evidence') or '') for c in cards)}
        for group in sample:group[k]=group[k][:40 if k=='initial' else 150]
    (out/'results.json').write_text(json.dumps(sample))
    subprocess.run(['node','tools/evaluation/score-us.mjs',str(out)],check=True,stdout=subprocess.DEVNULL)
    with (out/'scores.csv').open() as f:rows=list(csv.DictReader(f))
    assert len(rows)==100
    ranks=['Default rank','Expanded rank','With leads rank','Second page rank with leads']
    summary[stage]=dict(full=counts,top40=sum(bool(r[ranks[0]]) for r in rows),top150=sum(bool(r[ranks[1]]) for r in rows),
                        two_pages=sum(any(r[k] for k in ranks) for r in rows))
(root/'section-comparison.json').write_text(json.dumps(summary,indent=2))
print(summary)
