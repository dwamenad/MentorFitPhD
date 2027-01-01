"""Resume a bounded pass over named department profiles, honoring campus robots and delays."""

import collections, gzip, hashlib, json, runpy, sys

h = runpy.run_path("tools/enrich-us.py")
tasks = collections.defaultdict(list)
limit = int(sys.argv[1])
for unit, name, role, field, directory, url, date in json.load(
    gzip.open(h["root"] / "us-departments.json.gz")
):
    path = h["work"] / unit / hashlib.sha256(url.encode()).hexdigest()
    if (
        not path.exists()
        and not path.with_suffix(".attempt").exists()
        and len(tasks[unit]) < limit
    ):
        tasks[unit].append([url, name])
print(sum(map(len, tasks.values())), flush=True)
h["fetch"](limit, tasks)
