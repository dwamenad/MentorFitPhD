"""Re-test the frozen misses against the active directory without updating the prior report."""
import collections,csv,gzip,json,subprocess,sys,tempfile,shutil
from pathlib import Path
prior,out=map(Path,sys.argv[1:])
with tempfile.TemporaryDirectory() as folder:
    shutil.copy(prior/'diagnosis.json',folder)
    subprocess.run(['node','--import','tsx','tools/evaluation/lookup-us.ts',folder],check=True)
    hits=json.loads((Path(folder)/'name-lookup.json').read_text())
schools={s['name']:s['id'] for s in json.load(open('server/faculty/us-schools.json'))}
lookup={(schools[r['school']],r['name']):r for r in hits}
def link(url):return url.rstrip('/').replace('https://www.','https://')
profiles={(r[0],link(r[5])) for r in json.load(gzip.open('server/faculty/us-departments.json.gz'))}
rows=list(csv.DictReader(open(prior/'miss-trace.csv')))
for r in rows:
    hit=lookup[r['unit'],r['name']]
    r['exact_faculty']=bool(hit['source'] and not hit['candidateOnly'])
    r['profile_indexed']=(r['unit'],link(r['profile'])) in profiles
with (out/'prior-recovery.csv').open('w') as f:
    writer=csv.DictWriter(f,fieldnames=rows[0])
    writer.writeheader()
    writer.writerows(rows)
print(collections.Counter((r['stage'],r['exact_faculty'],r['profile_indexed']) for r in rows))
