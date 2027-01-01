"""Expand official university navigation and extract appointments for local preview.
No evaluation files, personal names, or manually supplied department URLs."""

from pathlib import Path
import collections, json, re, runpy, time, sys
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

m = runpy.run_path("tools/expand-campus-map.py")
h, w, d = m["h"], m["w"], m["d"]
stage = Path(".cache/wide")
stage.mkdir(exist_ok=True)
schools = h["schools"]


def classify(url, title):
    if re.search(
        "alumni|login|student|intranet|emerit|retired|adjunct|visiting|employment|news|staff-resources|career|giving|admissions|facilities|giving|/about/history",
        url + " " + title,
        re.I,
    ):
        return
    if re.fullmatch(
        r"(?:academic |all |our )?(?:colleges? (?:and|&) schools|schools (?:and|&) colleges|academic units|departments(?: (?:and|&) programs)?|colleges|schools|departments (?:and|&) centers|programs (?:and|&) departments|departments a-z|a-z index|academics|a-z|subject areas|academic departments|units)",
        title,
        re.I,
    ):
        return 1
    if re.fullmatch(
        r"(?:(?:meet|our|all|core|tenure.track|full.time|department|current|academic|regular) )*(?:people|directory|professors|faculty(?: (?:list|members|profiles|directory|and staff|& staff|listing))?)",
        title,
        re.I,
    ):
        return 0
    if (
        re.match(
            "^(?:the )?(?:school|college|department|division|program) of ", title, re.I
        )
        or title.lower() in m["labels"]
    ):
        return 2
    if re.fullmatch("Next(?: page)?[ ›»→]*", title, re.I) and re.search(
        "faculty|people|directory", url, re.I
    ):
        return 0


def scan():
    edges = {}
    files = []
    for u in schools:
        if d["hosts"][schools[u]["host"]] != 1:
            continue
        for folder in [h["cache"] / u, w / u]:
            for meta in folder.glob("*.json"):
                p = meta.with_suffix("")
                if not p.exists():
                    continue
                try:
                    base = json.loads(meta.read_bytes())[0]
                except (ValueError, IndexError):
                    continue
                if not isinstance(base, str) or not d["safe"](u, base):
                    continue
                raw = p.read_bytes()
                if raw.count(b"Professor") >= 2:
                    files.append([u, base, str(p)])
                if urlsplit(base).path.count("/") > 2 and not re.search(
                    r"faculty|academ|directory|people|colleges?|schools?|departments?|catalog|programs|/about|/index",
                    base,
                    re.I,
                ):
                    continue
                if not re.search(
                    rb"faculty|departments|colleges|directory|academics|people",
                    raw,
                    re.I,
                ):
                    continue
                try:
                    doc = h["parse"](p)
                except (ParserError, ValueError):
                    continue
                for a in doc.xpath("//a[@href]"):
                    href = a.get("href")
                    if href.startswith(("#", "mailto:", "tel:")):
                        continue
                    label = " ".join(a.text_content().split())
                    if not 2 < len(label) < 78:
                        continue
                    try:
                        url = (
                            urljoin(base, href)
                            .split("#")[0]
                            .replace("http://", "https://", 1)
                        )
                        if url == base or not d["safe"](u, url):
                            continue
                        query = urlsplit(url).query
                        if query and not re.fullmatch(
                            r"(?:page|paged|p)=\d{1,3}", query
                        ):
                            continue
                        k = classify(url, label)
                        if k is not None:
                            edges[u, url] = (k, label, base)
                    except ValueError:
                        continue
    (stage / "edges.json").write_text(
        json.dumps([[*key, *v] for key, v in edges.items()])
    )
    (stage / "files.json").write_text(json.dumps(files))
    print("Observed links", len(edges), "potential rosters", len(files), flush=True)


def expand():
    pending = collections.defaultdict(list)
    deferred = m["deferred_urls"](w / "fetch-outcomes.jsonl", time.time())
    for u, url, k, label, base in json.loads((stage / "edges.json").read_text()):
        dest = d["resolve"](u, url)
        p = d["key"](u, dest)
        if p.exists() or p.with_suffix(".attempt").exists() or (u, dest) in deferred:
            continue
        pending[u].append((k, len(dest), dest))
    todo = {
        u: [[url, ""] for _, _, url in sorted(set(rows))[:3]]
        for u, rows in pending.items()
    }
    print("Fetching", len(todo), sum(map(len, todo.values())), flush=True)
    h["fetch"](3, todo)


if __name__ == "__main__":
    if "--scan" in sys.argv:
        scan()
    if "--fetch" in sys.argv:
        expand()


