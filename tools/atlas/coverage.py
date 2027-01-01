import re,csv,collections
from inventory import out,schools
fields={'psychology':r'psychology|psych|psyc|psychological-sciences','neuroscience':'neuro|neurosciences?|neurosci|neurobiology|brain-sciences','economics':'economics|econ','business':'business|management|marketing|mba|finance|accounting','computer science':'computer-science|computer-sciences|cs|cse|computing|informatics','engineering':'engineering|mechanical-engineering|civil-engineering|electrical-engineering|aerospace-engineering|engr|ece|mech','biology':'biology|biosciences|biological-sciences|microbiology|cell-biology|biol|bio','chemistry':'chemistry|chem|chemical-sciences','physics':'physics|phys|physics-astronomy','public health':'public-health|publichealth|sph|epidemiology|population-health|biostatistics|community-health'}
patterns={k:re.compile(r'(?:^|[./_-])(?:'+v+r')(?=$|[./_-])',re.I) for k,v in fields.items()}
def discipline(url):
 hits=[k for k,p in patterns.items() if p.search(url)]
 return hits[0] if len(hits)==1 else ''
if __name__=='__main__':
 table=collections.defaultdict(collections.Counter)
 for n in ['pages','pending']:
  for r in csv.DictReader(open(out/(n+'.csv'))):
   k=discipline(r['url'])
   if k:table[r['unit'],k][n+'_'+r['kind']]+=1
 cols=['pages_directory','pages_profile','pages_program','pending_directory','pending_profile','pending_program']
 with (out/'departments.csv').open('w') as f:
  w=csv.writer(f);w.writerow(['unit','institution','discipline','catalog_field_hint',*cols])
  for u,s in schools.items():
   for k in fields:
    row=table[u,k]
    w.writerow([u,s['name'],k,int(any(k in t.lower() for t in s['fields'])),*[row[col] for col in cols]])
 for k in fields:print(k,*[sum(table[u,k][c] for u in schools) for c in cols])
