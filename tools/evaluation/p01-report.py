"""Summarize matched targets without pooling distinct sampling designs."""
from pathlib import Path
import csv, json, statistics
root = Path("output/p01")
def data(path):
    return json.loads(path.read_text())
with (root / "retrieval.csv").open("w") as file:
    out = csv.writer(file)
    metrics = ["exact", "linked", "scoped", "national"]
    arms = ["before", "original-preview", "after"]
    out.writerow(["cohort", "name", "school", "topic", "source"] +
                 [f"{arm}_{key}" for arm in arms for key in metrics])
    for sub in ["", "siam"]:
        folder = root / sub
        targets = data(folder / "holdout.json")
        results = [data(folder / (arm + ".json"))["results"] for arm in arms]
        for target, *matches in zip(targets, *results, strict=True):
            assert all([m["name"], m["school"], m["q"]] == target[:3] for m in matches)
            out.writerow([sub or "psychology-neuroscience", *target] +
                         [m[k] for m in matches for k in metrics])
with (root / "searches.csv").open("w") as file:
    out = csv.writer(file)
    out.writerow(["topic","before_order","preview_order","after_order","before_doctoral_pool","after_doctoral_pool",
                  "before_first","after_first","after_horizontal_overflow"])
    for a,p,b in zip(*(data(root / (key+".json")) for key in ["before-ui","preview-ui","after-ui-final"]),strict=True):
        assert a["q"] == p["q"] == b["q"]
        out.writerow([a["q"],a["ordered"],p["ordered"],b["ordered"],a["doctoral"],b["doctoral"],
                      a["shown"][0],b["shown"][0],b["overflow"]])
for arm in ["before","after"]:
    speed = [json.loads(line) for line in (root / (arm+"-speed.jsonl")).read_text().splitlines()]
    print(arm, "median cold including import",statistics.median(sum(t[:2]) for t in speed),
          "median warm", statistics.median(v for t in speed for v in t[2:]))
