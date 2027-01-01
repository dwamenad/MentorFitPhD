"""Discover and enrich faculty from same-campus public pages. Python 3.12, requests and lxml."""

import collections, concurrent.futures as cf, datetime, gzip, hashlib, json, re, time, unicodedata
from pathlib import Path
from urllib.parse import urlsplit, urljoin, unquote
from urllib.robotparser import RobotFileParser
from lxml import html
import requests
import sys

root = Path("server/faculty")
cache = Path(".cache/rosters")
work = Path(".cache/profile-refresh")
work.mkdir(exist_ok=True, parents=True)
schools = {s["id"]: s for s in json.loads((root / "us-schools.json").read_text())}


def clean(s):
    return " ".join(s.split()).strip(" |,:;-")


def norm(s):
    return re.sub(
        "[^a-z ]", "", unicodedata.normalize("NFD", s.lower().replace("-", " "))
    ).split()


def url_words(value):
    # Keep path segments and slug components separate without changing name keys.
    return norm(re.sub(r"[/_.+]+", " ", unquote(value)))


def allowed(unit, u):
    try:
        x = urlsplit(u)
        host = schools[unit]["host"].lower()
        return bool(
            x.scheme == "https"
            and x.hostname
            and host.endswith(".edu")
            and ("." + x.hostname).endswith("." + host)
            and not (x.port or x.username or x.password or x.fragment)
            and len(u) < 320
            and not re.search(
                r"login|logout|signin|account|adfs|/auth|/news|/event|/archive|alumni|/stories|/blog|/20[012]\d/|/jobs|/media/|/calendar|\.(pdf|jpg|png|docx?|xlsx?|zip|css|js)\b",
                u,
                re.I,
            )
        )
    except ValueError:
        return False


def pages():
    for f in sorted(cache.glob("[0-9]*/*.json")):
        unit = f.parent.name
        if unit not in schools:
            continue
        try:
            u, links = json.loads(f.read_bytes())[:2]
        except (ValueError, IndexError, TypeError):
            continue
        if allowed(unit, u) and f.with_suffix("").exists():
            yield unit, u, f.with_suffix(""), links


def parse(path):
    return html.fromstring(path.read_bytes(), parser=html.HTMLParser(encoding="utf8"))


def discover():
    known = collections.defaultdict(dict)
    for src in ("us-index", "us-rosters"):
        d = json.load(gzip.open(root / (src + ".json.gz")))
        for u, n, r, f, k, *_ in d["people"]:
            w = norm(n)
            if len(w) > 1:
                known[u][tuple(w)] = (n, f)
    seen = set()
    opportunities = collections.defaultdict(dict)

    def offer(unit, url, label):
        if not allowed(unit, url):
            return
        w = norm(re.split(r",|\s+\(", re.sub(r"^(Dr\.?|Prof\.?)\s+", "", label))[0])
        path = norm(urlsplit(url).path.split("/")[-1].split(".")[0])
        if len(w) < 2 or len(w) > 5 or tuple(w) not in known[unit]:
            return
        n, f = known[unit][tuple(w)]
        if len(w[-1]) < 2 or w[-1] not in path and w[-1] not in url_words(urlsplit(url).path):
            return
        opportunities[unit][url] = (0 if f == "University faculty" else 1, n)

    for unit, u, path, links in pages():
        seen.add(u)
        if not known[unit]:
            continue
        if isinstance(links, dict):
            for url, label in links.items():
                if label:
                    offer(unit, url, label)
        if "xml" in u or not re.search(
            "faculty|people|staff|directory|professor|mentor|supervisor", u, re.I
        ):
            continue
        try:
            doc = parse(path)
        except Exception:
            continue
        for el in doc.xpath("//a[@href]"):
            try:
                url = urljoin(u, el.get("href")).split("#")[0]
            except ValueError:
                continue
            if url != u:
                offer(unit, url, clean(el.text_content()))
    tasks = {
        k: [
            (u, n)
            for u, (p, n) in sorted(
                v.items(),
                key=lambda x: (x[1][0], hashlib.sha256(x[0].encode()).digest()),
            )
            if u not in seen
        ]
        for k, v in opportunities.items()
    }
    (work / "queue.json").write_text(json.dumps(tasks))
    print("Queued", sum(map(len, tasks.values())), len(tasks), flush=True)


