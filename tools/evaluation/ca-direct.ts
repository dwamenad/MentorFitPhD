import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import cohort from './ca-direct.json' with {type:'json'};
import directory from '../../server/faculty/directory.json' with {type:'json'};
import type {StudentProfile} from '../../src/types';

assert.equal(new Set(cohort.map(x=>x.name)).size,100);
const schools=new Set(cohort.map(x=>x.school));
const fields=new Set(cohort.map(x=>x.discipline));
assert.equal(schools.size,2);
assert.equal(fields.size,5);
for(const school of schools)for(const field of fields)
  assert.equal(cohort.filter(x=>x.school===school&&x.discipline===field).length,10);
// Isolate this fixture in a fresh CLI process. Never write the application index.
const injected=process.argv.includes('--fixture');
if(injected)for(const x of cohort)directory.push([x.name,x.school,'CA',x.evidence,'Faculty listing',
  'Professor',new Date().toISOString().slice(0,10),x.url,'','','']);
const {researchListings}=await import('../../server/faculty/research');
const {faculty}=await import('../../server/faculty/coverage');
const covered=new Set([...faculty('CA')].map(x=>x.institution));
if(!injected)for(const s of schools)assert(!covered.has(s));
const results=cohort.map(({name,school,discipline,topic})=>{
  const hits=researchListings({field:'Any discipline',preferredCountries:process.argv.includes('--global')?[]:['CA'],researchInterests:topic,methods:[]} as StudentProfile,false);
  const index=hits.findIndex(x=>x.fullName===name&&x.institution===school);
  return {name,school,discipline,topic,rank:index+1,direct:hits[index]?.directory?.connection==='topic'};
});
if(process.argv[2]?.endsWith('.json'))writeFileSync(process.argv[2],JSON.stringify(results,null,2));
console.log({injected,found:results.filter(x=>x.rank).length,direct:results.filter(x=>x.direct).length,
  top5:results.filter(x=>x.direct&&x.rank<=5).length});
