import {mkdirSync,writeFileSync} from 'node:fs';
import {faculty} from '../server/faculty/coverage.js';
import {usProjects} from '../server/faculty/us-index.js';
import {personKey} from '../src/lib/appointments.js';
import type {Listing} from '../server/faculty/directory.js';

const output='output/us-directory';
mkdirSync(output,{recursive:true});
const known=new Set<string>();
const facultyRows:string[][]=[],projects:string[][]=[];
function record(p:Listing,addProject=false) {
  const id=p.unit+'|'+personKey(p.name);
  if(!addProject) known.add(id);
  else if(known.has(id)) return;
  const date=Date.parse(p.checked);
  const row=p.subjects.find(([,,end])=>!end || Date.parse(end)>Date.now());
  if(!row || Date.now()<date || Date.now()>=date+180*86400000 || (p.expiry && Date.parse(p.expiry)<=Date.now()))return;
  const [field,source,end]=row;
  (p.grant?projects:facultyRows).push([p.name,p.institution,p.unit??'',field,p.role,p.confirmed?'Listed':'Unverified',source,p.checked,end||p.expiry||'']);
}
for(const p of faculty('US'))record(p);
for(const p of usProjects())record(p,true);
const header=['Name','Institution','IPEDS ID','First field or project','Source role','Doctoral supervision','Evidence URL','Snapshot date','Source cutoff'];
for(const [file,rows] of [['Faculty',facultyRows],['Investigator-leads',projects]] as const){
  const csv=[header,...rows].map(r=>r.map(s=>'"'+s.replace(/^([=+@\-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
  writeFileSync(output+'/'+file+'.csv','\uFEFF'+csv+'\r\n');
  console.log(file,rows.length);
}