def fetch(limit, tasks=None, *, workers=14, work=work, allowed=allowed):
    if tasks is None:
        tasks = json.loads((work / "queue.json").read_text())
    agent = "MentorFitResearch"

    def campus(item):
        with requests.Session() as session:
            return list(visit_campus(item, session))

    def visit_campus(item, session):
        unit, urls = item
        rules = {}
        last = 0
        count = 0

        def download(url):
            nonlocal last
            time.sleep(max(0, last + 1 - time.monotonic()))
            last = time.monotonic()
            session.cookies.clear()
            with session.get(
                url,
                headers={"User-Agent": agent + "/1.0"},
                timeout=(4, 8),
                allow_redirects=False,
                stream=True,
            ) as r:
                if r.status_code == 429:
                    raise StopIteration
                if r.status_code in (301,302,303,307,308) and not url.endswith('/robots.txt'):
                    dest=urljoin(url,r.headers.get('Location','')).split('#')[0]
                    if dest!=url and allowed(unit,dest) and not urlsplit(dest).query:
                        (work/unit/hashlib.sha256(url.encode()).hexdigest()).with_suffix('.redirect').write_text(dest)
                if r.status_code != 200:
                    return r.status_code, b""
                buf = r.raw.read(2500000, decode_content=True)
                return (r.status_code, buf) if len(buf) < 2500000 else (413, b"")

        paused = False
        for url, n in urls:
            if paused:
                yield unit, url, "paused after 429"
                continue
            if count >= limit:
                yield unit, url, "limit"
                continue
            if not allowed(unit, url):
                yield unit, url, "outside campus scope"
                continue
            key = work / unit / hashlib.sha256(url.encode()).hexdigest()
            key.parent.mkdir(exist_ok=True)
            if key.exists() and key.with_suffix(".json").exists():
                yield unit, url, "cached"
                continue
            host = urlsplit(url).hostname
            try:
                if host not in rules:
                    rules[host] = None
                    code, b = download("https://" + host + "/robots.txt")
                    if code not in (200, 404, 410):
                        yield unit, url, "robots unavailable"
                        continue
                    rp = RobotFileParser()
                    rp.parse(b.decode(errors="ignore").splitlines())
                    rules[host] = rp
                rp = rules[host]
                if (
                    not rp
                    or not rp.can_fetch(agent, url)
                    or (rp.crawl_delay(agent) or 0) > 10
                ):
                    yield unit, url, "robots restriction" if rp else "robots unavailable"
                    continue
                count += 1
                time.sleep(
                    max(0, last + (rp.crawl_delay(agent) or 1) - time.monotonic())
                )
                key.with_suffix(".attempt").touch()
                code, b = download(url)
                if code == 200 and (
                    b"<html" in b.lower() or n == "sitemap" and b"<loc>" in b
                ):
                    tmp = key.with_suffix(".part")
                    tmp.write_bytes(b)
                    tmp.replace(key)
                    tmp.write_text(json.dumps([url,n]))
                    tmp.replace(key.with_suffix(".json"))
                    yield unit, url, "saved"
                else:
                    yield unit, url, f"HTTP {code}" if code != 200 else "unsupported content"
            except StopIteration:
                paused = True
                yield unit, url, "HTTP 429"
            except (requests.RequestException, OSError, ValueError) as error:
                yield unit, url, type(error).__name__
                continue

    with cf.ThreadPoolExecutor(workers) as pool:
        with (work / "fetch-outcomes.jsonl").open("a") as log:
            for batch in pool.map(campus, sorted(tasks.items(), key=lambda x: -len(x[1]))):
                for unit, url, status in batch:
                    log.write(json.dumps([time.time(), unit, url, status]) + "\n")


