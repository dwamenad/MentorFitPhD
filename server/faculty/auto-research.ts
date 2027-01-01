import {gunzipSync} from 'node:zlib';
import {existsSync,readFileSync} from 'node:fs';
import {identityIssue} from '../../src/lib/faculty-identity.js';
import type {Supervisor} from '../../src/lib/faculty-index.js';

type Entry=[string,string,string,string,string,string[]];
type Person=Pick<Supervisor,'country'|'institution'|'name'|'profileUrl'|'grant'|'candidate'>;
const file='.data/mentorfit/auto-research.json';
const data:Entry[]=process.env.AUTO_RESEARCH_PREVIEW==='0'?[]:
  process.env.AUTO_RESEARCH_PREVIEW==='1' && process.env.NODE_ENV!=='production' && existsSync(file)
    ? JSON.parse(readFileSync(file,'utf8'))
    : JSON.parse(gunzipSync(readFileSync('server/faculty/us-campus-interests.json.gz')).toString());
export function evidenceLookup(entries:Entry[]){
  const index=new Map<string,Entry|null>();
  for(const row of entries){
    const key=JSON.stringify(row.slice(0,3));
    index.set(key,index.has(key)?null:row);
  }
  return (person:Person,now:number):Supervisor['research']=>{
    if(person.grant||person.candidate)return;
    const row=index.get(JSON.stringify([person.country,person.institution,person.name]));
    if(!row)return;
    const [,,name,source,checked,interests]=row;
    const age=now-Date.parse(checked);
    if(!(age>=0&&age<180*86400000)||!interests.length||!source.startsWith('https://')||
       (person.profileUrl&&person.profileUrl!==source)||identityIssue(name,source,person.institution))return;
    return {source,checked,interests,publications:[]};
  };
}
export const autoResearch=evidenceLookup(data);
