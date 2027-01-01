import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {personKey} from '../../src/lib/appointments';
import {faculty} from '../../server/faculty/coverage';
import {researchListings} from '../../server/faculty/research';
import type {StudentProfile} from '../../src/types';
import {campusResearch} from '../../server/faculty/campus-research';
import plan from './evidence-plan.json' with {type:'json'};

type Target={name:string;school:string;discipline:string;topic:string;source:string};
const cohort:Target[]=JSON.parse(readFileSync('tools/evaluation/evidence-blind.json','utf8'));
assert.equal(cohort.length,100);
assert.equal(new Set(cohort.map(t=>personKey(t.name))).size,100);
for(const [domain,school] of Object.entries(plan.schools)){
  for(const [discipline,topics] of Object.entries(plan.topics))for(const topic of topics){
    const rows=cohort.filter(t=>t.school===school&&t.topic===topic&&t.discipline===discipline);
    assert.equal(rows.length,1);
    assert(('.'+new URL(rows[0].source).hostname).endsWith('.'+domain));
  }
}
const key=(name:string,school:string)=>personKey(name)+'|'+school;
const roster=new Set<string>(),linked=new Set<string>(),schools=new Set<string>();
let interests=0;
for(const p of faculty()){
  if(p.grant||p.candidate)continue;
  const id=key(p.name,p.institution);
  roster.add(id);
  const research=p.research??campusResearch(p);
  if(research){
    linked.add(id);
    schools.add(p.institution);
    interests+=research.interests.length;
  }
}
console.log({linked:linked.size,schools:schools.size,interests});
const arm=process.env.AUTO_RESEARCH_PREVIEW==='0'?'before':'after';
writeFileSync('.cache/auto/'+arm+'-keys.json',JSON.stringify([...linked]));
const summaries=[];
const audit=[];
for(const topic of new Set(cohort.map(t=>t.topic))){
  const profile={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[],
    indexFilters:{institution:'',department:'',method:'',projects:false,evidence:'faculty'}} as StudentProfile;
  const targets=cohort.filter(t=>t.topic===topic);
  const search=(expanded:boolean)=>researchListings(profile,expanded);
  const run=()=>{

    const first=search(false),more=search(true);
    assert(first.every(r=>r.countryCode==='US'&&r.directory&&!r.directory.grant));
    assert.deepEqual(first.map(x=>x.id),more.slice(0,40).map(x=>x.id));
    const results=more.map(p=>({name:p.fullName,school:p.institution,direct:p.directory!.connection==='topic',
      field:p.directory!.matchedResearch||p.department,source:p.directory!.matchedResearch?p.directory!.research?.source:p.directory!.source}));
    audit.push({topic,results});
    return targets.map(t=>{
      const pos=results.findIndex(x=>key(x.name,x.school)===key(t.name,t.school));
      return {rank:pos+1,direct:pos>=0&&results[pos].direct?pos+1:0};
    });
  };
  const results=run();
  summaries.push(...targets.map((t,i)=>({...t,covered:roster.has(key(t.name,t.school)),linked:linked.has(key(t.name,t.school)),...results[i]})));
}
writeFileSync('.cache/auto/'+arm+'.json',JSON.stringify(summaries,null,2));
writeFileSync('.cache/auto/'+arm+'-audit.json',JSON.stringify(audit));
