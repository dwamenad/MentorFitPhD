"""Refresh preview evidence from the entire existing roster and campus link graph."""

import collections, datetime, hashlib, json, re, runpy, sys, time, os, subprocess
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from lxml.etree import ParserError

if "production" in (os.getenv("NODE_ENV"), os.getenv("VERCEL_ENV")):
    raise SystemExit("preview only")
h = runpy.run_path("tools/enrich-us.py")
work = h["work"]
norm = h["norm"]
schools = h["schools"]
hosts = collections.Counter(s["host"] for s in schools.values())
cache = Path(".cache/auto")
cache.mkdir(exist_ok=True)
import fcntl

lock = (cache / "collector.lock").open("a")
fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
subprocess.run(
    ["node", "--import", "tsx", "tools/export-research-roster.ts"],
    check=True,
    env=dict(os.environ, AUTO_RESEARCH_PREVIEW="0"),
)
rows = json.load(open(".cache/facultyrows.json"))


def unit(r):
    return (
        r.get("unit")
        or "world-" + hashlib.sha256(r["institution"].encode()).hexdigest()[:16]
    )


roots = collections.defaultdict(set)
people = {}
for r in rows:
    u = unit(r)
    if r["country"] != "US":
        for _, src, *_ in r["subjects"]:
            m = re.search(
                r"([\w-]+\.(?:ac\.uk|edu\.au|ca|fr))$", urlsplit(src).hostname or ""
            )
            if m:
                roots[u].add(m[1])
    key = (u, tuple(norm(r["name"])))
    people[key] = None if key in people else r


def allowed(u, url):
    if u in schools:
        return hosts[schools[u]["host"]] == 1 and h["allowed"](u, url)
    x = urlsplit(url)
    return (
        x.scheme == "https"
        and not (x.username or x.password or x.query or x.fragment or x.port)
        and any(("." + (x.hostname or "")).endswith("." + host) for host in roots[u])
        and not re.search(r"login|/auth|/news|/event|\.pdf", url, re.I)
    )


blocked = (
    set(json.load(open(work / "ambiguous-hosts.json")))
    if (work / "ambiguous-hosts.json").exists()
    else set()
)
links = {}


def offer(u, url, name):
    k = tuple(norm(name))
    r = people.get((u, k))
    if (
        not r
        or len(k) < 2
        or r.get("research")
        or url in blocked
        or not allowed(u, url)
    ):
        return
    if r.get("profileUrl", url) != url or k[-1] not in h["url_words"](
        urlsplit(url).path
    ):
        return
    links[u, url] = r


for r in rows:
    if r.get("profileUrl"):
        offer(unit(r), r["profileUrl"], r["name"])
    for _, src, *_ in r["subjects"]:
        offer(unit(r), src, r["name"])
for u, src, path, edges in h["pages"]():
    if isinstance(edges, dict):
        for url, label in edges.items():
            if isinstance(label, str):
                offer(u, url, label)


def path(u, url):
    return work / u / hashlib.sha256(url.encode()).hexdigest()


# Follow existing shared appointment pages even when the school has no US link graph.
limit = int(sys.argv[1]) if len(sys.argv) > 1 else 3
shared = collections.Counter(
    (unit(r), src) for r in rows for _, src, *_ in r["subjects"]
)
directory = cache / "directories"
directory.mkdir(exist_ok=True)
sources = {}
queue = collections.defaultdict(list)
for (u, url), n in shared.items():
    if n < 2 or not allowed(u, url) or u in schools:
        continue
    f = directory / u / path(u, url).name
    old = Path(".cache/outside-directories") / f.name
    if old.exists() and time.time() - old.stat().st_mtime < 150 * 86400:
        f = old
    if f.exists() and time.time() - f.stat().st_mtime > 150 * 86400:
        f.unlink()
    if limit and not f.exists() and len(queue[u]) < limit:
        queue[u].append([url, "directory"])
    sources[u, url] = f
if queue:
    h["fetch"](limit, queue, work=directory, allowed=allowed)
for (u, url), f in sources.items():
    if not f.exists():
        continue
    try:
        doc = h["parse"](f)
    except (ParserError, ValueError):
        continue
    for a in doc.xpath("//a[@href]"):
        try:
            offer(u, urljoin(url, a.get("href")), a.text_content())
        except ValueError:
            continue
log = work / "fetch-outcomes.jsonl"
recent = set()
if log.exists():
    for line in log.open():
        t, u, url, status = json.loads(line)
        if t > time.time() - 86400 and status not in ("limit", "cached"):
            recent.add((u, url))