if __name__ == "__main__" and "discover" in sys.argv:
    discover()
    fetch(int(sys.argv[-1]))


def expand():
    # Additional campuses can expose the same public profiles without name anchors.
    existing = json.loads((work / "queue.json").read_text())
    todo = {
        u: [("https://" + s["host"] + "/sitemap.xml", "sitemap")]
        for u, s in schools.items()
        if not existing.get(u)
    }
    found = collections.defaultdict(set)

    def add(unit, url):
        if not allowed(unit, url):
            return
        if not re.search(
            r"/(?:faculty|faculty-staff|faculty-directory|faculty-profiles|people|professors|profiles|directory|bio|profile|person|researchers)/([a-z]+[-_][a-z_-]+)(?:\.html?|\.php|\.aspx)?/?$",
            url,
            re.I,
        ):
            return
        if re.search(
            r"/(?:faculty|graduate|undergraduate|staff|student|office|program|department|research|current|about|contact|emerit|visiting|adjunct|campus|meet|our|search|index|academic|school|college|university|admission|news|resources|all|how|what|directory)[-_][^/]+/?$",
            url,
            re.I,
        ):
            return
        found[unit].add(url)

    for unit, url, path, links in pages():
        if unit not in todo:
            continue
        if "sitemap" in url:
            todo[unit] = []
        if isinstance(links, dict):
            for link in links:
                add(unit, link)
    if "--offline-sitemaps" not in sys.argv:
        fetch(1, todo)
    for f in work.glob("[0-9]*/*.json"):
        if json.loads(f.read_text())[1] != "sitemap":
            continue
        for link in re.findall(
            "<loc>\\s*(https://[^< ]+)", f.with_suffix("").read_text(errors="ignore")
        ):
            add(f.parent.name, link)
    queue = {
        i: [
            (u, "")
            for u in sorted(v, key=lambda s: hashlib.sha256(s.encode()).digest())
        ]
        for i, v in found.items()
    }
    (work / "extra.json").write_text(json.dumps(queue))
    print("New campus links", len(queue), sum(map(len, queue.values())), flush=True)
    fetch(8, queue)


if __name__ == "__main__" and "expand" in sys.argv:
    expand()

role = re.compile(r"\bprofessor\b", re.I)
invalid = re.compile(
    r"\b(emerit\w*|obituary|retired|visiting|memorial|deceased|in memoriam|formerly|former|adjunct|passed away|in memory of)\b",
    re.I,
)
head = re.compile(
    r"^(?:(?:current|primary|selected|areas of|scholarly|academic|professional) )?(?:research (?:interests?|areas?|focus|expertise|topics?|specialties|specializations?)|areas? of (?:expertise|research|specialization)|expertise|research|specializations?|scholarly interests?)$",
    re.I,
)
statement = re.compile(
    r"\b(?:research (?:interests?|focus|program|areas?|expertise|work) (?:is |are )?(?:on |in |includes? |focuses on |center(?:s|ed)? on |span |lie in |range from )?|research (?:focuses on|examines|explores|investigates|centers on|includes|addresses|spans|concerns|is focused on) |I (?:study|investigate|research|examine|focus on) )",
    re.I,
)


