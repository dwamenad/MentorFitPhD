"""Resolve identifiers only from unique campus identities with independent evidence."""

import collections, csv, datetime, gzip, json, re, runpy, unicodedata
from pathlib import Path

h = runpy.run_path("tools/campus-research.py")


def valid(s):
    if not re.fullmatch(r"https://orcid.org/\d{4}-\d{4}-\d{4}-\d{3}[0-9X]", s):
        return False
    digits = s.split("/")[-1].replace("-", "")
    total = 0
    for digit in digits[:-1]:
        total = (total + int(digit)) * 2
    return "0123456789X"[(12 - total % 11) % 11] == digits[-1]


def norm(s):
    return " ".join(
        re.findall(
            "[a-z]+",
            unicodedata.normalize("NFKD", s.casefold())
            .encode("ascii", "ignore")
            .decode(),
        )
    )


def byline(name, author):
    name = norm(name).split()
    given = norm(author.get("given") or "").split()
    return (
        len(name) >= 2
        and len(name[0]) >= 2
        and bool(given)
        and given[0] == name[0]
        and norm(author.get("family") or "") == name[-1]
        and (len(name) < 3 or len(given) < 2 or given[1][0] == name[1][0])
    )


def unique(rows):
    grouped = collections.defaultdict(set)
    owners = collections.defaultdict(set)
    for u, n, oid, src in rows:
        if valid(oid):
            grouped[u, n].add(oid)
            owners[oid].add((u, n))
    return [
        dict(unit=u, name=n, orcid=o, source=s)
        for (u, n, o), s in sorted(
            {(u, n, o): s for u, n, o, s in rows if valid(o)}.items()
        )
        if len(grouped[u, n]) == len(owners[o]) == 1
    ]


def collect():
    rows = []
    for r in csv.DictReader(open("tools/campus-orcid.csv")):
        rows.append((r["unit"], r["name"], r["orcid"], r["source"]))
    works = {
        x["DOI"].lower(): x
        for p in sorted(Path(".cache/campus-dois").glob("*.json"))
        for x in json.loads(p.read_text())
    }
    for line in open(".cache/profilepaths"):
        u, n, areas, url, path, date, dois = json.loads(line)
        if (
            not 0
            <= (
                datetime.datetime.now(datetime.timezone.utc).date()
                - datetime.date.fromisoformat(date)
            ).days
            < 180
        ):
            continue
        doc = h["h"]["parse"](Path(path))
        main = (doc.xpath('//main|//*[@role="main"]') or [doc])[0]
        for el in main.xpath(".//a[@href]"):
            oid = el.get("href").rstrip("/")
            if (
                valid(oid)
                and "orcid" in el.text_content().lower()
                and len(el.getparent().text_content()) < 220
            ):
                rows.append((u, n, oid, url))
        for doi in dois:
            item = works.get(doi, {})
            if not h["article"](item, n):
                continue
            for author in item.get("author", []):
                if byline(n, author) and author.get("ORCID"):
                    rows.append((u, n, author["ORCID"], "https://doi.org/" + doi))
    result = unique(rows)
    Path(".cache/verified-orcids.json").write_text(json.dumps(result))
    print("Identity candidates", len(result))


if __name__ == "__main__":
    collect()
