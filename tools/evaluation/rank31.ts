import {readFileSync,writeFileSync} from 'node:fs';
import {campusResearch} from '../../server/faculty/campus-research';
import {faculty} from '../../server/faculty/coverage';
import {researchListings} from '../../server/faculty/research';
import {personKey} from '../../src/lib/appointments';
import type {StudentProfile} from '../../src/types';
import assert from 'node:assert/strict';

const id=(name:string,school:string)=>personKey(name)+'|'+school;
assert(process.env.NODE_ENV!=='production' && process.env.VERCEL_ENV!=='production');
const roster=new Set<string>(),withEvidence=new Set<string>();
for(const row of faculty('US')){
  if(row.grant)continue;
  const key=id(row.name,row.institution);
  roster.add(key);
  if(row.research||campusResearch(row))withEvidence.add(key);
}
type Row={name:string;school:string;topic:string;kind?:string};
const read=(file:string):Row[]=>JSON.parse(readFileSync(file,'utf8'));
const fresh=read('tools/evaluation/rank31.json'), linked=read('tools/evaluation/rank31-linked.json');
assert.equal(new Set([...fresh,...linked].map(r=>personKey(r.name))).size,200);
const runs={fresh,linked,recovery:read('tools/evaluation/rank31-recovery.json')};
const output=[];
for(const [group,rows] of Object.entries(runs)){
  assert.equal(rows.length,100);
  for(const topic of new Set(rows.map(r=>r.topic))){
    const input={field:'Any discipline',researchInterests:topic,preferredCountries:['US'],methods:[]} as StudentProfile;
    const targets=rows.filter(r=>r.topic===topic);
    const arm=(mode:string)=>{
      process.env.PERSONAL_RANK_PREVIEW=mode;
      const results=researchListings(input,true);
      const first=researchListings(input,false);
      const locate=(list:typeof first,key:string)=>list.findIndex(p=>!p.directory?.grant&&id(p.fullName,p.institution)===key)+1;
      return targets.map(t=>{
        const key=id(t.name,t.school),rank=locate(first,key),expanded=locate(results,key);
        return {rank,expanded,personal:first.filter(p=>p.directory?.matchedResearch).length};
      });
    };
    const before=arm('0'),after=arm('1');
    targets.forEach((t,i)=>output.push({group,...t,covered:roster.has(id(t.name,t.school)),linked:withEvidence.has(id(t.name,t.school)),before:before[i],after:after[i]}));
  }
}
writeFileSync(process.argv[2],JSON.stringify(output,null,2));
