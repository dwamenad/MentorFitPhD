"""Preview-wide discovery. Input is campus registries and public navigation, never evaluation data."""

import collections, datetime, hashlib, json, os, re, runpy, sys, time, fcntl
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

if "production" in (os.getenv("NODE_ENV"), os.getenv("VERCEL_ENV")):
    raise SystemExit("local preview only")
r = runpy.run_path("tools/wide-rosters.py")
h = r["h"]
stage = Path(".cache/sweep")
stage.mkdir(parents=True, exist_ok=True)
lock = (stage / "lock").open("w")
if __name__ == "__main__":
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
schools = h["schools"]
counts = collections.Counter(x["host"] for x in schools.values())
roots = {
    u: s["host"]
    for u, s in schools.items()
    if counts[s["host"]] == 1 and s["host"].endswith(".edu")
}
world = {}


def register(country, school, src):
    if country == "US":
        return
    m = re.search(
        r"([\w-]+\.(?:ac\.uk|edu\.au|ca|fr))$",
        urlsplit(src.split(" ◆ ")[0]).hostname or "",
    )
    if m:
        world.setdefault(m[1], set()).add((country, school))


for f in ["directory", "research-profiles", "profile-subjects"]:
    for row in json.load(open("server/faculty/" + f + ".json")):
        register(row[2], row[1], row[7])
outside = Path(".data/mentorfit/outside.json")
if outside.exists():
    for row in json.loads(outside.read_text())["rows"]:
        register(row["country"], row["institution"], row["source"])
roots.update({k: k for k, v in world.items() if len(v) == 1})


def safe(u, url):
    try:
        x = urlsplit(url)
        return (
            u in roots
            and x.scheme == "https"
            and ("." + (x.hostname or "")).endswith("." + roots[u])
            and not (x.port or x.username or x.password or x.fragment)
            and len(url) < 280
            and (not x.query or re.fullmatch(r"page=\d{1,3}", x.query))
            and not re.search(
                r"login|auth/|account|alumni|student|archive|/20\d\d|/events?|/news|/blog|affiliat|emerit|advisory|vacanc|visiting|/jobs|committee|/staff-resources|intranet|\.pdf",
                url,
                re.I,
            )
        )
    except ValueError:
        return False


def cached():
    for base in [h["cache"], h["work"], Path(".cache/wide/world"), stage]:
        for p in base.glob("*/*.json"):
            u = p.parent.name
            f = p.with_suffix("")
            if (
                u not in roots
                or not f.exists()
                or time.time() - f.stat().st_mtime > 179 * 86400
            ):
                continue
            url = json.loads(p.read_bytes())[0]
            if isinstance(url, str) and safe(u, url):
                yield u, url, f


directory = re.compile(
    r"/(?:[\w-]*faculty(?:-and-staff|-staff|-directory|-listing|-members|-profiles)?|directory|people|our-people|academic-staff|professors|staff-directory|personnel)(?:/index)?(?:\.\w{2,5})?/?(?:\?page=\d+)?$",
    re.I,
)


def crawl(budget):
    pages = {(u, url): f for u, url, f in cached()}
    pending = collections.defaultdict(set)
    recent = set()
    for log in [stage / "fetch-outcomes.jsonl", h["work"] / "fetch-outcomes.jsonl"]:
        if log.exists():
            for line in log.open():
                t, u, url, status = json.loads(line)
                if time.time() - t < 86400 and status not in ("cached", "limit"):
                    recent.add((u, url))

    def offer(u, url):
        if (u, url) not in pages and (u, url) not in recent and safe(u, url):
            pending[u].add(url)

    # Replay redirects through the same campus and robots checks as newly found links.
    for ref in stage.glob("*/*.redirect"):
        target = ref.read_text()
        if directory.search(target):
            offer(ref.parent.name, target)
    present = {u for u, url in pages}
    for u, host in roots.items():
        if u not in present:
            offer(u, "https://www." + host + "/")
    for (u, url), f in pages.items():
        if not re.search(
            r"faculty|people|department|academic|directory|college|schools?|/index|/$",
            url,
            re.I,
        ):
            continue
        b = f.read_bytes()
        if not re.search(rb"faculty|/people|academic-staff|directory", b, re.I):
            continue
        for href in set(re.findall(rb"""href=["']([^"'<>\s]{1,270})["']""", b)):
            raw = href.decode(errors="ignore").split("#")[0]
            if directory.search(raw) or re.search(
                r"/(?:departments|faculties|academic-units|schools-and-colleges)/?$",
                raw,
            ):
                try:
                    offer(u, urljoin(url, raw).replace("http://", "https://", 1))
                except ValueError:
                    pass
    tasks = {
        u: [
            (v, "")
            for v in sorted(urls, key=lambda x: (not directory.search(x), len(x), x))[
                :budget
            ]
        ]
        for u, urls in pending.items()
    }
    print(
        "eligible domains, cached schools, queued schools/pages",
        len(roots),
        len(set(u for u, url in pages)),
        len(tasks),
        sum(map(len, tasks.values())),
        flush=True,
    )
    for unit, pairs in tasks.items():
        for url, _ in pairs:
            f = stage / unit / hashlib.sha256(url.encode()).hexdigest()
            if f.exists() and time.time() - f.stat().st_mtime > 179 * 86400:
                f.replace(f.with_suffix(".expired"))
    h["fetch"](budget, tasks, workers=32, work=stage, allowed=safe)


if "--fetch" in sys.argv:
    crawl(int(sys.argv[-1]))
clean = h["clean"]


