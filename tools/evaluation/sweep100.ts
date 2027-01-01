import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {personKey} from '../../src/lib/appointments';
import {faculty} from '../../server/faculty/coverage';
import {supervisors} from '../../server/faculty/supervisors';
import {researchListings} from '../../server/faculty/research';
import type {StudentProfile} from '../../src/types';
import sample from './sweep100.json' with {type:'json'};
assert.equal(sample.length,100);
assert.equal(new Set(sample.map(x=>personKey(x.name))).size,100);
const schools=new Set(sample.map(x=>x.school)), fields=new Set(sample.map(x=>x.discipline));
assert.equal(schools.size,5);assert.equal(fields.size,4);
for(const school of schools)for(const discipline of fields)
  assert.equal(sample.filter(x=>x.school===school&&x.discipline===discipline).length,5);
const people=[...faculty('US')].filter(r=>!r.grant);
console.log('Directory',people.length,new Set(people.map(x=>x.institution)).size);
const cache=new Map<string,ReturnType<typeof researchListings>>();
function search(discipline:string,institution:string,expanded:boolean){
  const key=JSON.stringify([discipline,institution,expanded]);
  if(!cache.has(key))cache.set(key,researchListings({field:'Any discipline',researchInterests:discipline,methods:[],preferredCountries:['US'],
    indexFilters:{institution,department:'',method:'',projects:false,evidence:'faculty'}} as StudentProfile,expanded));
  return cache.get(key)!;
}
const result=sample.map(x=>{
  const same=(name:string,school:string)=>school===x.school&&personKey(name)===personKey(x.name);
  const row=people.find(r=>same(r.name,r.institution));
  const found=supervisors({country:'US',query:x.name})!.records;
  const rank=(school:string,expanded=false)=>search(x.discipline,school,expanded).findIndex(p=>same(p.fullName,p.institution))+1;
  return {...x,covered:!!row,nameRank:found.findIndex(r=>'institution' in r&&same(r.name,r.institution))+1,schoolRank:rank(x.school),expanded:rank(x.school,true),nationalRank:rank(''),field:row?.subjects[0][0],evidence:row?.subjects[0][1]};
});
for(const group of ['All',...schools,...fields]){
 const test=result.filter(r=>group==='All'||r.school===group||r.discipline===group);
 console.log(group,...(['covered','nameRank','schoolRank','expanded','nationalRank'] as const).map(k=>test.filter(x=>x[k]).length));
}
writeFileSync(process.argv[2],JSON.stringify(result,null,2));
