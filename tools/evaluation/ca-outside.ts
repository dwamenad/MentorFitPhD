import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {queryFaculty} from '../../server/faculty/query';
import {directoryDiscovery} from '../../server/faculty/research';
import {faculty} from '../../server/faculty/coverage';
import {personKey} from '../../src/lib/appointments';
import type {StudentProfile} from '../../src/types';
import type {Supervisor} from '../../src/lib/faculty-index';
import cohort from './ca-outside.json' with {type:'json'};
import prior from './ca-direct.json' with {type:'json'};

const schools=new Set(cohort.map(x=>x.school));
const fields=new Set(cohort.map(x=>x.discipline));
assert.equal(cohort.length,100);
assert.equal(new Set(cohort.map(x=>personKey(x.name))).size,100);
assert.equal(schools.size,2);
assert.equal(fields.size,5);
assert(!prior.some(r=>cohort.some(x=>personKey(x.name)===personKey(r.name))));
for(const s of schools)for(const d of fields)
  assert.equal(cohort.filter(x=>x.school===s&&x.discipline===d).length,10);

const indexed=[...faculty('CA')].filter(r=>schools.has(r.institution));
if(process.env.OUTSIDE_PREVIEW==='0')assert.equal(indexed.length,0);
const searches=new Map<string,ReturnType<typeof directoryDiscovery>>();
function search(topic:string,school:string,expanded=false){
  const key=JSON.stringify([topic,school,expanded]);
  if(!searches.has(key))searches.set(key,directoryDiscovery({
    field:'Any discipline',researchInterests:topic,methods:[],preferredCountries:['CA'],
    indexFilters:{institution:school,department:'',method:'',projects:false,evidence:'faculty'}
  } as StudentProfile,expanded));
  return searches.get(key)!.leads;
}
const results=[];
for(const {school,discipline,name,topic} of cohort){
  const same=(x:Pick<Supervisor,'name'|'institution'>)=>x.institution===school&&personKey(x.name)===personKey(name);
  const row=indexed.find(x=>same(x)&&x.subjects.some(([field])=>field===discipline));
  const response=await queryFaculty({country:'CA',mode:'suggest',query:name});
  assert.equal(response.status,200);
  const records=(response.body as {records:Supervisor[]}).records;
  const rank=(institution:string,expanded=false)=>search(discipline,institution,expanded).findIndex(p=>p.directory&&same(p.directory)&&p.department===discipline)+1;
  assert(!row?.confirmed);
  const topicRank=topic?search(topic,'').findIndex(p=>p.directory?.connection==='topic'&&
    p.directory.matchedResearch&&same(p.directory)&&p.department===discipline)+1:0;
  results.push({name,school,discipline,topic,topicRank,indexed:!!row,nameRank:records.findIndex(same)+1,
    disciplineRank:rank(''),scopedRank:rank(school),expandedRank:rank(school,true),research:!!row?.research?.interests.length,
    source:row?.subjects[0][1]??'',profile:row?.profileUrl??''});
}
console.log({appointments:indexed.length,unique:new Set(indexed.map(r=>r.institution+personKey(r.name))).size});
for(const label of ['All',...schools,...fields]){
  const rows=results.filter(r=>label==='All'||label===r.school||label===r.discipline);
  console.log(label, ...(['indexed','nameRank','disciplineRank','scopedRank','expandedRank','research','topicRank'] as const).map(k=>rows.filter(r=>r[k]).length));
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(results,null,2)+'\n');
