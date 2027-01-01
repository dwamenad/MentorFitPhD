"""Offline checks for batching, ORCID collisions and replay safety."""

import runpy, unittest, sqlite3, datetime
from unittest.mock import patch

identities = runpy.run_path("tools/resolve-researchers.py")
bulk = runpy.run_path("tools/bulk-openalex.py")
link = runpy.run_path("tools/link-openalex.py")


class ResearchTests(unittest.TestCase):
    def test_orcid_conflicts(self):
        oid = "https://orcid.org/0000-0001-9744-7324"
        self.assertTrue(identities["valid"](oid))
        self.assertFalse(identities["valid"](oid[:-1] + "5"))
        row = ("123", "Pat Doe", oid, "https://example.edu/pat")
        self.assertEqual(len(identities["unique"]([row, row])), 1)
        self.assertFalse(
            identities["unique"]([row, ("223", "Other Person", oid, "other")])
        )
        self.assertFalse(
            identities["unique"](
                [
                    row,
                    (
                        "123",
                        "Pat Doe",
                        "https://orcid.org/0000-0001-8120-028X",
                        "other",
                    ),
                ]
            )
        )
        self.assertFalse(link["compatible"]("Pat A Doe", "Pat B Doe"))
        self.assertFalse(link["compatible"]("Pat Doe", "P Doe"))
        self.assertTrue(link["compatible"]("Pat A. Doe", "Pat Ann Doe"))

    def test_replay(self):
        self.assertEqual(list(bulk["batches"](["b", "a", "b", "c"], 2)), ["a|b", "c"])
        db = sqlite3.connect(":memory:")
        db.executescript(
            """create table institutions(id text primary key,name,ror,unit);
        create table evidence(author,institution,name,orcid,work,title,year,observed,expires,primary key(author,institution,work));"""
        )
        by = {
            "author": {"id": "https://openalex.org/A123", "display_name": "Pat Doe"},
            "institutions": [
                {
                    "id": "https://openalex.org/I9",
                    "display_name": "Example",
                    "type": "education",
                    "country_code": "US",
                }
            ],
        }
        page = {
            "observed": "2026-12-28T00:00:00+00:00",
            "results": [
                {
                    "id": "https://openalex.org/W123",
                    "display_name": "An example paper",
                    "publication_year": 2026,
                    "authorships": [by],
                }
            ],
        }
        with patch.dict(bulk["ingest"].__globals__, page=lambda *args: page):
            for i in range(2):
                bulk["ingest"](db, "works", "institutions.id:I9")
        self.assertEqual(db.execute("select count(*) from evidence").fetchone()[0], 1)
        self.assertIsNone(db.execute("select unit from institutions").fetchone()[0])
        db.close()


if __name__ == "__main__":
    unittest.main()
