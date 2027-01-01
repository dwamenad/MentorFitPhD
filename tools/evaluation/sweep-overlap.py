"""Compare against archived professor samples, never against application search results."""

import glob, csv, json, re, unicodedata
from pathlib import Path


def key(s):
    words = re.sub(
        "[^a-z ]", "", unicodedata.normalize("NFD", s.lower().replace("-", " "))
    ).split()
    return words[0] + " " + words[-1] if len(words) > 1 else ""


prior = set()
for pattern in [
    "tools/evaluation/*.json",
    "output/benchmark/**/sample*.json",
    "output/benchmark/**/diagnosis.json",
    "docs/*.csv",
    "output/benchmark/**/*.csv",
]:
    for path in glob.glob(pattern, recursive=True):
        if Path(path).stem == "sweep100":
            continue
        with open(path, errors="ignore") as file:
            cells = (
                (s for row in csv.reader(file) for s in row)
                if path.endswith(".csv")
                else re.findall(r'"([^"\n]{4,70})"', file.read())
            )
            prior.update(
                key(s) for s in cells if " " in s and "http" not in s and len(s) < 70
            )
out = Path(".cache/sweep")
out.mkdir(parents=True, exist_ok=True)
(out / "prior.json").write_text(json.dumps(sorted(prior)))
sample = Path("tools/evaluation/sweep100.json")
if sample.exists():
    rows = json.loads(sample.read_text())
    names = [key(row["name"]) for row in rows]
    assert len(set(names)) == 100 and not prior.intersection(names), prior.intersection(
        names
    )
    plan = json.load(open("tools/evaluation/sweep-plan.json"))
    from urllib.parse import urlsplit

    for host, school in plan["schools"].items():
        for discipline in plan["disciplines"]:
            matches = [
                x
                for x in rows
                if x["school"] == school and x["discipline"] == discipline
            ]
            assert len(matches) == 5 and all(
                ("." + urlsplit(x["source"]).hostname).endswith("." + host)
                for x in matches
            )
    print(
        "100 distinct names, no archived overlap, 20 balanced cells, all source domains matched"
    )
