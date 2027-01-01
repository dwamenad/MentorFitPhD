"""Require a unique official profile. Name-only publication hits stay reviewable."""
import json,collections,csv,datetime,re
from publications import key,cache
from inventory import schools,out
def family(u,name):
 parts=key(name).split()
 return (u,parts[0],parts[-1]) if len(parts)>1 else None
def resolve():
 roster=collections.defaultdict(list);profiles=collections.defaultdict(list)
 units={s['name']:u for u,s in schools.items()}
 for r in json.load(open(cache/'roster.json')):
  roster[family(r[0] or units.get(r[2]),r[1])].append(r)
 for r in json.load(open(cache/'screened.json')):
  if re.search('practice|visiting|adjunct|retired|emerit|affiliate|courtesy|former',r[4],re.I):continue
  if not 0<=(datetime.date.today()-datetime.date.fromisoformat(r[3])).days<180:continue
  profiles[family(*r[:2])].append(r)
 accepted=[];c=collections.Counter()
 for k,v in profiles.items():
  if not k or len(v)!=1 or len(roster[k])>1:c['multiple']+=1;continue
  p=v[0];old=next(iter(roster[k]),None)
  if old and (old[1]!=p[1] or any(url and url.rstrip('/')!=p[2] for url in (old[3],old[6]))):
   c['conflict']+=1;continue
  if old and not old[3] and not old[6] and old[4][1].rstrip('/')!=p[2]:
   c['uncorroborated']+=1;continue
  accepted.append([p,old is None])
  c['new' if not old else 'linked']+=1
 with open(out/'author-review.csv','w') as f:
  w=csv.writer(f);w.writerow(['unit','author','profile','status'])
  for r in csv.DictReader(open(out/'authors.csv')):
   candidates=profiles.get(family(r['unit'],r['normalized_name']),[])
   if candidates:
    w.writerow([r['unit'],r['author'],candidates[0][2] if len(candidates)==1 else '', 'ambiguous' if len(candidates)>1 else 'needs identifier'])
 print(c)
 json.dump(accepted,open(cache/'resolved.json','w'))
if __name__=='__main__':resolve()
