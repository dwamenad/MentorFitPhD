import {faculty} from '../../server/faculty/coverage';
import {campusResearch} from '../../server/faculty/campus-research';
import {identityIssue} from '../../src/lib/faculty-identity';
import {readFileSync,writeFileSync} from 'node:fs';
const root='.cache/w10/';
const profiles:string[][]=JSON.parse(readFileSync(root+'profiles.json','utf8'));
writeFileSync(root+'screened.json',JSON.stringify(profiles.filter(([,,url],i)=>!identityIssue(profiles[i][1],url))));
const rows=[];
for(const p of faculty('US')){
  if(p.grant)continue;
  const r=p.research??campusResearch(p);
  rows.push([p.unit,p.name,p.institution,p.profileUrl,p.subjects[0],p.checked,r?.source,r?.interests,r?.publications.map(w=>[w.id,w.title,w.year])]);
}
writeFileSync(root+(process.env.ATLAS_BUILD_BASE==='1'?'roster.json':'documents.json'),JSON.stringify(rows));
