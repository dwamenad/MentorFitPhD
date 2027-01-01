"""Resumable first-page samples, with optional authenticated cursor paging via institution-authors.py."""

import datetime, gzip, hashlib, json, os, re, runpy, sys, time
from pathlib import Path
import requests

a = runpy.run_path("tools/institution-authors.py")
cache = Path(".cache/bulk-openalex")
cache.mkdir(exist_ok=True)


def cache_file(endpoint, params):
    return cache / (
        hashlib.sha256(
            json.dumps([endpoint, params], sort_keys=True).encode()
        ).hexdigest()
        + ".json.gz"
    )


def page(db, endpoint, params):
    path = cache_file(endpoint, params)
    if path.exists() and time.time() - path.stat().st_mtime < 25 * 86400:
        with gzip.open(path) as stream:
            return json.load(stream)
    if os.getenv("OPENALEX_API_KEY"):
        params = {**params, "api_key": os.environ["OPENALEX_API_KEY"]}
    for attempt in range(3):
        time.sleep(0.32 * 2**attempt)
        try:
            r = requests.get(
                "https://api.openalex.org/" + endpoint,
                params=params,
                timeout=25,
                allow_redirects=False,
            )
        except requests.RequestException:
            continue
        if r.status_code in (401, 403, 429):
            a["pause"](db, r)
            raise SystemExit("OpenAlex stopped at HTTP " + str(r.status_code))
        if r.status_code == 400:
            print("Invalid OpenAlex query", endpoint, flush=True)
            return None
        if r.status_code == 200:
            payload = {
                "observed": a["now"]().isoformat(),
                "results": r.json()["results"],
            }
            tmp = path.with_suffix(".part")
            tmp.write_bytes(gzip.compress(json.dumps(payload).encode()))
            tmp.replace(path)
            return payload
    print("Request deferred", flush=True)


def parameters(endpoint, query):
    works = endpoint == "works"
    fields = (
        "id,display_name,publication_year,authorships,doi"
        if works
        else "id,display_name,orcid,last_known_institutions"
    )
    params = {
        "filter": query + (",is_retracted:false" if works else ""),
        "select": fields,
        "per_page": 100,
    }
    if works:
        params["sort"] = "publication_date:desc"
    return params


def ingest(db, endpoint, query):
    works = endpoint == "works"
    data = page(db, endpoint, parameters(endpoint, query))
    if not data:
        return 0
    stamp = datetime.datetime.fromisoformat(data["observed"])
    end = (stamp + datetime.timedelta(days=30)).isoformat()
    with db:
        for item in data["results"]:
            if works:
                for by in item.get("authorships") or []:
                    for inst in by.get("institutions") or []:
                        a["record"](
                            db,
                            by.get("author") or {},
                            inst,
                            item,
                            data["observed"],
                            end,
                        )
            else:
                for inst in item.get("last_known_institutions") or []:
                    a["record"](db, item, inst, {}, data["observed"], end)
    return len(data["results"])


def batches(values, size):
    ordered = sorted(set(values))
    for i in range(0, len(ordered), size):
        yield "|".join(ordered[i : i + size])


if __name__ == "__main__":
    db = a["connect"]()
    if not a["ready"](db):
        raise SystemExit(1)
    if "campuses" in sys.argv:
        ids = [
            r[0].split("/")[-1]
            for r in db.execute(
                "select id from institutions where unit is not null order by id"
            )
        ]
        for endpoint, field in [
            ("works", "institutions.id"),
            ("authors", "last_known_institutions.id"),
        ]:
            count = 0
            for i, iid in enumerate(ids):
                count += ingest(db, endpoint, field + ":" + iid)
                if i % 10 == 0:
                    print(endpoint, i + 1, count, flush=True)
            print(endpoint, len(ids), count, flush=True)
    else:
        ids = [
            x["orcid"].split("/")[-1]
            for x in json.load(open(".cache/verified-orcids.json"))
        ]
        # Retain completed groups when campus additions change the sorted list.
        manifest = cache / "orcid-groups.txt"
        prior = manifest.read_text().splitlines() if manifest.exists() else []
        done = set()
        for group in prior:
            p = cache_file("works", parameters("works", "author.orcid:" + group))
            if p.exists() and time.time() - p.stat().st_mtime < 25 * 86400:
                done.update(group.split("|"))
        groups = list(batches(set(ids) - done, 6))
        manifest.write_text("\n".join(sorted(set(prior + groups))))
        print("Previously fetched identifiers", len(done.intersection(ids)), flush=True)
        for i, group in enumerate(groups):
            print(
                "ORCID batch",
                i,
                ingest(db, "works", "author.orcid:" + group),
                flush=True,
            )
    a["ingest"](db)