def safe_text(s):
    s = clean(s)
    if statement.search(s):
        s = s[statement.search(s).end() :]
    s = clean(
        re.sub(
            r"^(?:includes?|are|is|lie|focus(?:es)?|centers?)\s+(?:in |on |at )?",
            "",
            s,
            flags=re.I,
        )
    ).strip(".")
    if re.search(
        r"^(and |that |has |have |at |published |as |he |she |my |we |I |our |in |interests |on |the following|his |her |Dr\.|research |for |these |they |currently |is |this |to |learn |see |with |of |contracts|areas of)|\b(funded by|sponsored research|faculty|journal|teaches|curriculum vitae|honors student|scholarships?|principal investigator|biography|member of|awards?|admissions|featured|patents?|speaking engagements)\b",
        s,
        re.I,
    ):
        return ""
    if len(s.split()) > 22:
        s = re.split(
            r"[.;]|, (?:including|with|which|where|using|particularly|as well|such as)",
            s,
        )[0]
        if len(s.split()) > 22:
            return ""
    if (
        not 6 <= len(s) <= 360
        or re.search(
            r"@|[<>]|https?:|www\.|\d{4}|\b(office|email|phone|click|publications?|curriculum vitae|courses?|biography|contact|website|linkedin|faculty directory|view all|read more|university|professor|publications|education and|associate director|skip to|department of|learn more|google scholar|download)\b",
            s,
            re.I,
        )
        or invalid.search(s)
        or re.fullmatch(r"from a|[a-z]+, [a-z]|two[- ]fold|two interrelated areas|lab members|coming soon|(?:Mr|Ms|Mrs|Prof)\. .+", s, re.I)
    ):
        return ""
    if len(norm(s)) < 2 or not s[0].isalpha() or head.fullmatch(s):
        return ""
    return s


def candidate(doc, url, expected):
    for el in doc.xpath(
        "//script|//style|//nav|//footer|//form|//svg|//noscript|//aside|//*[@hidden]"
    ):
        el.drop_tree()
    title = clean(" ".join(doc.xpath("//title/text()")))
    main = (doc.xpath('//main|//*[@role="main"]') or [doc])[0]
    lines = [clean(t) for t in main.itertext() if clean(t)]
    if not lines or invalid.search(title + " " + " ".join(lines[:16])):
        return

    def name(s):
        s = re.sub(r"^(?:(?:Dr|Prof)\.?|Professor)\s+", "", s, flags=re.I)
        s = re.split(
            r",|\s+(?:Ph\.?D|MD|EdD|MBA|MFA|M\.D\.|JD|PE)\b|\s+[|–—-]\s+", s, flags=re.I
        )[0].strip()
        if not 2 <= len(s.split()) <= 5 or not re.fullmatch(r"[A-Za-zÀ-ž. '’\-]+", s):
            return ""
        if re.search(
            r"\b(staff|faculty|directory|teaching|department|school|members?|profiles?|academics?|program|our|professor|college|university|chair|director|associate|assistant|contact|people|search|students?|information|sciences?|research|engineering|arts?|graduate|education|studies|center|health|healthcare|administration|management|business)\b",
            s,
            re.I,
        ):
            return ""
        return s

    names = [name(clean(e.text_content())) for e in main.xpath(".//h1|.//h2")[:5]] + [
        name(title)
    ]
    for n in names:
        w = norm(n)
        if (
            len(w) < 2
            or len(w[-1]) < 3
            or any(
                not t[0].isupper()
                and t not in ("van", "von", "de", "del", "da", "der", "dos", "du", "la")
                for t in n.split()
            )
        ):
            continue
        if re.search(
            r"\b(committee|fellowships?|scholarship|scholarships|glory|honors|staff|resource|news|student|faculty|fund|faculty|distinguished|awards?|publications?|library|clinical|medical|appointments|the|our|us|advisory|contact|leadership|alumni|team|alumnus|science|history|workshop|symposium|mathematics)\b",
            n,
            re.I,
        ):
            continue
        if expected and w != norm(expected):
            continue
        if w[-1] not in url_words(urlsplit(url).path) and w[-1] not in url_words(
            urlsplit(url).hostname
        ):
            continue
        if not all(t in norm(title) for t in [w[0], w[-1]]) and not expected:
            continue
        pos = next((j for j, t in enumerate(lines[:55]) if norm(name(t)) == w), None)
        if pos is None:
            continue
        near = lines[pos + 1 : pos + 10]
        if invalid.search(" ".join(near)):
            continue
        if not any(
            role.search(x)
            and len(x) < 115
            and not re.search(
                r"\b(was|is|became|as|served|previously|joined|earned|former)\b|[@\d]",
                x,
                re.I,
            )
            for x in near
        ):
            continue
        if not expected and len(w[0]) < 2:
            continue
        for j, t in enumerate(lines[pos : pos + 120], pos):
            k, _, v = t.partition(":")
            if not head.fullmatch(clean(k)):
                continue
            s = safe_text(v or next(iter(lines[j + 1 : j + 2]), ""))
            if s and not set(norm(s)).issubset(w) and (k.lower() != "research" or len(s) > 30):
                return expected or n, s, "section"
        for t in lines[pos : pos + 90]:
            hit = statement.search(t)
            if hit:
                s = safe_text(re.split(r"\.\s+", t[hit.end() :])[0].strip(" .,:"))
                if s and len(s) >= 18 and len(norm(s)) >= 3:
                    return expected or n, s, "biography"
        # Preserve an explicit discipline when no research description is
        # available. Never label an appointment as a research biography.
        for line in near:
            match = re.fullmatch(
                r"(?:(?:Assistant|Associate|Full|Clinical) )?Professor (?:of|in) ([A-Z][A-Za-z &-]{5,74})", line
            )
            if match:
                field = match[1]
                if (safe_text(field) and len(field.split()) <= 7 and
                    not re.search(r"\b(?:Practice|Instruction|Teaching|Residence|Emeritus|Director|Head|Chair|Dean|Staff|School|College|Department|Program|Professor|Division|Center|Programs|Coordinator|Specialist|PhD|PMHNP|and$|of$)\b", field, re.I)):
                    return expected or n, field, "appointment"
        return


