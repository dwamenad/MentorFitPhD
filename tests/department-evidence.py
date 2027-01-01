import runpy
from lxml.html import fromstring

extract = runpy.run_path("tools/department-evidence.py")["extract"]


def rows(
    role="Distinguished Professor", href="/people/abc1", extra="", field="Anthropology"
):
    doc = fromstring(
        f'<html><h1>Anthropology Faculty</h1><article><a href="{href}">Maria Leon</a><p>{role}</p>{extra}</article></html>'
    )
    return list(
        extract("104179", "https://anthropology.arizona.edu/people/faculty", field, doc)
    )


assert rows(extra='<a href="/topics/social">Social Theory</a>') == [
    ("Maria Leon", "https://anthropology.arizona.edu/people/abc1")
]
assert not rows(extra='<a href="/people/john">John Smith</a>')
assert not rows(href="https://example.org/people/abc1")
assert not rows(field="History")
for title in [
    "Professor Emeritus",
    "Graduate Student",
    "Visiting Professor",
    "Assistant to Professor",
]:
    assert not rows(title)
