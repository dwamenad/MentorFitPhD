import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {personKey} from '../../src/lib/appointments';
import {faculty} from '../../server/faculty/coverage';
import {researchListings} from '../../server/faculty/research';
import type {StudentProfile} from '../../src/types';
import plan from './national-plan.json' with {type:'json'};

type Target={name:string;school:string;discipline:string;topic:string;source:string};
const cohort:Target[]=JSON.parse(readFileSync('tools/evaluation/national-blind.json','utf8'));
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
const roster=new Set([...faculty('US')].filter(p=>!p.grant).map(p=>key(p.name,p.institution)));
const summaries=[];
const audit=[];
for(const topic of new Set(cohort.map(t=>t.topic))){
  const profile={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[],
    indexFilters:{institution:'',department:'',method:'',projects:false,evidence:'faculty'}} as StudentProfile;
  const targets=cohort.filter(t=>t.topic===topic);
  const search=(expanded:boolean)=>researchListings(profile,expanded);
  const run=(preview:boolean)=>{
    process.env.NATIONAL_RANK_PREVIEW=preview?'1':'0';
    const first=search(false),more=search(true);
    assert(first.every(r=>r.countryCode==='US'&&r.directory&&!r.directory.grant));
    assert.deepEqual(first.map(x=>x.id),more.slice(0,40).map(x=>x.id));
    const results=more.map(p=>({name:p.fullName,school:p.institution,direct:p.directory!.connection==='topic',
      field:p.directory!.matchedResearch||p.department,source:p.directory!.matchedResearch?p.directory!.research?.source:p.directory!.source}));
    audit.push({topic,preview,results});
    return targets.map(t=>{
      const pos=results.findIndex(x=>key(x.name,x.school)===key(t.name,t.school));
      return {rank:pos+1,direct:pos>=0&&results[pos].direct?pos+1:0};
    });
  };
  const before=run(false),after=run(true);
  summaries.push(...targets.map((t,i)=>({...t,covered:roster.has(key(t.name,t.school)),before:before[i],after:after[i]})));
}
for(const label of ['All',...Object.values(plan.schools),...Object.keys(plan.topics)]){
  const rows=summaries.filter(t=>label==='All'||t.school===label||t.discipline===label);
  console.log(label,rows.filter(t=>t.covered).length,...(['before','after'] as const).map(k=>{
    const n=(limit:number,prop:'rank'|'direct'='direct')=>rows.filter(t=>t[k][prop]&&t[k][prop]<=limit).length;
    return [n(5),n(40),n(150),n(40,'rank'),rows.reduce((v,t)=>v+(t[k].direct&&t[k].direct<=40?1/t[k].direct:0),0)/rows.length];
  }));
}
writeFileSync('.cache/national/results.json',JSON.stringify(summaries,null,2));
writeFileSync('.cache/national/audit.json',JSON.stringify(audit));