def compile_profiles():
    records = {}
    scanned = collections.Counter()
    # A URL offered by multiple campuses is not evidence for any one of them.
    ambiguous_file = work / "ambiguous-hosts.json"
    seen = set(json.loads(ambiguous_file.read_text())) if ambiguous_file.exists() else set()

    def visit(unit, u, p, expected=""):
        if u in seen or not allowed(unit, u) or "xml" in u:
            return
        seen.add(u)
        scanned[unit] += 1
        b = p.read_bytes()
        if b"professor" not in b.lower() or len(b) > 3000000:
            return
        try:
            hit = candidate(parse(p), u, expected)
        except (ValueError, TypeError, IndexError):
            return
        if not hit:
            return
        n, s, method = hit
        if len(n) > 65 or re.search(
            r"\b(?:PhD|MEd|MBA|MFA|MPH|DDS|MHS|JD|Jr|III|MSW|RD|DPT|Staff|School|Pharmacy|Bio|Dean|Endowed|Center|Department)\b",
            n,
        ):
            return
        key = (unit, " ".join(norm(n)))
        date = (
            datetime.datetime.fromtimestamp(p.stat().st_mtime, datetime.timezone.utc)
            .date()
            .isoformat()
        )
        if key not in records or (method != "appointment", len(s)) > (records[key][5] != "appointment", len(records[key][2])):
            records[key] = [unit, n, s, u, date, method]

    for p in sorted(work.glob("[0-9]*/*.json")):
        u, n = json.loads(p.read_text())
        if n != "sitemap" and p.with_suffix("").exists():
            visit(p.parent.name, u, p.with_suffix(""), n)
    for unit, u, p, links in pages():
        visit(unit, u, p)
    common = collections.Counter((r[0], r[2]) for r in records.values())
    rows = sorted(r for r in records.values() if common[r[0], r[2]] <= 3)
    counts = collections.Counter(r[0] for r in rows)
    (work / "proposed.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
    (work / "coverage.json").write_text(
        json.dumps([[i, s["name"], scanned[i], counts[i]] for i, s in schools.items()])
    )
    print(sum(scanned.values()), len(scanned), len(rows), len(counts), flush=True)


if __name__ == "__main__" and "compile" in sys.argv:
    compile_profiles()


def release():
    rows = json.loads((work / "proposed.json").read_text())
    roster = collections.defaultdict(list)
    for fname in ("us-index", "us-rosters"):
        snap = json.load(gzip.open(root / (fname + ".json.gz")))
        for unit, name, role, field, index, *rest in snap["people"]:
            roster[unit, tuple(norm(name))].append(
                [name, field, snap["sources"][index], any(rest)]
            )
    # The hand-reviewed directory is also browsable. Keep its role and
    # review date independent, indexing matching pages only as extra subjects.
    existing = set()
    for filename in ("directory.json", "research-profiles.json"):
        for row in json.loads((root / filename).read_text()):
            if row[2] == "US" and row[4] != "Grant lead":
                existing.add((row[1], row[0].casefold()))
    accepted = []
    methods = collections.Counter()
    for unit, n, t, u, date, mode in rows:
        if (
            not allowed(unit, u)
            or not safe_text(t)
            or (len(norm(t)) == 2 and norm(t)[0] == norm(n)[0] and len(norm(t)[1]) == 1)
            or re.search(r"[<>@\r\n]|^[-=+]", n + t)
        ):
            continue
        matches = roster[unit, tuple(norm(n))]
        if len(matches) > 1 or (matches and matches[0][0] != n):
            continue
        if (schools[unit]["name"], n.casefold()) in existing:
            kind = "separate"
        elif not matches:
            kind = "new"
        elif matches[0][3]:
            kind = "separate"
        elif matches[0][1] == "University faculty":
            kind = "generic"
        elif clean(matches[0][1]).lower() == t.lower():
            continue
        else:
            kind = "additional"
        if len(norm(n)) < 2 or len(norm(n)[0]) < 2:
            continue
        # A source with an independent review date is never evidence for a doctoral role.
        accepted.append([unit, n, t, u, date, mode, kind])
        methods[kind] += 1
    if not accepted:
        raise ValueError("Refusing an empty release")
    out = root / "us-profiles.json.gz"
    tmp = out.with_suffix(".tmp")
    tmp.write_bytes(
        gzip.compress(
            json.dumps(accepted, ensure_ascii=False, separators=(",", ":")).encode(),
            mtime=0,
        )
    )
    tmp.replace(out)
    import csv

    counts = collections.Counter(r[0] for r in accepted)
    with (work / "coverage.csv").open("w") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "IPEDS",
                "Institution",
                "Pages considered",
                "Candidates",
                "Profiles retained",
            ]
        )
        for row in json.loads((work / "coverage.json").read_text()):
            w.writerow(row + [counts[row[0]]])
    print(len(accepted), len(counts), dict(methods))


