"""Read one person per page. Keep appointment evidence distinct from interests."""
import collections, csv, json, re, runpy, multiprocessing
from pathlib import Path
from inventory import schools,out
from coverage import discipline
from lxml import html, etree
h=runpy.run_path('tools/enrich-us.py')
norm=h['norm'];clean=h['clean']
hosts=collections.Counter(s['host'] for s in schools.values())
blocked=set(json.load(open('.cache/profile-refresh/ambiguous-hosts.json')))
def parse(r):
 u,url=r['unit'],r['url']
 if hosts[schools[u]['host']]!=1 or url in blocked or not h['allowed'](u,url) or r['kind']=='excluded':return
 p=Path(r['path'])
 if not 1000<p.stat().st_size<2400000:return
 b=p.read_bytes()
 if b'rofessor' not in b:return
 try:d=html.fromstring(b,parser=html.HTMLParser(encoding='utf8'))
 except (ValueError,etree.ParserError):return
 title=clean(' '.join(d.xpath('//title/text()')))
 for e in d.xpath('//nav|//header|//aside|//footer|//script|//style|//svg|//form|//noscript'):e.drop_tree()
 m=(d.xpath('//main|//*[@role="main"]') or [d])[0]
 if len(m.xpath('.//h1'))>3:return
 for el in m.xpath('.//h1|.//h2')[:4]:
  name=re.split(r',|\s+(?:Ph\.?D|MD|EdD|MBA|MFA|JD)\b|\s+[|–—-]\s+',clean(el.text_content()))[0]
  name=re.sub(r'^Dr\.? ','',name)
  if not re.fullmatch(r"[A-ZÀ-Ž][\w’'-]+ (?:[A-ZÀ-Ž][\w.’-]* ){0,2}[A-ZÀ-Ž][\w’'-]{2,}",name):continue
  w=norm(name)
  if len(w)<2 or len(w[0])<2 or len(w[-1])<3 or not {w[0],w[-1]}<=set(norm(title)) or w[-1] not in h['url_words'](url):continue
  lines=[clean(t) for t in m.itertext() if t.strip()]
  pos=next((i for i,t in enumerate(lines[:80]) if t.startswith(name)),None)
  if pos is None:continue
  near=lines[pos:pos+9]
  if h['invalid'].search(' '.join(near)+' '+title) or re.search('affiliate|courtesy|postdoc|instructor|student profile',title+' '+' '.join(near),re.I):return
  role=next((v for v in near if len(v)<130 and re.match(r'^(?:(?:Assistant|Associate|Full|Research|Clinical|Distinguished|Teaching|University) )*Professor\b',v)),None)
  if not role or sum('Professor' in t and len(t)<80 for t in lines[:45])>3:return
  field=re.search(r'Professor (?:of|in) ([A-Za-z &-]{3,65})',role)
  field=field[1].strip() if field else discipline(url) or 'University faculty'
  interests=[]
  for j,t in enumerate(lines[pos:pos+110],pos):
   k,_,v=t.partition(':')
   if h['head'].fullmatch(clean(k)) and j+1<len(lines):v=v or lines[j+1]
   elif (a:=h['statement'].search(t)):v=t[a.end():]
   else:continue
   v=h['safe_text'](re.split(r'\.\s+',v)[0])
   if v and len(v)<220 and not re.search(r'background|about me|several important questions|under construction|^interests|^selected|publications|^(are |is |has |various |several )',v,re.I):interests.append(v)
  ids=sorted(set(re.findall(r'doi.org/(10\.\d{4,9}/[\w.()/-]+)',' '.join(m.xpath('.//a/@href')),re.I)))
  return [u,name,url,r['date'],role.split(',')[0],field,list(dict.fromkeys(interests))[:4],ids[:30]]
if __name__=='__main__':
 with multiprocessing.Pool(4) as pool:
  rows=[r for r in pool.imap(parse,csv.DictReader(open(out/'pages.csv')),chunksize=75) if r]
 print(len(rows),sum(bool(r[6]) for r in rows),sum(bool(r[7]) for r in rows))
 Path('.cache/w10/profiles.json').write_text(json.dumps(rows))
