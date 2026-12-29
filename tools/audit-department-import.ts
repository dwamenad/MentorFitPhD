// Regression audit for an import delta. Never use these rows as a holdout.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {queryFaculty} from '../server/faculty/query.js';
import {directoryDiscovery} from '../server/faculty/research.js';
import {indexFilters} from '../src/lib/index-filters.js';
import schools from '../server/faculty/us-schools.json' with {type:'json'};
import type {StudentProfile} from '../src/types.js';

const load=(file:string):string[][]=>JSON.parse(gunzipSync(readFileSync(file)).toString());
const key=(r:string[])=>JSON.stringify(r.slice(0,2));
const before=new Set(load(process.argv[2]).map(key));
const rows=load('server/faculty/us-departments.json.gz');
const after=new Set(rows.map(key));
if([...before].some(k=>!after.has(k)))throw Error('Missing previous identities');
const delta=rows.filter(r=>!before.has(key(r)));
const reports=[];
const topics=new Map<string,ReturnType<typeof directoryDiscovery>>();
for(const [unit,name,role,field,source,profile,checked] of delta){
  const institution=schools.find(s=>s.id===unit)!.name;
  const {body}=await queryFaculty({mode:'suggest',country:'US',query:name});
  const exact='records' in body && body.records.some(r=>'institution' in r && r.name===name && r.institution===institution && r.source===source);
  const topicKey=JSON.stringify([unit,field]);
  if(!topics.has(topicKey)){
    const input={researchInterests:field,field:'Any discipline',methods:[],preferredCountries:['US'],indexFilters:indexFilters({institution})} as StudentProfile;
    topics.set(topicKey,directoryDiscovery(input,true));
  }
  const result=topics.get(topicKey)!;
  const position=result.leads.findIndex(r=>r.institution===institution && r.fullName===name && r.directory?.source===source);
  reports.push({unit,institution,name,role,field,source,profile,checked,exact,expanded:position>=0,rank:position>=0?position+1:null});
}
mkdirSync('output/identity',{recursive:true});
writeFileSync('output/identity/import-audit.json',JSON.stringify(reports,null,2));
console.log({previous:before.size,added:delta.length,campuses:new Set(delta.map(r=>r[0])).size,
  sources:new Set(delta.map(r=>r[4])).size,exact:reports.filter(r=>r.exact).length,expanded:reports.filter(r=>r.expanded).length});
