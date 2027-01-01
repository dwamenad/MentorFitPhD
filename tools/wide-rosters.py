"""Extract campus-wide catalog appointments and discipline-grouped faculty lists."""

import collections, datetime, json, re, runpy
from pathlib import Path
from lxml.etree import ParserError

s = runpy.run_path("tools/roster-supplement.py")
h = s["h"]
headings = runpy.run_path("tools/roster-headings.py")
rank = re.compile(
    r"\b(?:(?:Assistant|Associate|Full|Distinguished|Research|Clinical|Teaching|University) ){0,3}Professor\b"
)
block = re.compile(
    r"\b(?:retir\w*|formerly|emerit\w*|visiting|former|deceased|in memoriam|adjunct|honorary|part.time|temporary|affiliate|courtesy|postdoc\w*|student|vacant|endowed professorship)\b",
    re.I,
)
labels = {headings["field"](x) for x in headings["subjects"]}


def field(v):
    v = re.sub(
        r"^(?:Department|School|Division) of | Department$", "", v.strip(" .,:;")
    )
    if not re.fullmatch(r"[A-Z][a-zA-Z &,-]{3,70}", v) or block.search(v):
        return ""
    if re.search(
        r"\b(?:faculty|office|professor|university|director|chair|staff|admissions|people|contact|about|assistant|programs?|department|school|graduate|other|general)\b",
        v,
        re.I,
    ):
        return ""
    return v if headings["field"](v) in labels else ""


def appointments(doc):
    title = " ".join(doc.xpath("//title//text()|//h1//text()"))
    if block.search(title) or not re.search(
        r"\b(faculty|professors|people|directory|academic staff)\b", title, re.I
    ):
        return
    for junk in doc.xpath("//nav|//script|//style|//aside|//footer|//form|//noscript"):
        junk.drop_tree()
    scope = headings["heading"](doc)
    page = field(next(iter(scope))) if len(scope) == 1 else ""
    # One bounded row per appointment. Never carry the last field across tables.
    for item in doc.xpath(
        '//tr[td]|//p[strong or b]|//li[strong or b]|//article[.//h3]|//div[contains(@class,"card") or contains(@class,"person") or contains(@class,"people-item")]'
    ):
        if item.tag == "tr":
            cells = item.xpath("./td")
            if len(cells) < 2:
                continue
            name = h["clean"](cells[0].text_content())
            lines = [h["clean"](v.text_content()) for v in cells[1:]]
        else:
            lines = [h["clean"](v) for v in item.itertext() if v.strip()]
            if not 2 <= len(lines) <= 16:
                continue
            name = lines.pop(0)
        name = name.strip("* ")
        plain = re.sub(r" \([A-Z][a-z]+\)(?= )", "", name)
        valid = s["roster_name"](plain)
        name = name if plain != name and valid == plain else valid
        lines = [
            re.sub(r", Former (?:Dean|Provost|Chair)$", "", line) for line in lines
        ]
        if not name or block.search(" ".join(lines)) or len(" ".join(lines)) > 650:
            continue
        roles = [line for line in lines if rank.search(line)]
        if len(roles) != 1:
            continue
        role = roles[0]
        if len(role) > 280:
            continue
        match = rank.search(role)
        suffix = role[match.end() :]
        explicit = re.match(r" (?:of|in) ([^;:/()|]+)", suffix)
        if explicit:
            subject = field(
                re.split(
                    ", | and (?:(?:Associate|Assistant|Vice) )*(?:Chair|Director|Dean|Head|Chief|Provost|President)\\b",
                    explicit[1],
                )[0]
            )
            # Endowed titles can describe an administrative chair rather
            # than a discipline. Require an explicit subsequent professorship.
            if not subject:
                subjects = {
                    field(part)
                    for part in re.findall(
                        r"; (?:[A-Z][A-Za-z.]+ )*Professor of ([^;,]+)", role
                    )
                }
                subjects.discard("")
                if len(subjects) == 1:
                    subject = subjects.pop()
        else:
            if re.fullmatch(
                r" and (?:(?:Department|Associate|Undergraduate|Graduate|Program) )?(?:Chair|Director|Head)(?: of [A-Za-z &-]+| for [A-Za-z &-]+)?",
                suffix,
            ):
                suffix = ""
            if suffix.strip(" .,;") or role[: match.start()].strip():
                continue
            subject = page
            if item.tag == "tr":
                heading = item.xpath(
                    "ancestor::table[1]/preceding::*[self::h2 or self::h3 or self::h4][1]"
                )
                if heading:
                    subject = field(h["clean"](heading[0].text_content())) or subject
        if subject:
            yield name, match.group(), subject


def build():
    hosts = collections.Counter(v["host"] for v in h["schools"].values())
    rows = collections.defaultdict(set)
    stats = collections.Counter()
    for u, school in h["schools"].items():
        if hosts[school["host"]] != 1:
            continue
        for folder in [h["work"] / u, h["cache"] / u]:
            for meta in folder.glob("*.json"):
                path = meta.with_suffix("")
                if not path.exists():
                    continue
                if path.stat().st_size > 2500000:
                    continue
                raw = path.read_bytes()
                if raw.count(b"Professor") < 3 or not re.search(
                    rb'<(?:tr|article|strong|b[ >]|[^>]+class="[^"]*(?:card|person|people-item))',
                    raw,
                    re.I,
                ):
                    continue
                url = json.loads(meta.read_bytes())[0]
                if not isinstance(url, str) or not h["allowed"](u, url):
                    continue
                if re.search(
                    r"members(?:/|$)|affiliat|network|/mentors|advisory|committee|consorti|/partners|collaborat|joint-program|archive|emerit|retired|past-|obituar|honorary|/20(?:1\d|2[0-4])[-/]|/student|/courses?/|/awards/",
                    url,
                    re.I,
                ):
                    continue
                stats[u] += 1
                try:
                    cards = set(appointments(h["parse"](path)))
                except (ValueError, ParserError):
                    continue
                if len(cards) < 3:
                    continue
                date = (
                    datetime.datetime.fromtimestamp(
                        path.stat().st_mtime, datetime.timezone.utc
                    )
                    .date()
                    .isoformat()
                )
                for name, role, subject in cards:
                    rows[u, name.lower()].add((name, role, subject, url, date))
    result = []
    for (u, _), options in sorted(rows.items()):
        if len({v[2] for v in options}) != 1:
            continue
        name, role, subject, url, date = max(options, key=lambda v: (v[4], v))
        result.append([u, name, role, subject, url, date])
    print(
        "examined",
        sum(stats.values()),
        len(stats),
        "candidates",
        len(result),
        len(set(r[0] for r in result)),
        flush=True,
    )
    if result:
        dst = Path(".data/mentorfit/wide.json")
        dst.parent.mkdir(exist_ok=True, parents=True)
        tmp = dst.with_suffix(".tmp")
        tmp.write_text(json.dumps(result, ensure_ascii=False))
        tmp.replace(dst)


if __name__ == "__main__":
    build()
