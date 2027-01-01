// Build only from screened public pages. No evaluation data is read here.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {personKey} from '../src/lib/appointments';
import {identityIssue} from '../src/lib/faculty-identity';
import schools from '../server/faculty/us-schools.json' with {type:'json'};
import {baseFaculty} from '../server/faculty/coverage';
const file='server/faculty/us-department-evidence.json.gz';
const schoolsByName=new Map(schools.map(s=>[s.name,s.id]));
const campuses=new Map(schools.map(s=>[s.id,s]));
const short=(unit:string,name:string)=>{
  const words=personKey(name).split(' ');
  return [unit,words[0],words.at(-1)].join('|');
};
const prior=new Map<string,string[]>();
const claimed=new Map<string,Set<string>>();
function claim(url:string,key:string){
  if(!claimed.has(url))claimed.set(url,new Set());
  claimed.get(url)!.add(key);
}
for(const row of baseFaculty('US')){
  const u=row.unit||schoolsByName.get(row.institution);
  if(!u||row.grant)continue;
  const key=short(u,row.name);
  prior.set(key,[...(prior.get(key)||[]),row.name]);
  if(row.profileUrl)claim(row.profileUrl,key);
}
type Row=[string,string,string,string,string,string];
const input:Row[]=JSON.parse(readFileSync('.cache/profile-refresh/department-evidence.json','utf8'));
const groups=new Map<string,Row[]>();
for(const row of input){
  const [u,name,field,source,url]=row;
  const school=campuses.get(u);
  if(!school||identityIssue(name,undefined,school.name,field))continue;
  if(![source,url].every(raw=>{const link=new URL(raw);return link.protocol==='https:'&&('.'+link.hostname).endsWith('.'+school.host)}))continue;
  const key=short(u,name);
  claim(url,key);
  groups.set(key,[...(groups.get(key)||[]),row]);
}
const accepted=[];
for(const [key,options] of groups){
  const [u,name]=options[0];
  const matches=prior.get(key)||[];
  if(new Set(options.map(r=>personKey(r[1]))).size!==1 || matches.length>1 ||
    (matches.length && personKey(matches[0])!==personKey(name)))continue;
  // Distinct departments may publish independent appointments. Keep each
  // source separate, never manufacture a personal URL for short CMS slugs.
  const canonical=(url:string)=>url.replace('https://www.','https://').replace(/\/$/,'');
  if(!matches.length && new Set(options.map(r=>canonical(r[4]))).size>1)continue;
  let emitted=false;
  for(const field of new Set(options.map(r=>r[2]))){
    const subset=options.filter(r=>r[2]===field).sort((a,b)=>b[5].localeCompare(a[5]));
    if(new Set(subset.map(r=>canonical(r[4]))).size!==1)continue;
    const [,, ,source,url,checked]=subset[0];
    if(claimed.get(url)!.size!==1)continue;
    const profile=identityIssue(name,url,campuses.get(u)!.name,field,campuses.get(u)!.host)?'':url;
    accepted.push([u,matches[0]||name,field,source,profile,checked,!!matches.length||emitted]);
    emitted=true;
  }
}
if(!accepted.length)throw Error('Empty snapshot');
console.log('Accepted',accepted.length,'new',accepted.filter(r=>!r[6]).length,'campuses',new Set(accepted.map(r=>r[0])).size);
writeFileSync(file+'.tmp',gzipSync(JSON.stringify(accepted)));
renameSync(file+'.tmp',file);
