"""Offline fixtures. Run with the Python environment used by tools/enrich-us.py."""
import runpy
import unittest
from lxml import html

extract=runpy.run_path('tools/enrich-us.py')
url='https://www.princeton.edu/people/ada-lovelace'

def page(subject, role='Associate Professor', name='Ada Lovelace', expected='Ada Lovelace'):
    doc=html.fromstring(f'<html><title>{name} | Department</title><main><h1>{name}</h1><p>{role}</p>{subject}</main></html>')
    return extract['candidate'](doc,url,expected)

class Extraction(unittest.TestCase):
    def test_rate_limit_records_unattempted_urls(self):
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        fetch = extract['fetch']
        with TemporaryDirectory() as tmp, patch.dict(fetch.__globals__, work=Path(tmp)), patch('requests.Session.get') as get:
            get.return_value.__enter__.return_value.status_code = 429
            fetch(5, {'186131': [(url, 'Ada'), (url + '-2', 'Ada')]}, work=Path(tmp))
            rows = (Path(tmp) / 'fetch-outcomes.jsonl').read_text().splitlines()
            self.assertEqual([json.loads(row)[3] for row in rows], ['HTTP 429', 'paused after 429'])
            self.assertEqual(get.call_count, 1)

    def test_url_segments(self):
        for path in ['/people/ada-lovelace', '/profiles/ada_lovelace.html', '/faculty/lovelace/ada', '/directory/ada%20lovelace']:
            words = extract['url_words'](path)
            self.assertIn('ada', words)
            self.assertIn('lovelace', words)
        self.assertNotIn('ada', extract['url_words']('/people/canada-lovelace'))

    def test_scope(self):
        for wrong in ['http://princeton.edu/people/a','https://princeton.edu.example.com/','https://other.edu/','https://princeton.edu/news/people','https://a@princeton.edu/']:
            self.assertFalse(extract['allowed']('186131',wrong))
        self.assertTrue(extract['allowed']('186131',url))

    def test_structured_and_bio(self):
        self.assertEqual(page('<h3>Research interests</h3><p>Ancient history</p>')[1],'Ancient history')
        self.assertEqual(page('<p>My research focuses on machine learning for climate forecasting.</p>')[1],'machine learning for climate forecasting')
        self.assertIsNone(page('<h2>Research</h2><p>Contact the office</p>'))
        self.assertIsNone(page('<h2>Research interests</h2><p>My email is person@example.edu</p>'))

    def test_appointment_fallback(self):
        self.assertEqual(page('', 'Associate Professor of Political Science')[1:], ('Political Science','appointment'))
        self.assertIsNone(page('', 'Professor of Practice'))
        self.assertEqual(page('<h3>Research interests</h3><p>Voting behavior</p>', 'Professor of Political Science')[1], 'Voting behavior')

    def test_empty_subjects(self):
        for value in ['Ada Lovelace', 'Coming soon', 'Lab Members', 'two-fold', 'Mr. Darling']:
            self.assertIsNone(page(f'<h3>Research interests</h3><p>{value}</p>'))

    def test_role_name_and_noise(self):
        text='<h2>Research areas</h2><p>Urban geography</p>'
        for role in ['Student','Professor Emerita','Former Professor','Visiting Professor','Assistant to the Dean']:
            self.assertIsNone(page(text,role))
        self.assertIsNone(page(text,expected='Alice Lovelace'))
        self.assertIsNone(page(text,name='For the Glory',expected=''))
        self.assertIsNone(page(text,name='Member Profiles',expected=''))
        self.assertIsNone(page(text,name='Healthcare Administration',expected=''))
        self.assertIsNone(page('<nav>'+text+'</nav>'))
        self.assertIsNone(page(text,name='Ada Lawrence',expected='Ada Lawrence'))


class ResumeTests(unittest.TestCase):
    def test_cached_pair_required_and_attempts_rotate(self):
        import tempfile,hashlib,json
        from pathlib import Path
        from unittest.mock import patch
        remaining=extract['remaining']
        with tempfile.TemporaryDirectory() as directory, patch.dict(remaining.__globals__,work=Path(directory)):
            root=Path(directory)
            unit=root/'123'
            unit.mkdir()
            urls=[url+str(i) for i in range(3)]
            (root/'queue.json').write_text(json.dumps({'123':[[u,''] for u in urls]}))
            a,b,c=[unit/hashlib.sha256(u.encode()).hexdigest() for u in urls]
            a.with_suffix('.attempt').touch()
            b.touch()
            c.touch()
            c.with_suffix('.json').touch()
            self.assertEqual(remaining(['queue','queue']),{'123':[(urls[1],''),(urls[0],'')]})

if __name__=='__main__':
    unittest.main()
