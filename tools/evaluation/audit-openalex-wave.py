"""Separate institutional discovery from app retrieval. Run only after both browser runs."""
from collections import defaultdict
from pathlib import Path
import json,csv,re,sys,unicodedata

root=Path(sys.argv[1])
def norm(s):
    return ' '.join(re.findall('[a-z0-9]+',unicodedata.normalize('NFKD',s.lower()).encode('ascii','ignore').decode()))
units={row['name']:row['id'] for row in json.loads(Path('server/faculty/us-schools.json').read_text())}
def report(folder):
    targets=json.loads((folder/'diagnosis.json').read_text())
    assert len(targets)==100
    by_name=defaultdict(set)
    authors=set()
    with (folder/'author-queue.csv').open() as f:
        for row in csv.DictReader(f):
            if row['Campus ID']:
                by_name[row['Campus ID'],norm(row['Name'])].add(row['OpenAlex'])
            authors.add(row['OpenAlex'])
    with (folder/'candidate-overlap.csv').open('w',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['Name','Campus ID','Field','Search coverage','OpenAlex candidates (unverified)'])
        hits=missing=ambiguous=0
        for t in targets:
            unit=units[t['school']]
            ids=by_name[unit,norm(t['name'])]
            hits+=bool(ids)
            missing+=bool(ids) and t['coverage']=='missing'
            ambiguous+=len(ids)>1
            writer.writerow([t['name'],unit,t['topic'],t['coverage'],' | '.join(sorted(ids))])
    return dict(unique_authors=len(authors),same_name_institution=hits,including_missing=missing,multiple_ids=ambiguous)
result={stage:report(root/stage) for stage in ('before','after')}
(root/'after/openalex-comparison.json').write_text(json.dumps(result,indent=2))
print(result)