def catalogs(fetch):
    hubs = collections.defaultdict(set)
    known = {}
    saved = stage / "catalog-roots.json"
    if "--reuse" in sys.argv and saved.exists():
        hubs = json.loads(saved.read_text())
    for u, s in ([] if hubs else schools.items()):
        if d["hosts"][s["host"]] != 1:
            continue
        pattern = re.compile(
            rb"https?://((?:[a-z-]+\.)?(?:catalogs?|bulletin|catalogue|academiccatalog|undergraduatecatalog|ecatalog|coursecatalog)\."
            + re.escape(s["host"].encode())
            + rb")/",
            re.I,
        )
        for folder in (w / u, h["cache"] / u):
            for meta in folder.glob("*.json"):
                p = meta.with_suffix("")
                if not p.exists():
                    continue
                base = json.loads(meta.read_bytes())[0]
                if not isinstance(base, str) or not d["safe"](u, base):
                    continue
                known[u, base] = p
                for host in set(pattern.findall(p.read_bytes())):
                    hubs[u].add("https://" + host.decode().lower() + "/")
    saved.write_text(json.dumps({u: sorted(links) for u, links in hubs.items()}))
    print("catalog hosts", len(hubs), flush=True)
    seen = set()
    deferred = m["deferred_urls"](w / "fetch-outcomes.jsonl", time.time())
    for i in range(4):
        queue = collections.defaultdict(list)
        current = []
        for u, urls in hubs.items():
            for original in sorted(urls):
                url = d["resolve"](u, original)
                if not d["safe"](u, url) or (u, url) in seen:
                    continue
                seen.add((u, url))
                p = known.get((u, url), d["key"](u, url))
                if (
                    not p.exists()
                    and (u, url) not in deferred
                    and not p.with_suffix(".attempt").exists()
                    and len(queue[u]) < 2
                ):
                    queue[u].append((url, ""))
                current.append((u, url, p))
        if fetch:
            print("catalog hop", i, sum(map(len, queue.values())), flush=True)
            h["fetch"](2, dict(queue), workers=36)
        hubs = collections.defaultdict(set)
        for u, url, p in current:
            if not p.exists():
                if p.with_suffix(".redirect").exists():
                    hubs[u].add(d["resolve"](u, url))
                continue
            try:
                doc = h["parse"](p)
            except (ParserError, ValueError):
                continue
            for a in doc.xpath("//a[@href]"):
                t = h["clean"](a.text_content())
                if re.search(
                    r"/(?:[a-z-]+-)?faculty(?:-directory|-listing)?/?$",
                    a.get("href"),
                    re.I,
                ) or re.fullmatch(
                    r"(?:the |our |college |undergraduate |university )?(?:faculty(?: (?:listing|roster|index|directory|and administration|and staff|by name))?|undergraduate(?: (?:bulletin|catalog|programs))?|college faculty|administration and faculty|faculty & administration|directory)",
                    t,
                    re.I,
                ):
                    dest = urljoin(url, a.get("href")).split("#")[0]
                    if d["safe"](u, dest) and not urlsplit(dest).query:
                        hubs[u].add(dest)


if __name__ == "__main__" and "--catalogs" in sys.argv:
    catalogs("--online" in sys.argv)


def colleges():
    # Optional supplementary search results must be bare college homepages.
    # A path, profile, department list, or cross-campus URL is never a seed.
    origins = stage / "college-origins.json"
    extra = json.loads(origins.read_text()) if origins.exists() else {}
    pending = collections.defaultdict(dict)
    for u, urls in extra.items():
        for url in urls:
            if (
                u in schools
                and d["safe"](u, url)
                and urlsplit(url).path == "/"
                and not urlsplit(url).query
            ):
                pending[u][url] = 0
    if "--fresh-origins" in sys.argv:
        pending = {
            u: links
            for u, links in pending.items()
            if any(not d["key"](u, x).exists() for x in links)
        }
    for u, url, k, label, base in json.loads((stage / "edges.json").read_text()):
        if "--fresh-origins" in sys.argv:
            break
        if (
            re.match(r"^(School|College) of ", label, re.I)
            and d["safe"](u, url)
            and urlsplit(url).path == "/"
        ):
            pending[u].setdefault(url, 1)
    seen = set()
    parents = []
    for hop in range(5):
        front = []
        tasks = collections.defaultdict(list)
        deferred = m["deferred_urls"](w / "fetch-outcomes.jsonl", time.time())
        for u, batch in pending.items():
            limit = 10 if extra.get(u) else 2
            for original in sorted(batch, key=lambda k: (batch[k], len(k), k)):
                url = d["resolve"](u, original)
                if (u, url) in seen or not d["safe"](u, url):
                    continue
                p = d["key"](u, url)
                if not p.exists():
                    if (
                        len(tasks[u]) >= limit
                        or p.with_suffix(".attempt").exists()
                        or (u, url) in deferred
                    ):
                        continue
                    tasks[u].append((url, ""))
                seen.add((u, url))
                front.append((u, url, p))
        print("college hop", hop, len(front), sum(map(len, tasks.values())), flush=True)
        h["fetch"](10, dict(tasks), workers=36)
        pending = collections.defaultdict(dict)
        for u, url, p in front:
            if not p.exists():
                if p.with_suffix(".redirect").exists():
                    pending[u][d["resolve"](u, url)] = 0
                continue
            try:
                doc = h["parse"](p)
            except (ValueError, ParserError):
                continue
            for a in doc.xpath("//a[@href]"):
                try:
                    dest = (
                        urljoin(url, a.get("href"))
                        .split("#")[0]
                        .replace("http://", "https://", 1)
                    )
                    if not d["safe"](u, dest) or urlsplit(dest).query:
                        continue
                    t = h["clean"](a.text_content())
                    rank = classify(dest, t)
                    if re.match(
                        r"^(?:academic )?(?:departments?|schools|programs) (?:and|&) (?:academic )?(?:programs|departments|centers|institutes|schools)",
                        t,
                        re.I,
                    ):
                        rank = 0
                    if rank is None and re.fullmatch(
                        r"(?:[A-Z][a-z]+ ){1,4}(?:Sciences?|Studies|Biology|Engineering|Chemistry|Mathematics|Psychology)(?: Program)?",
                        t,
                    ):
                        rank = 2
                    if rank is None:
                        continue
                    pending[u][dest] = rank
                    parents.append([u, dest, t, url])
                except ValueError:
                    continue
        (stage / "college-links.json").write_text(json.dumps(parents))


if __name__ == "__main__" and "--colleges" in sys.argv and "--online" in sys.argv:
    colleges()
