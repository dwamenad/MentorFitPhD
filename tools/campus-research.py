"""Build profile evidence independently from appointment and recruiting decisions.
Run with --scan after export-research-roster.ts and enrich-us.py compile.
Then resolve-campus-dois.py and rerun without --scan to publish the local snapshot.
"""

import collections, datetime, gzip, hashlib, html, json, re, runpy, sys
from pathlib import Path

h = runpy.run_path("tools/enrich-us.py")
links = runpy.run_path("tools/resolve-campus-dois.py")["links"]
root = h["root"]


def read(name):
    return json.load(gzip.open(root / ("us-" + name + ".json.gz")))


def key(name):
    return " ".join(h["norm"](name))


def article(item, name):
    words = key(name).split()
    if len(words) < 2 or len(words[0]) < 2:
        return
    authors = [
        a
        for a in item.get("author", [])
        if key(a.get("family", "")) == words[-1]
        and key(a.get("given", "")).split()[:1] == words[:1]
    ]
    if len(authors) != 1:
        return
    given = key(authors[0]["given"]).split()
    if len(words) > 2 and len(given) > 1 and words[1][0] != given[1][0]:
        return
    title = html.unescape(
        re.sub("<[^>]+>", "", next(iter(item.get("title", [])), ""))
    ).strip()
    year = item.get("published", {}).get("date-parts", [[0]])[0][0]
    if (
        year
        and 1900 <= year <= datetime.date.today().year
        and 15 <= len(title) <= 450
        and not re.search(
            r"^(erratum|correction|retracted|withdrawn|supplementary)", title, re.I
        )
    ):
        return ["https://doi.org/" + item["DOI"].lower(), title, year]


def scan():
    rows = json.load(open(".cache/facultyrows.json"))
    schools = {v["name"]: u for u, v in h["schools"].items()}
    people = collections.defaultdict(list)
    for p in rows:
        u = p.get("unit") or schools.get(p["institution"])
        if u and p["country"] == "US":
            people[u, key(p["name"])].append(p)
    sources = {}
    for u, n, t, url, date, method, *rest in read("profiles") + json.load(
        open(h["work"] / "proposed.json")
    ):
        if (
            method != "appointment"
            and h["safe_text"](t)
            and not re.fullmatch(r"[A-Za-z]+ [A-Z]", t)
        ):
            sources[u, key(n)] = [n, t, url, date]
    for u, n, role, field, src, url, date in read("departments"):
        sources.setdefault((u, key(n)), [n, "", url, date])
    # Individual profiles can add independent evidence to a generic roster.
    sections = collections.defaultdict(list)
    pages = Path(".cache/sections.ndjson")
    if pages.exists():
        for line in pages.read_text().splitlines():
            u, n, role, url, date, lines = json.loads(line)
            sections[u, key(n)].append([n, url, date, lines])
        for identity, candidates in sections.items():
            if len(candidates) != 1:
                continue
            n, url, date, lines = candidates[0]
            sources.setdefault(identity, [n, "", url, date])
    ambiguous = set(json.load(open(h["work"] / "ambiguous-hosts.json")))
    counts = collections.Counter(v[2] for v in sources.values())
    out = []
    for (u, k), (n, t, url, date) in sorted(sources.items()):
        matches = people[u, k]
        if len(matches) != 1:
            continue
        if matches[0]["name"] != n or matches[0].get("profileUrl", url) != url:
            continue
        if url in ambiguous or counts[url] != 1 or not h["allowed"](u, url):
            continue
        path = next(
            (
                p
                for folder in [h["work"], h["cache"]]
                if (p := folder / u / hashlib.sha256(url.encode()).hexdigest()).exists()
            ),
            None,
        )
        if not path:
            continue
        raw = path.read_text(errors="ignore")
        doc = h["parse"](path)
        title = key(" ".join(doc.xpath("//title/text()|//h1//text()")))
        if not all(w in title.split() for w in [k.split()[0], k.split()[-1]]):
            continue
        areas = [t] if t else []
        for el in doc.xpath("//h2|//h3|//h4|//strong"):
            if not re.fullmatch(
                r"(?:research (?:areas|interests|topics|specialties)|areas of (?:research|expertise))",
                h["clean"](el.text_content()),
                re.I,
            ):
                continue
            nxt = el.getnext()
            if nxt is None or nxt.tag not in ("ul", "ol", "p"):
                continue
            for line in nxt.xpath("./li") or [nxt]:
                s = h["safe_text"](line.text_content())
                if (
                    s
                    and len(s) < 140
                    and not re.search(
                        r"\b(?:students?|news|links?|read more|learn more|homepage|lab website|login|profile|CV|download|seminars?|grants?|education and training)\b",
                        s,
                        re.I,
                    )
                    and s.lower() not in [a.lower() for a in areas]
                ):
                    areas.append(s)
        candidates = sections.get((u, k), [])
        if len(candidates) == 1 and candidates[0][1] == url:
            lines = candidates[0][-1]
            for i, heading in enumerate(lines[:-1]):
                if not re.fullmatch(
                    r"research (?:areas?|topics?|interests?|expertise|focus)",
                    heading,
                    re.I,
                ):
                    continue
                value = h["safe_text"](lines[i + 1])
                if (
                    value
                    and len(value) < 160
                    and len(value.split()) >= 3
                    and not re.search(
                        r"\b(?:read more|learn more|biography|education|link|information|download|studies at|staff|see also|view all|publications|website|contact|news|profile|selected|awards|student|students)\b",
                        value,
                        re.I,
                    )
                    and value.casefold() not in {a.casefold() for a in areas}
                ):
                    areas.append(value)
        if (
            not areas
            and "doi.org/" not in raw.lower()
            and "orcid.org/" not in raw.lower()
        ):
            continue
        checked = (
            datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.timezone.utc)
            .date()
            .isoformat()
        )
        out.append([u, n, areas[:6], url, str(path), checked, links(raw)[:8]])
    Path(".cache/profilepaths").write_text(
        "".join(json.dumps(row) + "\n" for row in out)
    )
    print("screened", len(rows), "pages", len(out))


def build():
    items = {
        x["DOI"].lower(): x
        for p in sorted(Path(".cache/campus-dois").glob("*.json"))
        for x in json.loads(p.read_text())
    }
    result = []
    for line in Path(".cache/profilepaths").read_text().splitlines():
        u, n, areas, url, path, checked, dois = json.loads(line)
        papers = [a for d in dois if d in items and (a := article(items[d], n))]
        if areas or papers:
            result.append(
                [u, n, areas, url, checked, sorted(papers, key=lambda p: -p[2])]
            )
    if not result:
        raise ValueError("Empty snapshot")
    dest = root / "us-research-evidence.json.gz"
    tmp = dest.with_suffix(".tmp")
    tmp.write_bytes(
        gzip.compress(
            json.dumps(result, separators=(",", ":"), ensure_ascii=False).encode(),
            mtime=0,
        )
    )
    tmp.replace(dest)
    print(
        "profiles, interests, multiple interests, with papers, papers",
        len(result),
        sum(bool(r[2]) for r in result),
        sum(len(r[2]) > 1 for r in result),
        sum(bool(r[5]) for r in result),
        sum(len(r[5]) for r in result),
    )


if __name__ == "__main__":
    if "--scan" in sys.argv:
        scan()
    else:
        build()
