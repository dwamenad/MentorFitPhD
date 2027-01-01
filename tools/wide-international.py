"""Apply campus traversal to existing non-US directory schools via their public root domains."""

import json, runpy, re, datetime
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from lxml.etree import ParserError

r = runpy.run_path("tools/wide-rosters.py")
wide = runpy.run_path("tools/wide-discovery.py")
h = wide["h"]
work = wide["stage"] / "world"
work.mkdir(exist_ok=True)
hosts = {}
for f in ["directory", "research-profiles", "profile-subjects"]:
    for row in json.load(open("server/faculty/" + f + ".json")):
        if row[2] == "US":
            continue
        host = urlsplit(row[7].split(" ◆ ")[0]).hostname or ""
        match = re.search(r"([\w-]+\.(?:ac\.uk|edu\.au|ca|fr))$", host)
        if match:
            hosts.setdefault(match[1], (row[2], row[1]))
outside = Path(".data/mentorfit/outside.json")
if outside.exists():
    for row in json.loads(outside.read_text())["rows"]:
        host = urlsplit(row["source"]).hostname
        if host and host.endswith(".ca"):
            hosts[".".join(host.split(".")[-2:])] = ("CA", row["institution"])


def allowed(u, url):
    try:
        x = urlsplit(url)
        return (
            x.scheme == "https"
            and x.hostname
            and ("." + x.hostname).endswith("." + u)
            and not (x.username or x.password or x.query or x.port)
            and len(url) < 250
            and not re.search(
                "login|/news|/events|/auth|intranet|/student|/jobs|\\.pdf", url, re.I
            )
        )
    except ValueError:
        return False


front = {u: ["https://www." + u + "/", "https://" + u + "/"] for u in hosts}
seen = set()
rows = []
for i in range(4):
    tasks = {
        u: [(url, "") for url in urls if url not in seen][:5]
        for u, urls in front.items()
    }
    h["fetch"](5, tasks, work=work, allowed=allowed)
    front = {}
    for u, urls in tasks.items():
        pool = {}
        for url, _ in urls:
            seen.add(url)
            p = work / u / h["hashlib"].sha256(url.encode()).hexdigest()
            if not p.exists():
                if p.with_suffix(".redirect").exists():
                    pool[p.with_suffix(".redirect").read_text()] = -1
                continue
            try:
                doc = h["parse"](p)
            except (ParserError, ValueError):
                continue
            for a in doc.xpath("//a[@href]"):
                try:
                    dest = urljoin(url, a.get("href")).split("#")[0]
                except ValueError:
                    continue
                if dest in seen or not allowed(u, dest):
                    continue
                label = h["clean"](a.text_content())
                k = wide["classify"](dest, label)
                if re.fullmatch(
                    "Faculties|Schools and faculties|Faculties and schools|Colleges and departments|Faculties and departments|Academic staff",
                    label,
                    re.I,
                ):
                    k = 0
                if k is not None:
                    pool[dest] = k
            cards = set(r["appointments"](doc))
            if len(cards) >= 3:
                date = (
                    datetime.datetime.fromtimestamp(
                        p.stat().st_mtime, datetime.timezone.utc
                    )
                    .date()
                    .isoformat()
                )
                rows.extend(
                    [*hosts[u], u, n, role, subject, url, date]
                    for n, role, subject in sorted(cards)
                )
        front[u] = sorted(pool, key=lambda k: (pool[k], len(k), k))
    print(i, len(hosts), len(seen), len(rows), flush=True)
# Keep the earlier Canadian adapter independent of the campus-wide snapshot.
known = set()
for f in ["directory", "research-profiles", "profile-subjects"]:
    for name, school, *_ in json.load(open("server/faculty/" + f + ".json")):
        known.add((school, name.casefold()))
if outside.exists():
    for row in json.loads(outside.read_text())["rows"]:
        known.add((row["institution"], row["name"].casefold()))
payload = []
for country, school, host, name, role, subject, url, checked in rows:
    key = (school, name.casefold())
    if key in known or not allowed(host, url):
        continue
    known.add(key)
    payload.append(
        dict(
            name=name,
            institution=school,
            country=country,
            department=subject,
            source=url,
            profile=url,
            area="",
            checked=checked,
        )
    )
dest = outside.with_name("wide-world.json")
dest.parent.mkdir(exist_ok=True, parents=True)
if payload or not dest.exists():
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(dict(rows=payload)))
    tmp.replace(dest)
