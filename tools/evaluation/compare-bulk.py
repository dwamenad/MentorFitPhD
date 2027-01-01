"""Generate matched before and after rows. Do not feed these into ingestion."""

import csv, json, hashlib
from pathlib import Path

d = Path("output/benchmark/bulk")
fixture = Path("tools/evaluation/us-bulk-sources.json")
if (
    hashlib.sha256(fixture.read_bytes()).hexdigest()
    != (d / "hash").read_text().split()[0]
):
    raise ValueError("Evaluation cohort changed")
targets = json.loads(fixture.read_text())
if len(targets) != 100 or len({t["url"] for t in targets}) != 100:
    raise ValueError("Invalid sample")
stages = ("before", "after")
runs = [json.load(open(d / (stage + ".json"))) for stage in stages]
hybrid = [
    json.load(open(d / ("hybrid-" + stage + ".json")))["rows"] for stage in stages
]
with open("docs/bulk-discovery.csv", "w", newline="") as stream:
    w = csv.writer(stream)
    w.writerow(
        [
            "Professor",
            "Institution",
            "Discipline",
            "University profile",
            "Official roster",
        ]
        + [
            stage + " " + field
            for stage in stages
            for field in (
                "exact name hit",
                "scoped rank",
                "national default rank",
                "national expanded rank",
                "author lead",
                "hybrid default rank",
                "hybrid expanded rank",
            )
        ]
    )
    for t, *rows in zip(targets, *runs, *hybrid, strict=True):
        if any(any(t[k] != r[k] for k in ("name", "school", "topic")) for r in rows):
            raise ValueError("Misaligned comparison")
        out = [t[k] for k in ("name", "school", "topic", "url", "src")]
        for i in range(2):
            out.extend(rows[i][k] for k in ("exact", "scoped", "initial", "expanded"))
            out.extend(rows[i + 2][k] for k in ("author", "default", "expanded"))
        w.writerow(out)
for field in ("exact", "scoped", "initial", "expanded"):
    print(
        field,
        "gained",
        sum(not a[field] and bool(b[field]) for a, b in zip(*runs)),
        "lost",
        sum(bool(a[field]) and not b[field] for a, b in zip(*runs)),
    )