def parse_card(lines, subject):
    if not 2 <= len(lines) <= 18:
        return
    name = r["s"]["roster_name"](lines[0])
    if not name or len(" ".join(lines)) > 720:
        return
    text = " ".join(lines[1:])
    if r["block"].search(text) or len(r["rank"].findall(text)) != 1:
        return
    title = next((s for s in lines[1:4] if r["rank"].search(s)), None)
    if (
        not title
        or len(title) > 155
        or re.search(
            r"\b(?:was|joined|since|named|became|previously|award|teaches|is|practice|acting)\b",
            title,
            re.I,
        )
    ):
        return
    m = r["rank"].search(title)
    if m.start() and not re.fullmatch(r"[A-Z][\w' .,&-]{0,78} ", title[: m.start()]):
        return
    tail = title[m.end() :]
    explicit = re.match(r" (?:of|in) ([^,;:|(/]+)", tail)
    if explicit:
        subject = (
            r["field"](re.split(r" and (?:Chair|Director|Head|Dean)", explicit[1])[0])
            or subject
        )
    return name, m[0], subject or "University faculty"


def cards(doc):
    title = " ".join(doc.xpath("//title//text()|//h1//text()"))
    if r["block"].search(title) or re.search(
        "alumni|in memoriam|affiliat|advisory|news|award|historical|obituary|speaker|committee|past faculty",
        title,
        re.I,
    ):
        return
    if not re.search(
        r"\b(faculty|directory|people|professors|academic staff|our team)\b",
        title,
        re.I,
    ):
        return
    scope = r["headings"]["heading"](doc)
    subject = next(iter(scope)) if len(scope) == 1 else ""
    for el in doc.xpath(
        "//script|//style|//nav|//footer|//aside|//noscript|//*[@hidden]"
    ):
        el.drop_tree()
    for el in doc.xpath("//a[@href]|//h2|//h3|//h4|//strong|//tr/td[1]"):
        raw = clean(el.text_content())
        if not 4 < len(raw) < 75 or not r["s"]["roster_name"](raw):
            continue
        for node in list(el.iterancestors())[:5]:
            if node.tag in ("main", "body", "html", "table", "tbody"):
                break
            lines = []
            for t in node.itertext():
                if clean(t):
                    lines.append(clean(t))
                if len(lines) > 18:
                    break
            if not lines or lines[0] != raw or len(lines) > 18:
                break
            if not any("Professor" in v for v in lines):
                continue
            if len(node.xpath(".//h2|.//h3|.//h4")) > 1:
                break
            if any(
                clean(a.text_content()) != raw
                and r["s"]["roster_name"](clean(a.text_content()))
                for a in node.xpath(".//a[@href]")
            ):
                break
            row = parse_card(lines, subject)
            if row:
                yield row
            break


def compile_snapshot():
    results = {}

    def offer(u, row, url, date):
        name, role, field = row
        key = u, name.casefold()
        rank = (field != "University faculty", date, url)
        if key not in results or results[key][0] < rank:
            results[key] = rank, [u, name, role, field, url, date]

    pages = collections.Counter()
    for u, url, f in cached():
        if not re.search(
            r"faculty|directory|people|professors|academic-staff|personnel|our-team",
            url,
            re.I,
        ):
            continue
        raw = f.read_bytes()
        if raw.count(b"Professor") < 2:
            continue
        try:
            doc = h["parse"](f)
        except (ValueError, ParserError):
            continue
        pages[u] += 1
        entries = set(cards(doc))
        if len(entries) < 2:
            continue
        date = (
            datetime.datetime.fromtimestamp(f.stat().st_mtime, datetime.timezone.utc)
            .date()
            .isoformat()
        )
        for row in sorted(entries):
            offer(u, row, url, date)
    # Individual pages previously screened for matching title, name heading, slug and adjacent rank.
    sections = Path(".cache/sections.ndjson")
    if sections.exists():
        for line in sections.open():
            u, name, role, url, date, lines = json.loads(line)
            if (
                not safe(u, url)
                or not r["s"]["roster_name"](name)
                or not re.search(
                    "/(?:people|faculty|staff|profiles?|directory|person)/", url
                )
            ):
                continue
            if lines[0].split(",")[0] != name or r["block"].search(" ".join(lines[:5])):
                continue
            title = next((v for v in lines[1:5] if v.startswith(role)), None)
            if title:
                row = parse_card([name, title], "")
                if row:
                    offer(u, row, url, date)
    us = []
    other = []
    known = set()
    for f in ["directory", "research-profiles", "profile-subjects"]:
        for name, school, *_ in json.load(open("server/faculty/" + f + ".json")):
            known.add((school, name.casefold()))
    for f in [outside, outside.with_name("wide-world.json")]:
        if f.exists():
            for x in json.loads(f.read_text())["rows"]:
                known.add((x["institution"], x["name"].casefold()))
    for _, row in sorted(results.values()):
        u, name, role, field, url, date = row
        if u in schools:
            us.append(row)
        else:
            country, school = next(iter(world[u]))
            if (school, name.casefold()) not in known:
                other.append(
                    dict(
                        name=name,
                        institution=school,
                        country=country,
                        department=field,
                        source=url,
                        profile=url,
                        area="",
                        checked=date,
                    )
                )
    print(
        "roster pages, schools, US rows, international rows",
        sum(pages.values()),
        len(pages),
        len(us),
        len(other),
    )
    for file, data in [("sweep.json", us), ("sweep-world.json", dict(rows=other))]:
        dst = outside.with_name(file)
        dst.parent.mkdir(exist_ok=True, parents=True)
        tmp = dst.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False))
        tmp.replace(dst)


if "--build" in sys.argv:
    compile_snapshot()