if __name__ == "__main__" and "release" in sys.argv:
    release()


def cached_links():
    for unit, u, _, links in pages():
        if isinstance(links, dict):
            for href, label in links.items():
                if isinstance(label, str):
                    yield unit, href, label
    for meta in sorted(work.glob("[0-9]*/*.json")):
        path = meta.with_suffix("")
        if not path.exists():
            continue
        u, name = json.loads(meta.read_text())
        if name == "sitemap":
            continue
        try:
            for a in parse(path).xpath("//a[@href]"):
                yield meta.parent.name, urljoin(u, a.get("href")).split("#")[0], clean(
                    a.text_content()
                )
        except (ValueError, TypeError):
            continue


def build_frontier():
    # Investigator names are search hints only. The official page must
    # independently pass the same role, identity and topic checks.
    projects = collections.defaultdict(list)
    for unit, name, _ in json.load(gzip.open(root / "us-index.json.gz"))[
        "investigators"
    ]:
        projects[unit, tuple(norm(name))].append(name)
    directories = collections.defaultdict(dict)
    profiles = collections.defaultdict(dict)
    seen = {url for _, url, _, _ in pages()}
    for unit, url, label in cached_links():
        if url in seen or not allowed(unit, url):
            continue
        if re.search(r"[?&](_ga|utm_\w+|fbclid|gclid)=", url, re.I):
            continue
        path = urlsplit(url).path.lower().rstrip("/")
        if re.search(
            r"/(faculty|faculty-directory|people|professors|our-faculty|faculty-staff|faculty-and-staff)(/index)?(\.html?|\.php|\.aspx)?$",
            path,
        ):
            directories[unit][url] = ""
            continue
        words = norm(re.split(r",|\s+\(", re.sub(r"^Dr\.?\s+", "", label))[0])
        if not 2 <= len(words) <= 5 or words[-1] not in url_words(path):
            continue
        names = projects.get((unit, tuple(words)), [])
        if len(names) == 1:
            profiles[unit][url] = names[0]
        elif (words[0] in url_words(path)
              and not set(words).intersection({"faculty","staff","school","people","department","directory","program","college","services","office"})
              and re.search(
            r"/(faculty|people|profiles?|directory)/", path
        )):
            profiles[unit].setdefault(url, "")
    for key, records in [("departments", directories), ("linked", profiles)]:
        queue = {
            k: sorted(v.items(), key=lambda pair: (not pair[1], pair[0]))
            for k, v in records.items()
        }
        (work / (key + ".json")).write_text(json.dumps(queue))
        print(
            key,
            len(queue),
            sum(map(len, queue.values())),
            sum(bool(n) for pairs in queue.values() for _, n in pairs),
            flush=True,
        )


