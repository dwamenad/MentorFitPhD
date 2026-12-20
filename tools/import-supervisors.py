"""Rebuild a reviewed directory snapshot from pinned public HTML, offline only."""
import hashlib
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

cache = Path(sys.argv[1])
manifest = json.loads(Path(sys.argv[2]).read_text())
review = date.fromisoformat(manifest["checked"])
rows = defaultdict(lambda: defaultdict(set))


def text(tag):
    return " ".join(tag.get_text(" ", strip=True).split())


def add(school, name, field, source, identity=None):
    name = " ".join(name.split())
    if not name or not field or "@" in name or len(name) > 95 or len(name.split()) < 2:
        return
    if urlparse(source).scheme != "https":
        raise ValueError(source)
    rows[school][identity or name.casefold()].add((name, field, source))


def extract(key, url, p):
    if key == "dl":
        if "Duke Graduate Faculty" not in text(p):
            raise ValueError(key)
        for tr in p.select("tr"):
            cells = [text(td) for td in tr.select("td")]
            if not cells or cells[0] != "Full":
                continue
            _, first, last, subject, _, start, end = cells
            if start or end or not first or not last:
                continue
            add("Duke", first+" "+last, subject, url)
    elif key == "umd":
        if "Graduate Faculty Status" not in text(p):
            raise ValueError(key)
        for tr in p.select("tr"):
            cells = tr.select("td")
            if len(cells) != 5 or text(cells[2]) != "Full Member":
                continue
            first, last = text(cells[1]), text(cells[0])
            if not first or not last or "emerit" in text(cells[4]).lower():
                continue
            position = next(cells[4].stripped_strings, "")
            add("UMD", first+" "+last, position.partition(", ")[2], url)
    elif key == "anu":
        section = p.find(id="currently-accepting-hdr-students")
        for a in section.find_next("ul").select('a[href^="/people/"]'):
            add("ANU", text(a), "Computing", url, a["href"])
    elif key == "exe":
        for tr in p.select("tr.vevent"):
            cells = tr.select("td")
            add("Exeter", text(cells[0]), text(cells[1]), url)
    elif key.startswith("bo"):
        if not any(text(h) == "PhD Supervisors" for h in p.select("h1")):
            raise ValueError(key)
        for a in p.select('a[href^="/display/"]'):
            add("BU", text(a), "PhD supervisor directory", url, a["href"])
    elif key.startswith("uk"):
        subject = text(p.select_one("option[selected]"))
        for h in p.select("h3.supervisorName"):
            name = re.sub(r"^(?:Dr|Professor|Prof|Mr|Ms|Miss|Mrs|Mx)\.? ", "", text(h))
            add("Sheffield", name, subject, url)
    elif key.startswith("ca"):
        section = p.select_one("#ga-Supervisors")
        title = text(p.find("h1"))
        if not section or "full supervisory privileges" not in text(section) or not title.startswith("Doctor of Philosophy"):
            return
        subject = title.removeprefix("Doctor of Philosophy in ").split(" (PhD)")[0]
        for a in section.select('a[href^="/researcher/"]'):
            last, sep, first = text(a).partition(", ")
            if sep and re.match(r"^/researcher/[0-9]+-", a["href"]):
                add("UBC", first+" "+last, subject, url.split("?")[0], a["href"].split("-")[0])
    elif key.startswith("uq"):
        for card in p.select(".listing"):
            a = card.select_one('a[href^="/experts/"]')
            field = card.select_one(".expert-teaser__positions dd")
            if a and field and any(text(t) == "Available for supervision"
                                   for t in card.select(".expert-teaser__availability dd")):
                add("UQ", text(a), text(field), urljoin(url, a["href"]), a["href"])
    else:
        raise ValueError(key)


for key, (url, digest) in manifest["pages"].items():
    raw = (cache / key).read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Source changed: "+key)
    extract(key, url, BeautifulSoup(raw.decode("utf8"), "html.parser"))

result = {}
for school, people in sorted(rows.items()):
    # Quarantine conflicting names, same-name identities and ambiguous appointments.
    by_name = defaultdict(list)
    for entries in people.values():
        names = {entry[0] for entry in entries}
        if len(names) != 1 or (len(entries) > 1 and school != "UBC"):
            continue
        name = names.pop()
        by_name[name.casefold()].append([name, sorted([[field, url] for _, field, url in entries])])
    result[school] = [group[0] for _, group in sorted(by_name.items()) if len(group) == 1]
    print(school, len(result[school]), file=sys.stderr)
if set(result) != {"Duke", "UMD", "ANU", "Exeter", "BU", "Sheffield", "UBC", "UQ"}:
    raise ValueError("Missing institution")
print(json.dumps(dict(checked=review.isoformat(), schools=result), ensure_ascii=False).replace(']], ["', ']],\n["'))
