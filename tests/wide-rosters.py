import runpy, unittest
from lxml import html

extract = runpy.run_path("tools/wide-rosters.py")["appointments"]


class WideTests(unittest.TestCase):
    def extract(self, text):
        return list(
            extract(
                html.fromstring(
                    "<html><title>University Faculty</title><body>"
                    + text
                    + "</body></html>"
                )
            )
        )

    def test_catalog_and_noncurrent(self):
        self.assertEqual(
            self.extract(
                "<p><b>Ada Green</b><br>Professor of Chemistry and Associate Dean</p>"
                "<p><strong>Ari White</strong><br>Professor of History, Emeritus</p>"
                "<p><b>Casey James</b><br>Visiting Professor of Biology</p>"
            ),
            [("Ada Green", "Professor", "Chemistry")],
        )

    def test_table_boundary(self):
        self.assertEqual(
            self.extract(
                "<h2>Physics</h2><table><tr><td>David Snow</td><td>Assistant Professor</td></tr></table>"
                "<h2>Administration</h2><table><tr><td>Sam North</td><td>Professor</td></tr></table>"
            ),
            [("David Snow", "Assistant Professor", "Physics")],
        )

    def test_distinct_people(self):
        self.assertFalse(
            self.extract("<p><b>Alex James</b></p><p>Professor of Mathematics</p>")
        )


if __name__ == "__main__":
    unittest.main()
