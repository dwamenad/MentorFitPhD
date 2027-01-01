"""Recover dated department evidence from public university rosters, without importing evaluation records."""

import collections, datetime, json, re, runpy, sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from lxml.etree import ParserError

d = runpy.run_path("tools/resolve-department-gaps.py")
roster = runpy.run_path("tools/roster-supplement.py")
h, w = d["h"], d["w"]
clean = h["clean"]
blocked = re.compile(
    r"\b(?:adjunct|emerit\w*|visiting|affiliate\w*|retired|deceased|in memoriam|postdoc\w*|courtesy|temporary|former|part.time|student|lecturer|memorial|honorary|acting|previously|assistant to|assistant for)\b",
    re.I,
)
rank = re.compile(r"\bProfessor\b")


def extract(u, url, field, doc):
    for node in doc.xpath(
        "//nav|//aside|//script|//style|//footer|//form|//noscript|//*[@hidden]"
    ):
        node.drop_tree()
    title = clean(" ".join(doc.xpath("//title//text()|//h1//text()")))
    if blocked.search(title) or not re.search(
        r"\b(faculty|people|professors|directory)\b", title, re.I
    ):
        return
    if (
        " " + " ".join(h["norm"](field)) + " "
        not in " " + " ".join(h["norm"](title)) + " "
    ):
        return
    for a in doc.xpath("//a[@href]"):
        raw = clean(a.text_content())
        name = roster["roster_name"](re.sub(r"^Dr\.? +", "", raw))
        if (
            not name
            and re.fullmatch(
                r"[A-ZÀ-Ž][a-zA-ZÀ-ž’'.-]+(?: (?:de|da|del|van|von|der|[A-ZÀ-Ž][A-Za-zÀ-ž.’'-]*)){1,5}",
                raw,
            )
            and not roster["labels"].search(raw)
        ):
            name = raw
        if (
            not name
            or blocked.search(name)
            or re.search(
                r"\b(?:Meet|Full|Member|Overview|Programs?|Division|Science|Apply|Information|Technology|University|Support|Giving|Work|Majors?|Admissions|Health|Emeritus|Browse|Listing|Academic|Areas|Next|Previous)\b",
                name,
                re.I,
            )
        ):
            continue
        try:
            link = urljoin(url, a.get("href"))
            parts = urlsplit(link)
        except ValueError:
            continue
        if (
            not d["safe"](u, link)
            or link.rstrip("/") == url.rstrip("/")
            or parts.fragment
            or parts.query
        ):
            continue
        if not re.search(
            r"/(?:people|person|staff|bio|directory|faculty|profiles?|members?|experts?)/",
            parts.path,
            re.I,
        ) and not roster["d"]["personal_slug"](name, parts.path):
            continue
        for card in list(a.iterancestors())[:6]:
            lines = [clean(t) for t in card.itertext() if clean(t)]
            individual = bool(
                re.search(
                    "people-content|people-item|person-card|card-body|profile-card",
                    card.get("class", ""),
                )
            )
            if len(lines) > (75 if individual else 26):
                break
            if not any(rank.search(t) for t in lines):
                continue
            if blocked.search(" ".join(lines)) or len(set(lines[:3]) & {raw}) != 1:
                break
            if sum(bool(rank.search(t)) for t in lines) > 2:
                break
            if any(
                x != a
                and clean(x.text_content()) != raw
                and not re.search(
                    r"/(?:faculty-by-field|research-areas?|topics?|fields?|taxonomy|tags?)/",
                    x.get("href"),
                    re.I,
                )
                and not re.search(r"\b(?:CV|Resume|Vitae)\b", x.text_content(), re.I)
                and roster["roster_name"](clean(x.text_content()))
                and (
                    not individual
                    or re.search("/(?:people|person|faculty|profiles?)/", x.get("href"))
                    or x.xpath("ancestor::h2|ancestor::h3|ancestor::h4")
                )
                for x in card.xpath(".//a[@href]")
            ):
                break
            i = lines.index(raw)
            positions = [t for t in lines[i + 1 : i + 5] if rank.search(t)]
            if not positions or len(positions) > 2:
                break
            role = positions[0]
            if len(role) > 150 or re.search(
                r"[@<>]|\b(?:was|became|his|her|joined|our|she|he|they|contact|served|named|works|since|as|email)\b",
                role,
                re.I,
            ):
                break
            if not re.fullmatch(r"[\w .,’'&()/:–-]{0,85}Professor(?:\b.*)?", role):
                break
            yield name, link
            break


