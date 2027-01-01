// Add only uniquely identified people on named, campus-owned faculty pages.
// Never use the evaluation files or transfer an appointment across profiles.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import schools from '../server/faculty/us-schools.json' with {type:'json'};
import {personKey} from '../src/lib/appointments';
import {identityIssue} from '../src/lib/faculty-identity';
import {faculty} from '../server/faculty/coverage';
const path='server/faculty/us-departments.json.gz';
const old:string[][]=JSON.parse(gunzipSync(readFileSync(path)).toString());
const campus=new Map(schools.map(s=>[s.id,s]));
const units=new Map(schools.map(s=>[s.name,s.id]));
const nameKey=(u:string,n:string)=>{const words=personKey(n).split(' ');return [u,words[0],words.at(-1)].join('|')};
const prior=new Set<string>();
const used=new Set(old.map(r=>r[5]));
for(const row of faculty('US')){
  if(row.grant)continue;
  prior.add(nameKey(row.unit||units.get(row.institution)||'',row.name));
  if(row.profileUrl)used.add(row.profileUrl);
  for(const pair of row.subjects)used.add(pair[1]);
}
const people=new Map<string,string[][]>();
const urls=new Map<string,number>();
for(const line of readFileSync('.cache/sections.ndjson','utf8').trim().split('\n')){
  const [u,n,role,url,date,lines]:[string,string,string,string,string,string[]]=JSON.parse(line);
  const school=campus.get(u),key=nameKey(u,n);
  if(!school||prior.has(key)||used.has(url)||identityIssue(n,url,school.name,undefined,school.host))continue;
  const slug=personKey(decodeURIComponent(new URL(url).pathname).replace(/[^a-zA-Z]/g,' ')).split(' ');
  const names=personKey(n).split(' ');
  if(names[0].length<2 || !slug.includes(names[0]) || !slug.includes(names.at(-1)!))continue;
  const near=lines.slice(0,6);
  if(!near[0].startsWith(n)||/emerit|retired|adjunct|visiting|in memoriam|former|deceased|postdoc|honorary/i.test(near.join(' ')))continue;
  const label=near.slice(1).find(t=>t===role||t.startsWith(role+' of ')||t.startsWith(role+', '));
  if(!label||label.length>115)continue;
  const field=label.match(/Professor of ([A-Z][A-Za-z &-]{3,65})(?:,|$)/)?.[1]||'University faculty';
  if(identityIssue(n,url,school.name,field,school.host))continue;
  urls.set(url,1+(urls.get(url)||0));
  people.set(key,[...(people.get(key)||[]),[u,n,role,field,url,url,date]]);
}
const added=[...people.values()].filter(a=>a.length===1&&urls.get(a[0][5])===1).flat();
console.log(added.length,'new named pages at',new Set(added.map(r=>r[0])).size,'campuses');
writeFileSync('.cache/named-additions.json',JSON.stringify(added));
if(process.argv.includes('--apply')&&added.length){
  writeFileSync(path+'.tmp',gzipSync(JSON.stringify([...old,...added].sort())));
  renameSync(path+'.tmp',path);
}
