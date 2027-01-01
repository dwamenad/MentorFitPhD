"""Join fresh campus and Crossref ORCIDs to one unambiguous OpenAlex author and matching campus."""

import collections, datetime, gzip, json, re, runpy, sqlite3
from pathlib import Path

ids = runpy.run_path("tools/resolve-researchers.py")
norm = ids["norm"]
root = Path("server/faculty")


def compatible(name, label):
    x, y = norm(name).split(), norm(label).split()
    return (
        min(len(x), len(y)) >= 2
        and len(x[0]) >= 2
        and x[0] == y[0]
        and x[-1] == y[-1]
        and (len(x) == 2 or len(y) == 2 or x[1][0] == y[1][0])
    )


def build():
    db = sqlite3.connect("file:.data/mentorfit/researchers.sqlite?mode=ro", uri=True)
    owners = collections.defaultdict(set)
    aliases = collections.defaultdict(set)
    campus = collections.defaultdict(set)
    for aid, oid, u, name in db.execute(
        """select distinct author,orcid,unit,e.name from evidence e join institutions i on i.id=e.institution
      where datetime(e.expires)>datetime('now') and datetime(e.observed)<=datetime('now')"""
    ):
        if oid:
            owners[oid].add(aid)
            aliases[aid].add(oid)
        if u:
            campus[aid, u].add(name)
    queue = json.load(open(".cache/verified-orcids.json"))
    wanted = {x["orcid"] for x in queue}
    papers = collections.defaultdict(dict)
    now = datetime.datetime.now(datetime.timezone.utc)
    for path in sorted(Path(".cache/bulk-openalex").glob("*.json.gz")):
        page = json.load(gzip.open(path))
        ts = datetime.datetime.fromisoformat(page["observed"])
        if not ts <= now < ts + datetime.timedelta(days=30):
            continue
        for w in page["results"]:
            if not w.get("authorships"):
                continue
            for by in w["authorships"]:
                a = by.get("author") or {}
                oid, aid = a.get("orcid"), a.get("id")
                if not aid or not oid:
                    continue
                owners[oid].add(aid)
                aliases[aid].add(oid)
                if oid not in wanted:
                    continue
                title = w.get("display_name") or ""
                year = w.get("publication_year") or 0
                if not (
                    1900 <= year <= now.year
                    and 15 <= len(title) <= 450
                    and re.fullmatch(r"https://openalex.org/W\d+", w["id"])
                ):
                    continue
                if re.search(
                    r"^(withdrawn|correction|retracted|erratum|supplementary)|[<>]",
                    title,
                    re.I,
                ):
                    continue
                doi = (w.get("doi") or "").lower()
                link = (
                    doi
                    if re.fullmatch(r"https://doi.org/10\.\d{4,9}/[^\s]+", doi)
                    else w["id"]
                )
                papers[aid][link] = (title, year, a.get("display_name") or "", ts)
    records = []
    stats = collections.Counter()
    profiles = {
        (u, n): (url, date)
        for u, n, _, url, _, date, _ in map(json.loads, open(".cache/profilepaths"))
    }
    for r in queue:
        oid, u, n = r["orcid"], r["unit"], r["name"]
        if (u, n) not in profiles:
            stats["no profile"] += 1
            continue
        if len(owners[oid]) != 1:
            stats["missing or conflicting ID"] += 1
            continue
        aid = next(iter(owners[oid]))
        if len(aliases[aid]) != 1 or not re.fullmatch(
            r"https://openalex.org/A\d+", aid
        ):
            stats["ambiguous"] += 1
            continue
        if not any(compatible(n, s) for s in campus[aid, u]):
            stats["no matching campus byline"] += 1
            continue
        works = sorted(
            [
                (link, title, year, ts.isoformat())
                for link, (title, year, label, ts) in papers[aid].items()
                if compatible(n, label)
            ],
            key=lambda x: (-x[2], x[0]),
        )[:12]
        if not works:
            stats["no matching publications"] += 1
            continue
        url, date = profiles[u, n]
        records.append([u, n, url, date, oid, aid, r["source"], works])
    target = root / "us-linked-authors.json.gz"
    tmp = target.with_suffix(".tmp")
    tmp.write_bytes(
        gzip.compress(
            json.dumps(records, ensure_ascii=False, separators=(",", ":")).encode(),
            mtime=0,
        )
    )
    if not records:
        raise ValueError("No verified matches. Snapshot not replaced.")
    tmp.replace(target)
    print(
        "screened",
        len(queue),
        "linked",
        len(records),
        "papers",
        sum(len(x[-1]) for x in records),
        stats,
    )


if __name__ == "__main__":
    build()
