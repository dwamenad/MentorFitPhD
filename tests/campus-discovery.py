"""Offline campus discovery regression fixtures."""
import runpy, unittest
from lxml import html

priority=runpy.run_path('tools/discover-departments.py')['priority']
extract=runpy.run_path('tools/department-candidates.py')['extract']
url='https://www.princeton.edu/people/faculty'

class Departments(unittest.TestCase):
    def test_department_link_is_not_a_person(self):
        doc=html.fromstring('<html><title>Engineering Faculty</title><article><a href="/departments/chemical-engineering">Chemical Engineering</a><p>Professor</p></article></html>')
        self.assertFalse(list(extract('186131',url,doc,['Engineering'])))
        blocked=runpy.run_path('tools/department-candidates.py')['unit_landing']
        self.assertTrue(blocked('https://example.edu/colleges/engineering/'))
        self.assertFalse(blocked('https://example.edu/departments/chemistry/people/ada-lovelace/'))

    def test_compact_personal_slug(self):
        def cards(slug,role):
            doc=html.fromstring(f'<html><title>Psychology Faculty</title><article><a href="/people/{slug}">Jane Smith</a><p>{role}</p></article></html>')
            return list(extract('186131',url,doc,['Psychology']))
        self.assertEqual(cards('jsmith','Professor of Psychology')[0][:3],('Jane Smith','Professor','Psychology'))
        self.assertFalse(cards('blacksmith','Professor'))
        self.assertFalse(cards('jsmith','Professor of History'))
        self.assertFalse(cards('jsmith','Professor Emeritus'))

    def test_directory_only_evidence(self):
        mod=runpy.run_path('tools/roster-supplement.py')
        parse=mod['roster_name']
        self.assertEqual(parse('Jane Smith, Ed.D.'),'Jane Smith')
        self.assertEqual(parse('Smith, Jane'),'Jane Smith')
        self.assertFalse(parse('Department Directory'))
        def sample(title,extra=''):
            doc=html.fromstring(f'<html><title>History Faculty</title><article class="person"><h3>Jane Smith</h3><div>{title}</div>{extra}</article></html>')
            return list(mod['cards']('186131',url,doc,'History'))
        self.assertEqual(sample('Assistant Professor'),[('Jane Smith','Assistant Professor','')])
        self.assertFalse(sample('Professor Emerita'))
        self.assertFalse(sample('Professor of Chemistry'))
        self.assertFalse(sample('Professor','<h3>Alan Smith</h3><div>Professor</div>'))

    def test_discovery_cooldown(self):
        import tempfile,json
        from pathlib import Path
        deferred=runpy.run_path('tools/expand-campus-map.py')['deferred_urls']
        with tempfile.TemporaryDirectory() as folder:
            log=Path(folder)/'fetch.jsonl'
            log.write_text(json.dumps([100,'123',url,'robots unavailable'])+'\n')
            self.assertIn(('123',url),deferred(log,101))
            self.assertFalse(deferred(log,86501))

    def test_academic_headings(self):
        heading=runpy.run_path('tools/roster-headings.py')['heading']
        def fields(title):return heading(html.fromstring(f'<html><title>{title}</title></html>'))
        self.assertEqual(fields('Faculty Directory | Department of Psychological Sciences | Example University'),{'Psychological Sciences'})
        self.assertEqual(fields('Faculty | Department of Physics | College of Engineering'),{'Physics'})
        self.assertFalse(fields('Faculty and Staff'))
        self.assertEqual(len(fields('Faculty | Chemistry | Biology')),2)

    def test_labeled_role(self):
        cards=runpy.run_path('tools/department-candidates.py')['mapped_cards']
        def rows(role):
            doc=html.fromstring(f'<html><title>Psychology Faculty</title><article><a href="/ada-lovelace">Ada Lovelace</a><span>Title/Position</span><p>{role}</p></article></html>')
            return list(cards('186131',url,doc,['Psychology']))
        self.assertTrue(rows('Associate Professor'))
        self.assertFalse(rows('Emeritus Professor'))

    def test_filtered_roster_urls(self):
        query=runpy.run_path('tools/resolve-department-gaps.py')['directory_query']
        self.assertTrue(query('_sfm_affiliation=Faculty'))
        self.assertTrue(query('view=facstaffteams&id=33&listingType=default'))
        self.assertFalse(query('view=facstaffteams&id=33&listingType=default&session=x'))
        self.assertFalse(query('next=https://example.org'))

    def test_inverted_name_and_cms_alias(self):
        module=runpy.run_path('tools/department-candidates.py')
        doc=html.fromstring('<html><title>Physics Faculty</title><article><a href="/ada-lovelace">Lovelace, Ada</a><p>Associate Professor</p></article></html>')
        rows=list(extract('186131',url,doc,['Physics']))
        self.assertEqual(rows[0][:3],('Ada Lovelace','Associate Professor','Physics'))
        canonical=module['profile_key']
        self.assertEqual(canonical(url+'/index.php/ada'),canonical(url+'/ada/'))
        self.assertNotEqual(canonical(url+'/ada'),canonical(url+'/other/ada'))

    def test_pages(self):
        self.assertEqual(priority(url+'?page=3','Next'),0)
        self.assertIsNone(priority(url+'?session=abc','Faculty'))
        self.assertIsNone(priority(url+'/ada-lovelace','Ada Lovelace'))
        self.assertEqual(priority('https://www.princeton.edu/academic-departments','Academics'),2)

    def rows(self,title,role,href='/ada-lovelace'):
        doc=html.fromstring(f'<html><title>{title}</title><main><article><a href="{href}">Ada Lovelace</a><p>{role}</p></article></main></html>')
        return list(extract('186131',url,doc))

    def test_mapped_department(self):
        def mapped(title,role,source=url):
            doc=html.fromstring(f'<html><title>{title}</title><article><a href="/ada-lovelace">Ada Lovelace</a><p>{role}</p></article></html>')
            return list(extract('186131',source,doc,['Physics']))
        self.assertEqual(mapped('Physics Faculty','Professor')[0][2],'Physics')
        self.assertEqual(mapped('Physics Faculty','(Professor)')[0][1],'Professor')
        self.assertEqual(mapped('People','Associate Professor, Physics')[0][2],'Physics')
        self.assertFalse(mapped('Physics Faculty','Professor, Music'))
        self.assertFalse(mapped('People','Professor'))
        self.assertFalse(mapped('Physics Faculty','Visiting Professor'))
        self.assertFalse(mapped('Past Faculty | Physics','Professor'))
        self.assertFalse(mapped('Physics Faculty','Professor',url+'/past-faculty'))

    def test_card_label(self):
        doc=html.fromstring('<article><a href="/ada-lovelace">About Dr. Ada Lovelace</a><p>Professor of Physics</p></article>')
        self.assertEqual(list(extract('186131',url,doc))[0][0],'Ada Lovelace')

    def test_evidence(self):
        self.assertEqual(self.rows('Faculty | Department of Physics','Associate Professor')[0][2],'Physics')
        self.assertEqual(self.rows('Faculty','Professor of Physics')[0][2],'Physics')
        self.assertFalse(self.rows('Faculty','Professor'))
        self.assertFalse(self.rows('Department of Physics','Professor Emerita'))
        self.assertFalse(self.rows('Department of Physics','Professor','https://other.edu/ada-lovelace'))
        self.assertFalse(self.rows('Department of Physics','Professor','/unrelated-name'))

    def test_school_to_department(self):
        classify=runpy.run_path('tools/academic-paths.py')['classify_link']
        self.assertEqual(classify('186131','root','https://arts.princeton.edu/','Learn about the College of Arts'),('school','College of Arts'))
        self.assertEqual(classify('186131','department','https://arts.princeton.edu/alternate/faculty','Faculty')[0],'directory')
        self.assertIsNone(classify('186131','department','https://outside.edu/alternate/faculty','Faculty'))

    def test_structured_cards(self):
        def rows(role='Professor and Department Chair',link='/directory/ada-lovelace',extra=''):
            doc=html.fromstring(f"""<main><div data-entity-path="{link}"><h2>Ada Lovelace</h2>
               <section><p class="position__secondary-label">Mathematics</p>
               <p class="position__title">{role}</p>{extra}</section></div></main>""")
            return list(extract('186131',url,doc))
        self.assertEqual(rows()[0][:3],('Ada Lovelace','Professor and Department Chair','Mathematics'))
        self.assertFalse(rows('Professor Emerita'))
        self.assertFalse(rows('Affiliated Faculty'))
        self.assertFalse(rows(link='https://example.edu/ada-lovelace'))
        self.assertFalse(rows(extra='<p class="position__secondary-label">Biology</p>'))

    def test_schema_card(self):
        def rows(workplace):
            doc=html.fromstring(f"""<html><title>Computer Science Faculty</title><main>
            <article itemtype="https://schema.org/Person"><h5 itemprop="name">Ada Lovelace</h5>
            <p><span itemprop="jobTitle">Associate Professor</span>
            <span itemprop="workLocation">{workplace}</span></p>
            <a href="/ada-lovelace" itemprop="url">Biography</a></article></main></html>""")
            return list(extract('186131',url,doc))
        self.assertEqual(rows('Computer Science')[0][2],'Computer Science')
        self.assertFalse(rows('East Campus'))

    def test_profile_subject_requires_same_identity_and_role(self):
        subject=runpy.run_path('tools/department-subjects.py')['subject']
        doc=html.fromstring('<main><h1>Ada Lovelace</h1><p>Professor of Research</p><h2>Research Concentration</h2><p>Computer Science</p></main>')
        self.assertEqual(subject(doc,'Ada Lovelace','Professor of Research'),'Computer Science')
        self.assertIsNone(subject(doc,'Ada Smith','Professor of Research'))
        self.assertIsNone(subject(doc,'Ada Lovelace','Assistant Professor of Research'))

if __name__=='__main__':unittest.main()
