import {enrich} from './atlas.js';
import {autoResearch} from './auto-research.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import type {Supervisor} from '../../src/lib/faculty-index.js';
import schools from './us-schools.json' with {type:'json'};

type Evidence=[string,string,string[],string,string,[string,string,number][]];
const rows:Evidence[]=JSON.parse(gunzipSync(readFileSync('server/faculty/us-research-evidence.json.gz')).toString());
type Linked=[string,string,string,string,string,string,string,[string,string,number,string][]];
const linked:Linked[]=JSON.parse(gunzipSync(readFileSync('server/faculty/us-linked-authors.json.gz')).toString());
const authors=new Map(linked.map(row=>[JSON.stringify(row.slice(0,3)),row]));
const campuses=new Map(schools.map(s=>[s.id,s]));
const byName=new Map<string,Evidence|null>();
for(const row of rows){
  const key=JSON.stringify([campuses.get(row[0])?.name,row[1]]);
  byName.set(key,byName.has(key)?null:row);
}

// Profiles containing only an identifier may have no Crossref titles.
for(const [unit,name,url,date] of linked){
  const key=JSON.stringify([campuses.get(unit)?.name,name]);
  if(!byName.has(key))byName.set(key,[unit,name,[],url,date,[]]);
}

type Person=Pick<Supervisor,'name'|'country'|'institution'|'profileUrl'|'grant'|'candidate'> & {unit?:string};
export function campusResearch(person:Person,now=Date.now()):Supervisor['research'] {
  return enrich(person,priorResearch(person,now),now);
}

function priorResearch(person:Person,now:number){
  const base=originalResearch(person,now);
  const extra=autoResearch(person,now);
  if(!base)return extra;
  if(!extra||extra.source!==base.source||extra.checked<base.checked)return base;
  return {...base,interests:[...new Set([...base.interests,...extra.interests])]};
}

function originalResearch(person:Person,now:number):Supervisor['research'] {
  if(person.country!=='US'||person.grant||person.candidate)return;
  const row=byName.get(JSON.stringify([person.institution,person.name]));
  if(!row)return;
  const [unit,,interests,source,checked,papers]=row;
  if((person.unit && unit!==person.unit)||(person.profileUrl && person.profileUrl!==source))return;
  const age=now-Date.parse(checked);
  if(!(age>=0 && age<180*86400000))return;
  const publications=papers.map(([id,title,year])=>({id,title,year,keywords:[],methods:[]}));
  const linked=authors.get(JSON.stringify([unit,person.name,source]));
  if(linked){
    const [,,,date,orcid,author,evidence,works]=linked;
    const fresh=works.filter(w=>Date.parse(w[3])<=now && now<Date.parse(w[3])+30*86400000);
    if(fresh.length && now>=Date.parse(date) && now<Date.parse(date)+180*86400000){
      const expires=new Date(Math.min(...fresh.map(w=>Date.parse(w[3])+30*86400000),Date.parse(date)+180*86400000)).toISOString();
      const titles=new Set(papers.map(p=>p[1].toLowerCase()));
      const ids=new Set(papers.map(p=>p[0]));
      const added:string[]=[];
      for(const [id,title,year] of fresh){
        if(ids.has(id)||titles.has(title.toLowerCase()))continue;
        titles.add(title.toLowerCase());
        ids.add(id);
        added.push(title);
        publications.push({id,title,year,keywords:[],methods:[]});
      }
      return {source,checked,interests,publications,identity:{orcid,author,evidence,expires,added}};
    }
  }
  if(interests.length||publications.length)return {source,checked,interests,publications};
}

export function withResearch(row:Supervisor & {unit?:string},now=Date.now()):Supervisor & {unit?:string} {
  const research=campusResearch(row,now);
  return research?{...row,research}:row;
}