tasks = collections.defaultdict(list)
for (u, url), r in links.items():
    f = path(u, url)
    if (
        (
            not (cache / "refresh" / u / f.name).exists()
            or time.time() - (cache / "refresh" / u / f.name).stat().st_mtime
            > 150 * 86400
        )
        and (u, url) not in recent
        and (not f.exists() or time.time() - f.stat().st_mtime > 150 * 86400)
        and len(tasks[u]) < limit
    ):
        tasks[u].append([url, r["name"]])
print(
    "links, queued schools and pages",
    len(links),
    len(tasks),
    sum(map(len, tasks.values())),
    flush=True,
)
if tasks:
    # Refresh stale pages in a separate cache so a network failure cannot destroy evidence.
    fresh = cache / "refresh"
    fresh.mkdir(exist_ok=True)
    for u, pairs in tasks.items():
        for url, name in pairs:
            dest = fresh / u / path(u, url).name
            if dest.exists() and time.time() - dest.stat().st_mtime > 150 * 86400:
                dest.replace(dest.with_suffix(".previous"))
    h["fetch"](limit, tasks, workers=24, work=fresh, allowed=allowed)
    with log.open("ab") as out:
        out.write((fresh / "fetch-outcomes.jsonl").read_bytes())
    (fresh / "fetch-outcomes.jsonl").unlink()
# Also consider previously screened campus profiles without a roster hyperlink.
sections = Path(".cache/sections.ndjson")
if sections.exists():
    for line in sections.open():
        u, name, _, url, *_ = json.loads(line)
        offer(u, url, name)
header = re.compile(
    r"^(?:research interests?|research areas?|areas? of research|areas? of expertise|research focus|research specialties|research themes|research topics?)$",
    re.I,
)


def extract(f, r):
    try:
        doc = h["parse"](f)
    except (ParserError, ValueError, TypeError):
        return []
    for e in doc.xpath(
        "//script|//style|//nav|//footer|//aside|//noscript|//svg|//*[@hidden]"
    ):
        e.drop_tree()
    main = (doc.xpath('//main|//*[@role="main"]') or [doc])[0]
    name = norm(r["name"])
    title = norm(" ".join(doc.xpath("//title/text()")))
    if not {name[0], name[-1]} <= set(title):
        return []

    def heading(el):
        s = re.split(r",|\s+[|–—-]\s+|\s+Ph\.?D", h["clean"](el.text_content()))[0]
        return norm(re.sub(r"^Dr\.? ", "", s)) == name

    if not any(heading(e) for e in main.xpath(".//h1|.//h2")[:5]):
        return []
    lines = [h["clean"](x) for x in main.itertext() if h["clean"](x)][:180]
    near = " ".join(lines[:30])
    if not re.search(r"\bprofessor\b", near, re.I) or re.search(
        "emerit|retired|visiting professor|adjunct|in memoriam|former professor",
        near,
        re.I,
    ):
        return []
    found = []
    for i, line in enumerate(lines):
        if header.fullmatch(line) and i + 1 < len(lines):
            s = lines[i + 1]
        elif h["statement"].search(line):
            s = line
        else:
            continue
        s = re.split(
            r"\.\s+",
            s[h["statement"].search(s).start() :] if h["statement"].search(s) else s,
        )[0]
        s = h["safe_text"](s)
        if (
            s
            and not re.search(
                r"\b(teaching|courses|students?|advising|selected|more|instructions?|ignore|apply|funding|grants?|lab website|see also|overview|resources|opportunities|links|CV|appointments?|publications?|read|view|profile|interests?)\b|[{}]|\d{3}",
                s,
                re.I,
            )
            and s not in found
        ):
            found.append(s)
    return found[:3]


out = {}
checked = collections.Counter()
for (u, url), r in links.items():
    f = path(u, url)
    latest = cache / "refresh" / u / f.name
    if not latest.exists() and latest.with_suffix(".previous").exists():
        latest = latest.with_suffix(".previous")
    if latest.exists():
        f = latest
    if not f.exists() or time.time() - f.stat().st_mtime > 180 * 86400:
        continue
    checked[u] += 1
    interests = extract(f, r)
    if not interests:
        continue
    date = (
        datetime.datetime.fromtimestamp(f.stat().st_mtime, datetime.timezone.utc)
        .date()
        .isoformat()
    )
    k = (r["country"], r["institution"], r["name"])
    out.setdefault(k, [*k, url, date, interests])
target = Path(".data/mentorfit/auto-research.json")
target.parent.mkdir(parents=True, exist_ok=True)
tmp = target.with_suffix(".tmp")
tmp.write_text(json.dumps(list(out.values()), ensure_ascii=False))
if out:
    tmp.replace(target)
print(
    "schools scanned, linked, cached, with interests; pages; people",
    len(set(unit(r) for r in rows)),
    len(set(u for u, url in links)),
    len(checked),
    len(set(k[1] for k in out)),
    sum(checked.values()),
    len(out),
)
