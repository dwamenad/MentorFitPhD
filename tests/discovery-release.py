import runpy
import unittest

evaluate=runpy.run_path('tools/discovery-release.py')['evaluate']


class Gate(unittest.TestCase):
    def setUp(self):
        self.rows=[dict(person=str(i),institution=str(i%20),stratum=str(i%2),evidence='fixture',reviewer='test',
                        unseen='1',identity=str(int(i<95)),exact=str(int(i<95)),expanded=str(int(i<80)),
                        current=str(int(i<90)),audited='1',incorrect='0',exact_ms='500',expanded_ms='1999')
                   for i in range(100)]

    def test_thresholds(self):
        self.assertTrue(evaluate(self.rows)[1])
        for flag in ('identity','exact','expanded','current'):
            copy=[r.copy() for r in self.rows]
            next(r for r in reversed(copy) if r[flag]=='1')[flag]='0'
            self.assertFalse(evaluate(copy)[1])
        self.rows[-1]['incorrect']='1'
        self.assertTrue(evaluate(self.rows)[1])
        self.rows[-2]['incorrect']='1'
        self.assertFalse(evaluate(self.rows)[1])

    def test_incomplete(self):
        self.rows[0]['exact_ms']='2000'
        self.assertFalse(evaluate(self.rows)[1])
        for key,value in [('exact_ms','nan'),('unseen','0'),('person','1'),('reviewer','')]:
            with self.assertRaises(ValueError):
                evaluate([dict(self.rows[0],**{key:value}),*self.rows[1:]])


if __name__=='__main__':unittest.main()
