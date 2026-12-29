// Replay previous evaluation targets against the current US faculty index.
// This measures retrieval only. The targets must never enter the import.
import { readFileSync, writeFileSync } from 'node:fs';
import { researchListings } from '../../server/faculty/research';
import { supervisors } from '../../server/faculty/supervisors';
import { personKey } from '../../src/lib/appointments';
import type { StudentProfile } from '../../src/types';

const [, , output, ...files] = process.argv;
if (!output || !files.length) throw Error('Supply an output path and one or more diagnosis.json files');
type Target = {name:string; school:string; topic:string};
const cache = new Map<string,ReturnType<typeof researchListings>>();
const results = files.flatMap(file => {
  const targets:Target[] = JSON.parse(readFileSync(file,'utf8'));
  return targets.map(({name,school,topic}) => {
    if(!name || !school || !topic) throw Error('Missing evaluation field in '+file);
    const same = (n:string, institution:string) => institution===school && personKey(n)===personKey(name);
    const hits = supervisors({country:'US',query:name})?.records.filter(r=>
      'institution' in r && same(r.name,r.institution)) ?? [];
    function rank(scoped:boolean,expanded:boolean) {
      const key=JSON.stringify([scoped?school:'',topic,expanded]);
      if(!cache.has(key)){
        const input={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[],
          indexFilters:scoped?{institution:school,evidence:'faculty'}:undefined} as StudentProfile;
        cache.set(key,researchListings(input,expanded));
      }
      return cache.get(key)!.findIndex(p=>!p.directory?.grant && same(p.fullName,p.institution))+1;
    }
    return {file,name,school,topic,exact:hits.length===1,scoped:rank(true,true),initial:rank(false,false),expanded:rank(false,true)};
  });
});
writeFileSync(output,JSON.stringify(results,null,2));
console.log('Targets',results.length);
for(const key of ['exact','scoped','initial','expanded'] as const) console.log(key,results.filter(x=>x[key]).length);
