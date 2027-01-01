"""Select new professor targets from independently retrieved department rosters."""
from reference import *
from lxml import html
import unicodedata
def words(n):
 return re.findall('[a-z]+',unicodedata.normalize('NFKD',n.lower()))
def key(n):
 w=words(n)
 return ' '.join([w[0],w[-1]]) if w else ''
def prior():
 seen=set()
 def walk(v):
  if isinstance(v,dict):
   for a in v.values():walk(a)
  elif isinstance(v,list):
   for a in v:walk(a)
  elif isinstance(v,str) and 2<=len(v.split())<=5:seen.add(key(v))
 for p in [*Path('tools/evaluation').glob('*.json'),*Path('output/p01').rglob('holdout.json')]:
  walk(json.load(open(p)))
 for p in [*Path('docs').glob('*.csv'),*Path('output/benchmark').rglob('*.csv')]:
  for r in csv.reader(open(p,errors='ignore')):
   for s in r:
    if 5<len(s)<60 and 2<=len(s.split())<=5:seen.add(key(s))
 return seen
def extract(path):
 unit,k,url,label=json.load(open(path))
 doc=html.fromstring(path.with_suffix('').read_bytes(),parser=html.HTMLParser(encoding='utf8'))
 title=' '.join(' '.join(doc.xpath('//title/text()|//h1/text()')).split())
 if re.search(r'emerit|former faculty|affiliated faculty|alumni|visiting faculty|adjunct faculty|faculty awards|residency|faculty development|faculty news|student directory|postdoc|staff only|alumni|retired',title,re.I):return
 for junk in doc.xpath('//nav|//footer|//script|//aside|//style|//form|//noscript'):junk.drop_tree()
 for e in doc.xpath('//a[@href]|//h2|//h3|//h4|//strong|//b|//td[1]'):
  raw=' '.join(e.text_content().split()).strip()
  if not 5<=len(raw)<=65:continue
  name=re.sub(r'^(Dr|Prof)\.? ','',raw)
  name=re.sub(r',? (?:Ph\.?D\.?|M\.?D\.?|ScD|DPhil|EdD|MPH|MBA|MS|MFA|DSc|PharmD|PE)(?:,.*)?$','',name).strip(' ,')
  if name.count(', ')==1:name=' '.join(name.split(', ')[::-1])
  if not re.fullmatch(r"[A-ZÀ-Ž][a-zà-žA-Z’'-]{1,24}(?: [A-ZÀ-Ž][a-zA-Zà-ž.’-]{0,22}){0,2} [A-ZÀ-Ž][a-zA-Zà-ž’'-]{1,28}",name):continue
  if re.search(r"\b(University|Professor|Prof|Dr|PhD|MD|Faculty|Chair|Lab|Laboratory|Site|Phone|Email|Office|Room|Campus|School|Research|Staff|Director|Group|Profile|Department|More|View|Center|Assistant|Associate|Studies|Contact|Web|Information|People|Program|Clinical|College|Division|Engineering|Chemistry|Physics|Biology|Mathematics|Health|Science|Psychology|Teaching|Lecturer|Emeritus|Students?|Services|Education|Business|Management|Department|Staff|Website|Home|Publications|Visiting|Adjunct|Named|Main|Building|Coordinator|Human|HALL|About|Skip|Hall|Sciences|Award|Building|Student|Read|Directory|Dean|Administration|Public|Institute|Academic|Affairs|Admissions|News|Search|Instructor|Interests|Advising|Bachelor|Analytics|Resources|Graduate|Bio|Fellow|Video|Mail|Curriculum|Vitae)\b",name,re.I):continue
  for parent in list(e.iterancestors())[:6]:
   text=' '.join(parent.text_content().split())
   if len(text)>650:break
   if raw not in text or 'Professor' not in text:continue
   # One title within the same bounded card after the candidate name.
   if text.count('Professor')!=1 or re.search(r'emerit|visiting|adjunct|retired|affiliate|former|deceased|in memoriam|postdoctoral|professor of practice|courtesy|honorary|in memory|assistant to|clinical instructor',text,re.I):break
   left,right=text.split(raw,1)
   if len(left)>160 or not re.search(r'^[^@]{0,100}\bProfessor\b',right):break
   role=re.search(r'(?:(?:Assistant|Associate|Clinical|Research|Teaching|Distinguished|Full|University) )*Professor\b',right)
   if role:yield [name,unit,k,url,role[0],title[:140],label]
   break
def pool():
 taken=prior()
 rows={}
 for p in sorted(root.glob('*.json')):
  for r in extract(p):
   if key(r[0]) not in taken:rows.setdefault((key(r[0]),r[1],r[2]),r)
 return list(rows.values())
if __name__=='__main__':
 rows=pool()
 for k in fields:
  c=collections.Counter(r[1] for r in rows if r[2]==k)
  print(k,sum(c.values()),len(c),sum(n>=10 for n in c.values()))
 json.dump(rows,open(root.parent/'pool.json','w'))
