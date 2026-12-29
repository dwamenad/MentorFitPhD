"""Account for reference directory discovery without altering crawl inputs."""
import json
from pathlib import Path
from collections import Counter
from urllib.parse import urlsplit

root=Path('.cache/profile-refresh')
def normalized(url):
    p=urlsplit(url)
    return p.netloc.lower().removeprefix('www.'),p.path.rstrip('/')

sources=json.loads(Path('tools/evaluation/us-wave4-sources.json').read_text())
directory_urls={row[4] for row in sources}
profiles={row[2] for row in sources}
seen=set()
for parent in [root,Path('.cache/rosters')]:
    for meta in parent.glob('[0-9]*/*.json'):
        if not meta.with_suffix('').exists():continue
        data=json.loads(meta.read_text())
        if isinstance(data,list) and data and isinstance(data[0],str):
            seen.add(normalized(data[0]))
result={}
for label,urls in [('directory',directory_urls),('profile',profiles)]:
    counts=Counter()
    domains={row[0] for row in seen}
    for url in urls:
        key=normalized(url)
        counts['exact_path' if key in seen else 'host_only' if key[0] in domains else 'unseen_host']+=1
    result[label]=dict(counts)
print(json.dumps(result,indent=2))
