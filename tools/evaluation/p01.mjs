import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {directoryDiscovery} from '../../server/faculty/research.ts';
import {supervisors} from '../../server/faculty/supervisors.ts';
import {personKey} from '../../src/lib/appointments.ts';
import {faculty} from '../../server/faculty/coverage.ts';
import {campusResearch} from '../../server/faculty/campus-research.ts';
const root=process.argv[2],arm=process.argv[3];
const targets=JSON.parse(fs.readFileSync(root+'/holdout.json'));
const profile=(researchInterests,institution='',doctoralOnly=false)=>({researchInterests,field:'Any discipline',preferredCountries:['US'],methods:[],doctoralOnly,indexFilters:{institution,evidence:'faculty'}});
const times=[],query=(q,i,d)=>{const start=performance.now(),r=directoryDiscovery(profile(q,i,d),true);times.push(performance.now()-start);return r.leads};
const cache=new Map(),results=[];
for(const [name,school,q] of targets){
 const same=p=>personKey(p.name)===personKey(name)&&p.institution===school&&!p.grant;
 const exact=supervisors({country:'US',query:name,institution:school,indexFilters:{evidence:'faculty'}})?.records.find(same);
 const rank=i=>{let k=q+'|'+i;if(!cache.has(k))cache.set(k,query(q,i));return cache.get(k).findIndex(p=>p.directory&&same(p.directory))+1};
 results.push({name,school,q,exact:!!exact,linked:!!exact?.research,scoped:rank(school),national:rank('')})
}
const people=new Set(),schools=new Set(),doctoral=new Set(),linked=new Set();
for(let p of faculty('US'))if(!p.grant){let k=personKey(p.name)+'|'+p.institution;people.add(k);schools.add(p.institution);if(p.confirmed)doctoral.add(k);if(p.research||campusResearch(p))linked.add(k)}
const summary={people:people.size,schools:schools.size,doctoral:doctoral.size,linked:linked.size};
for(const k of ['exact','linked','scoped','national'])summary[k+'Hits']=results.filter(r=>r[k]).length;
summary.top40=results.filter(r=>r.national&&r.national<=40).length;
fs.writeFileSync(root+'/'+arm+'.json',JSON.stringify({summary,results,times},null,2));
