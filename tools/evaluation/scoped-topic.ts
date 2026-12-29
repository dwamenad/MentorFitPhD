// Same topic and fixed first-page budget, with university as a required filter.
import {readFileSync,writeFileSync} from 'node:fs';
import {researchListings} from '../../server/faculty/research';
import {personKey} from '../../src/lib/appointments';
import type {StudentProfile} from '../../src/types';
const dir=process.argv[2];
const rows: {name:string;school:string;topic:string}[]=JSON.parse(readFileSync(dir+'/diagnosis.json','utf8'));
const results=rows.map(({name,school,topic})=>{
  const profile={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[],
    indexFilters:{institution:school,evidence:'faculty',department:'',method:'',projects:false}} as StudentProfile;
  const found=researchListings(profile,true);
  return {name,school,topic,rank:found.findIndex(r=>r.institution===school && personKey(r.fullName)===personKey(name))+1};
});
writeFileSync(dir+'/scoped.json',JSON.stringify(results,null,2));
console.log('Scoped faculty hits',results.filter(r=>r.rank).length);
