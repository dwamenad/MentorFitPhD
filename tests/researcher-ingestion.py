"""Offline fixtures for the local institution pipeline."""
import runpy,tempfile,unittest
from pathlib import Path
from unittest.mock import patch,Mock

registry=runpy.run_path('tools/researcher-registry.py')
authors=registry['a']
campus=runpy.run_path('tools/campus-map.py')
class Evidence(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        with patch.dict(authors['connect'].__globals__,root=Path(tmp.name)):
            self.db=authors['connect']()
        self.addCleanup(self.db.close)
        self.inst=dict(id='https://openalex.org/I100',country_code='US',type='education',display_name='Example University')
        self.person=dict(id='https://openalex.org/A900',display_name='Ada Lovelace',last_known_institutions=[self.inst])
        self.db.execute('INSERT INTO institutions VALUES(?,?,?,?)',(self.inst['id'],'Example University',None,'100'))
    def test_article_sample_keeps_cursors_and_checks_byline(self):
        expand=runpy.run_path('tools/ingest-research-articles.py')['expand']
        work=dict(id='https://openalex.org/W456',display_name='Article',publication_year=2025,
          abstract_inverted_index={'learning':[1],'machine':[0]},authorships=[dict(author=self.person,institutions=[self.inst])])
        page=Mock(status_code=200)
        page.json.return_value={'results':[work,dict(work,id='https://openalex.org/W789',authorships=[])]}
        request=Mock(return_value=page)
        self.db.execute('INSERT INTO work_progress VALUES(?,?,?)',(self.inst['id'],'saved','2026-01-01'))
        with patch('time.sleep'):
            self.assertTrue(expand(self.db,1,request))
            self.assertTrue(expand(self.db,1,request))
        self.assertEqual(request.call_count,1)
        self.assertEqual(self.db.execute('SELECT work,abstract FROM article_text').fetchall(),[(work['id'],'machine learning')])
        self.assertEqual(self.db.execute('SELECT cursor FROM work_progress').fetchone(),('saved',))
        self.assertEqual(self.db.execute('SELECT count(*) FROM evidence').fetchone(),(1,))

    def test_cursor_and_rate_limit(self):
        page=Mock(status_code=200)
        page.json.return_value={'meta':{'next_cursor':'second'},'results':[self.person]}
        request=Mock(side_effect=[page,Mock(status_code=429)])
        for _ in range(2):authors['sync'](self.db,1,request)
        self.assertEqual(request.call_args.kwargs['params']['cursor'],'second')
        self.assertEqual(self.db.execute('SELECT cursor FROM progress').fetchone(),('second',))
        self.assertEqual(self.db.execute('SELECT count(*) FROM evidence').fetchone(),(1,))
    def test_shared_cooldown(self):
        request=Mock(return_value=Mock(status_code=429,headers={'Retry-After':'300'}))
        authors['sync'](self.db,1,request,works=True)
        authors['sync'](self.db,1,request)
        self.assertEqual(request.call_count,1)
        self.assertGreater(authors['remaining'](self.db),300)
        self.db.execute('UPDATE cooldown SET until_epoch=0')
        self.assertTrue(authors['ready'](self.db))

    def test_independent_titles(self):
        overlap=registry['ledger']['overlap']
        a='An exact publication title long enough to identify'
        b='Another independent peer-reviewed paper title'
        self.assertFalse(overlap({a,b},[(a,'later'),(a,'later')]))
        self.assertFalse(overlap({a,b},[(a,'later'),(b+' amended','later')]))
        self.assertEqual(len(overlap({a,b},[(a,'later'),(b,'later')])),2)

    def test_unrelated_affiliation(self):
        page=Mock(status_code=200)
        page.json.return_value={'meta':{'next_cursor':None},'results':[dict(self.person,last_known_institutions=[])]}
        authors['sync'](self.db,1,Mock(return_value=page))
        self.assertFalse(self.db.execute('SELECT author FROM evidence').fetchall())
    def test_conflicts(self):
        decide=registry['decide']
        self.assertEqual(decide({1},{2},{3},set(),False),'review')
        self.assertEqual(decide({1},{2},{3},{4},False),'conflict')
        self.assertEqual(decide({1},{2},{3},{3},True),'ambiguous')
        self.assertEqual(decide({1},{2,5},{3},{3},False),'ambiguous')
        self.assertEqual(decide({1},{2},{3},{3},False),'corroborated')
    def test_publication_only_and_resume(self):
        page=Mock(status_code=200)
        other=dict(self.inst,id='https://openalex.org/I999')
        work=dict(id='https://openalex.org/W1',display_name='Decision neuroscience',publication_year=2026,
                  authorships=[dict(author=self.person,institutions=[self.inst]),
                               dict(author=dict(self.person,id='https://openalex.org/A2'),institutions=[other])])
        page.json.return_value={'meta':{'next_cursor':'next'},'results':[work]}
        request=Mock(side_effect=[page,Mock(status_code=429)])
        for _ in range(2):authors['sync'](self.db,1,request,works=True)
        self.assertEqual(request.call_args.kwargs['params']['cursor'],'next')
        self.assertEqual(self.db.execute('SELECT author,work FROM evidence').fetchall(),[(self.person['id'],work['id'])])
        self.assertFalse(self.db.execute('SELECT * FROM progress').fetchall())
        ledger=registry['ledger']
        self.db.execute("CREATE TABLE campus(person,unit,source,profile,checked)")
        ledger['initialize'](self.db)
        today=authors['now']().date()
        ledger['refresh'](self.db,{},[],today)
        rid=self.db.execute('SELECT researcher FROM researchers').fetchone()
        self.db.execute('DELETE FROM evidence')
        ledger['refresh'](self.db,{},[],today)
        self.assertEqual(self.db.execute('SELECT researcher FROM researchers').fetchone(),rid)

    def test_review_and_expiry(self):
        db=self.db
        db.executescript("""
          CREATE TABLE campus(person,unit,source,profile,checked);
          CREATE TABLE matches(person,author,status);
          INSERT INTO campus VALUES('p','100','url',NULL,'2025-01-01');
          INSERT INTO matches VALUES('p','https://openalex.org/A900','corroborated');
        """)
        today=authors['now']().date()
        authors['record'](db,dict(self.person,orcid='oid'),self.inst,{},'2025-01-01','2099-01-01')
        ledger=registry['ledger']
        ledger['initialize'](db)
        review=dict(person='p',source='url',decision='current',reviewer='tester',lab='',checked=today.isoformat())
        page=dict(parent='url',kind='directory',label='Faculty',status='saved',fetched=123)
        ledger['refresh'](db,{'100':{'url':page}},[],today)
        def state():return db.execute('SELECT appointment FROM researcher_profiles').fetchone()[0]
        self.assertEqual(state(),'unverified')
        with self.assertRaises(ValueError):ledger['refresh'](db,{},[dict(review,source='unrelated')],today)
        ledger['refresh'](db,{},[dict(review,checked='2020-01-01')],today)
        self.assertEqual(state(),'unverified')
        ledger['refresh'](db,{'100':{'url':dict(page,status='failed',fetched=None)}},[review],today)
        self.assertEqual(state(),'current')
        self.assertEqual(db.execute('SELECT status,last_saved IS NOT NULL FROM campus_pages').fetchone(),('failed',1))
        db.execute("UPDATE evidence SET expires='2020-01-01'")
        self.assertEqual(state(),'unverified')

    def test_scoping(self):
        classify=campus['classify']
        self.assertIsNone(classify('186131','https://example.edu/faculty','Faculty'))
        self.assertEqual(classify('186131','https://www.princeton.edu/academics','Academics')[0],'catalog')
        self.assertEqual(classify('186131','https://www.princeton.edu/schools/a','School of Architecture')[0],'school')
if __name__=='__main__':unittest.main()
