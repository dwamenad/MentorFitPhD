"""Resolve public DOI links from university pages in small, resumable Crossref batches."""

import json, re, time, sys, requests, html
from pathlib import Path

cache = Path(".cache/campus-dois")
cache.mkdir(exist_ok=True)


def links(raw):
    return list(
        dict.fromkeys(
            x.lower().rstrip(".,;")
            for x in re.findall(
                r"https?://(?:dx\.)?doi\.org/(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)",
                html.unescape(raw),
                re.I,
            )
        )
    )


if __name__ == "__main__":
    existing = {
        x["DOI"].lower()
        for p in cache.glob("*.json")
        for x in json.loads(p.read_text())
    }
    queue = []
    for line in Path(".cache/profilepaths").read_text().splitlines():
        queue.append(json.loads(line)[-1])
    ids = list(
        dict.fromkeys(
            row[i]
            for i in range(8)
            for row in queue
            if len(row) > i and row[i] not in existing
        )
    )
    print(len(ids), flush=True)
    errors = 0
    for i in range(0, min(len(ids), int(sys.argv[1])), 40):
        time.sleep(1.1)
        try:
            res = requests.get(
                "https://api.crossref.org/works",
                params={
                    "filter": ",".join("doi:" + d for d in ids[i : i + 40]),
                    "rows": 40,
                    "select": "DOI,title,author,published",
                },
                headers={"User-Agent": "MentorFitResearch/1.0"},
                timeout=15,
            )
            if res.status_code in (403, 429):
                print(res.status_code)
                break
            res.raise_for_status()
            items = res.json()["message"]["items"]
            errors = 0
            print(i, len(items), flush=True)
            (cache / (str(time.time_ns()) + ".json")).write_text(json.dumps(items))
        except requests.RequestException as e:
            errors += 1
            print(type(e).__name__, str(e)[:65], flush=True)
            if errors >= 3:
                break