def pages():
    seeds = json.loads(Path("tools/department-seeds.json").read_text())
    if "--fetch" in sys.argv:
        d["retrieve"]([(u, url) for u, f, url in seeds], True)
    for u, f, url in seeds:
        dest = d["resolve"](u, url)
        yield u, dest, d["key"](u, dest), f
    for u, url, path, field in json.loads((w / "roster-headings.json").read_text()):
        yield u, url, Path(path), field


def follow():
    # Follow actual faculty tabs and pagination on approved campus sites only.
    linked = collections.defaultdict(set)
    for u, url, path, field in pages():
        if not d["safe"](u, url) or not path.exists():
            continue
        try:
            doc = h["parse"](path)
        except (ValueError, ParserError):
            continue
        for a in doc.xpath("//a[@href]"):
            label = clean(a.text_content())
            try:
                dest = urljoin(url, a.get("href"))
                parts = urlsplit(dest)
            except ValueError:
                continue
            if (
                parts.hostname != urlsplit(url).hostname
                or not d["safe"](u, dest)
                or dest.rstrip("/") == url.rstrip("/")
            ):
                continue
            if not d["directory_query"](parts.query) or re.search(
                "emerit|adjunct|graduate|alumni|retired|archive|student|staff-only|affiliat|visiting|jobs|news|event",
                dest,
                re.I,
            ):
                continue
            paging = parts.path == urlsplit(url).path and re.fullmatch(
                r"page=\d{1,2}", parts.query
            )
            if not paging and not re.fullmatch(
                r"(?:(?:all|regular|core|current|tenure.track|primary|research|ladder|full.time|department|ranked|our) )?(?:faculty|professors|faculty members|faculty directory|faculty profiles)",
                label,
                re.I,
            ):
                continue
            linked[u].add((0 if paging else 1, dest, field))
    followups = [
        (u, url, f)
        for u, links in sorted(linked.items())
        for _, url, f in sorted(links)[:4]
    ]
    if "--fetch" in sys.argv:
        d["retrieve"]([(u, url) for u, url, _ in followups], True)
    for u, url, field in followups:
        dest = d["resolve"](u, url)
        yield u, dest, d["key"](u, dest), field


def main():
    rows = set()
    seen = set()
    for u, url, path, field in [*pages(), *follow()]:
        if (u, url) in seen or not d["safe"](u, url) or not path.exists():
            continue
        seen.add((u, url))
        if json.loads(path.with_suffix(".json").read_text())[0] != url:
            continue
        if re.search(
            "archive|alumni|student|emerit|memoriam|news|retired|staff-only|/events/",
            url,
            re.I,
        ):
            continue
        date = datetime.datetime.fromtimestamp(
            path.stat().st_mtime, datetime.timezone.utc
        ).date()
        if (
            not 0
            <= (datetime.datetime.now(datetime.timezone.utc).date() - date).days
            < 180
        ):
            continue
        try:
            cards = set(extract(u, url, field, h["parse"](path)))
        except (ValueError, ParserError):
            continue
        if len(cards) < 3:
            continue
        for name, link in cards:
            rows.add((u, name, field, url, link, date.isoformat()))
    print(
        len(seen),
        "directories screened",
        len(rows),
        "candidate rows",
        len(set(x[0] for x in rows)),
        "campuses",
    )
    (w / "department-evidence.json").write_text(json.dumps(sorted(rows)))


if __name__ == "__main__":
    main()
