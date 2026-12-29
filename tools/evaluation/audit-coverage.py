"""Read-only check of exact benchmark URLs against local crawl artifacts."""
import collections
import hashlib
import json
import sys
from pathlib import Path

directory = Path(sys.argv[1])
targets = json.loads((directory / 'results.json').read_text())
diagnosis = json.loads((directory / 'diagnosis.json').read_text())
cache = Path('.cache/profile-refresh')
queued = set()
for queue in ('queue', 'recovered-batch', 'continuation', 'combined', 'combined-next', 'linked', 'extra', 'departments'):
    tasks = json.loads((cache / (queue + '.json')).read_text())
    queued.update(row[-2] for rows in tasks.values() for row in rows)
for wave in cache.glob('campus-wave-*.json'):
    queued.update(row[0] for rows in json.loads(wave.read_text()).values() for row in rows)
files = {path.name for path in cache.glob('*/*')}
report = []
for run in targets:
    for name, _, url in run['sample']:
        record = diagnosis[len(report)]
        assert record['name'] == name and record['topic'] == run['q']
        key = hashlib.sha256(url.encode()).hexdigest()
        status = ('saved' if key in files and key + '.json' in files else
                  'attempted' if key + '.attempt' in files else
                  'queued' if url in queued else 'absent from queues')
        report.append(dict(name=name, url=url, coverage=record['coverage'], status=status))
assert len(report) == len(diagnosis) == 100
(directory / 'crawl-audit.json').write_text(json.dumps(report, indent=2))
print(collections.Counter((r['coverage'], r['status']) for r in report))
