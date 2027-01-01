import runpy, unittest
from lxml import html

s = runpy.run_path("tools/campus-sweep.py")


class Sweep(unittest.TestCase):
    def test_boundaries(self):
        def extract(text):
            return list(
                s["cards"](
                    html.fromstring(
                        "<html><title>Faculty | Physics</title><body>"
                        + text
                        + "</body></html>"
                    )
                )
            )

        self.assertEqual(
            extract(
                "<section><h3>Rose Gray</h3><span>Associate Professor</span></section>"
            ),
            [("Rose Gray", "Associate Professor", "Physics")],
        )
        for title in [
            "Professor Emeritus",
            "Visiting Professor",
            "Former Professor",
            "Adjunct Professor",
            "Professor and Associate Professor",
        ]:
            self.assertFalse(
                extract(
                    "<section><h3>Rose Gray</h3><span>" + title + "</span></section>"
                )
            )
        self.assertFalse(
            extract("<div><h3>Rose Gray</h3><h3>Casey Snow</h3>Professor</div>")
        )

    def test_origin(self):
        u, host = next(iter(s["roots"].items()))
        self.assertTrue(s["safe"](u, "https://people." + host + "/faculty?page=2"))
        for part in [host + ".example.org", host + "@example.org", "example.org"]:
            self.assertFalse(s["safe"](u, "https://" + part + "/faculty"))


if __name__ == "__main__":
    unittest.main()
