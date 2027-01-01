import runpy
import unittest
from bs4 import BeautifulSoup

module=runpy.run_path('tools/outside-directories.py')
roster=module['roster']
interests=module['interests']

class DirectoryTests(unittest.TestCase):
    def test_inline_boundaries(self):
        html='<h4>Ada Green</h4><p>Professor Research Areas ecology</p><h4>Kim West</h4><p>Professor Research Areas calculus</p>'
        rows=list(roster(dict(selector='h4',container='section'),BeautifulSoup(html,'html.parser')))
        self.assertEqual([interests(r[1]) for r in rows],['ecology','calculus'])

    def test_research_sections(self):
        self.assertEqual(interests('Phone: 555-1234 Research Interests Economics of Education; Labor Teaching topics'),'Economics of Education; Labor')
        self.assertEqual(interests('Research Areas Physics Contact Information admin@example.org'),'Physics')
        self.assertFalse(interests('Research Interests admin@example.org'))
        self.assertFalse(interests('Professor in chemistry'))

    def test_directory_cards(self):
        html='<article><a href="/people/green">Green, Ada</a><div class="field--name-field-research-interest"><p>Legal history</p></div></article>'
        row,=roster(dict(selector='article a',container='article'),BeautifulSoup(html,'html.parser'))
        self.assertEqual(row,('Ada Green','Research Interests Legal history','/people/green'))

if __name__=='__main__':unittest.main()