def remaining(keys):
    tasks = collections.defaultdict(dict)
    for key in keys:
        for unit, pairs in json.loads((work / (key + ".json")).read_text()).items():
            for url, expected in pairs:
                path = work / unit / hashlib.sha256(url.encode()).hexdigest()
                if not path.exists() or not path.with_suffix(".json").exists():
                    tasks[unit].setdefault(url, expected)

    # Prioritize untried URLs, then retry the oldest failed requests.
    def attempted(unit, pair):
        marker = (
            work / unit / (hashlib.sha256(pair[0].encode()).hexdigest() + ".attempt")
        )
        return marker.stat().st_mtime if marker.exists() else 0

    return {
        k: sorted(v.items(), key=lambda pair: attempted(k, pair))
        for k, v in tasks.items()
    }


if __name__ == "__main__":
    if sys.argv[1:2] == ["frontier"]:
        build_frontier()
    elif sys.argv[1:2] == ["resume"]:
        keys = sys.argv[3:] or ["linked", "queue", "extra"]
        if not set(keys) <= {"linked", "queue", "extra", "departments"}:
            raise ValueError("Unknown queue")
        tasks = remaining(keys)
        print("Pending", len(tasks), sum(map(len, tasks.values())), flush=True)
        fetch(int(sys.argv[2]), tasks)
        print("Remaining", sum(map(len, remaining(keys).values())))


def investigator_review():
    import csv

    profiles = collections.defaultdict(list)
    for unit, name, topic, url, *_ in json.load(
        gzip.open(root / "us-profiles.json.gz")
    ):
        profiles[unit, tuple(norm(name))].append((name, topic, url))
    with (work / "project-review.csv").open("w", newline="") as out:
        w = csv.writer(out)
        w.writerow(
            [
                "Campus",
                "Investigator",
                "Agency",
                "Award ID",
                "Project",
                "Profile name",
                "Topic",
                "Faculty URL",
                "Status",
            ]
        )
        for unit, name, awards in json.load(gzip.open(root / "us-index.json.gz"))[
            "investigators"
        ]:
            for person, topic, url in profiles.get((unit, tuple(norm(name))), []):
                for title, agency, award, _ in awards:
                    values = [
                        schools[unit]["name"],
                        name,
                        agency,
                        award,
                        title,
                        person,
                        topic,
                        url,
                        "Candidate only",
                    ]
                    w.writerow(
                        [
                            (
                                "'" + s
                                if s.lstrip().startswith(("=", "+", "-", "@"))
                                else s
                            )
                            for s in values
                        ]
                    )


if __name__ == "__main__" and "review" in sys.argv:
    investigator_review()
