import {identityIssue} from '../../src/lib/faculty-identity.js';
import {semanticWorks} from './semantic.js';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {memorial,personKey,campusKey} from '../../src/lib/appointments.js';
import {indexFilters,compileFilters} from '../../src/lib/index-filters.js';
import {conflictsWithDiscipline} from '../../src/lib/discipline.js';
import type {Professor,StudentProfile} from '../../src/types.js';
import type {Supervisor} from '../../src/lib/faculty-index.js';

type Evidence=[string,string,string,string|null,string,string|null,number|null,string,string];
type Entry={row:Evidence;start:number;end:number;name:string;school:string;title:string};
let cache:Entry[]|undefined;
const normalize=(s:string)=>' '+s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
export function entries(){
  if(!cache){
    const rows:Evidence[]=JSON.parse(gunzipSync(readFileSync(join(process.cwd(),'server/faculty/us-candidates.json.gz'))).toString());
    // Reject inconsistent bylines even on name-only searches. Never pool
    // two different identities under a single author ID at a campus.
    const identities=new Map<string,string>();
    for(const [id,name,campus,unit] of rows){
      const key=id+'|'+(unit||campusKey(campus));
      const signature=personKey(name)+'|'+campusKey(campus);
      identities.set(key,identities.has(key) && identities.get(key)!==signature?'':signature);
    }
    cache=rows.filter(([id,,campus,unit,work,title])=>/^A[0-9]+$/.test(id) &&
      !!identities.get(id+'|'+(unit||campusKey(campus))) && !!campus.trim() &&
      (!title || /^W[0-9]+$/.test(work))).filter(row=>!identityIssue(row[1],undefined,row[2])).map(row=>({row,start:Date.parse(row[7]),end:Date.parse(row[8]),name:personKey(row[1]),school:campusKey(row[2]),title:normalize(row[5]||'')}));
  }
  return cache;
}
// Offline validation keeps name-only authors out of the topic scan. A source
// change invalidates the projection and restores the exact full-scan path.
export function candidateVersion(){
  return createHash('sha256').update(readFileSync(join(process.cwd(),'server/faculty/us-candidates.json.gz'))).digest('hex');
}
type TopicIndex={words:Map<string,number[]>;works:Map<string,number[]>;rows:Entry[]};
let topicIndex:TopicIndex|undefined;
function topicEntries(phrases:string[],semantic?:Map<string,number>){
  if(!topicIndex){
    const path=join(process.cwd(),'server/faculty/us-title-index.json.gz');
    const snapshot:{version:string;rows:Entry[]}|undefined=existsSync(path)?JSON.parse(gunzipSync(readFileSync(path)).toString()):undefined;
    const rows=snapshot?.version===candidateVersion()?snapshot.rows:entries().filter(e=>e.row[5]);
    const words=new Map<string,number[]>(),works=new Map<string,number[]>();
    function add(index:Map<string,number[]>,key:string,i:number){
      const list=index.get(key);
      if(list)list.push(i);else index.set(key,[i]);
    }
    rows.forEach((entry,i)=>{
      add(works,entry.row[4],i);
      for(const word of new Set(entry.title.trim().split(' ')))add(words,word,i);
    });
    topicIndex={words,works,rows};
  }
  const {words,works,rows}=topicIndex;
  const found=new Set<number>();
  for(const phrase of phrases){
    let rare:number[]|undefined;
    for(const word of phrase.trim().split(' ')){
      const indices=words.get(word)??[];
      if(!rare||indices.length<rare.length)rare=indices;
    }
    for(const i of rare??[])found.add(i);
  }
  if(semantic)for(const id of semantic.keys())for(const i of works.get(id)??[])found.add(i);
  return [...found].sort((a,b)=>a-b).map(i=>rows[i]);
}

type Search={name?:string;institution?:string;unit?:string;filters?:unknown;topic?:{direct:string[];related:string[];field:string;titleOnly?:boolean};now?:number};
export function candidates({name='',institution='',unit,filters,topic,now=Date.now()}:Search){
  const required=indexFilters(filters);
  if(required?.evidence==="faculty" || required?.projects || required?.department)return [];
  const check=compileFilters(required);
  const terms=personKey(name).split(' ').filter(Boolean);
  const school=campusKey(institution);
  const semantic=topic && !topic.titleOnly ? semanticWorks(topic.direct[0]) : undefined;
  // Alternative phrases bridge vocabulary gaps for narrowly defined concepts.
  if(topic && semantic && !semantic.size){
    for(const phrase of topic.direct.slice(1,5)){
      const hits=semanticWorks(phrase);
      for(const [work,similarity] of hits)semantic.set(work,Math.max(semantic.get(work)??0,similarity));
    }
  }
  const found=new Map<string,{entry:Entry;score:number;works:Entry[]}>();
  for(const entry of topic?topicEntries([...topic.direct,...topic.related],semantic):entries()){
    const [id,,campus,code,work,title]=entry.row;
    if(!(entry.start<=now && now<entry.end) || (unit && unit!==code))continue;
    if(school && !(' '+entry.school+' ').includes(' '+school+' '))continue;
    if(check && !check(campus,title||''))continue;
    let score=0;
    if(topic){
      if(!title || !work || !/^W\d+$/.test(work))continue;
      const has=(phrase:string)=>entry.title.includes(' '+phrase+' ');
      const similarity=semantic?.get(work)??0;
      score=topic.direct.some(has)?3:topic.related.some(has)?2:similarity;
      if(!score || conflictsWithDiscipline(topic.direct[0],topic.field,entry.title))continue;
    }else{
      if(entry.row[0].toLowerCase()!==name.toLowerCase() && !terms.every(t=>(' '+entry.name+' '+entry.school+' ').includes(' '+t)))continue;
      score=id.toLowerCase()===name.toLowerCase()?4:entry.name===terms.join(' ')?3:terms.every(t=>(' '+entry.name+' ').includes(' '+t))?2:1;
    }
    const hit=found.get(id);
    // For equally good name hits prefer an affiliation with a documented
    // paper. Switch the complete byline, never transfer works between schools.
    // With no work on either record, prefer a mapped campus to an
    // unmapped umbrella institution for the same author and byline.
    const campusTie=hit && !topic && score===hit.score && !hit.works.length && !work &&
      hit.entry.name===entry.name && !hit.entry.row[3] && !!code;
    if(!hit || score>hit.score || campusTie || (score===hit.score && !hit.works.length && work && title))found.set(id,{entry,score,works:work && title?[entry]:[]});
    else if(work && title && hit.entry.row[2]===campus && hit.entry.row[3]===code && hit.entry.name===entry.name && score===hit.score && !hit.works.some(w=>w.row[4]===work))hit.works.push(entry);
  }
  // Keep a many-author paper from occupying the entire first page.
  const seen=new Map<string,number>();
  return [...found.values()].map(hit=>{
    const work=hit.entry.row[4];
    const repeat=topic && work ? seen.get(work)??0 : 0;
    if(topic && work)seen.set(work,repeat+1);
    return {...hit,repeat};
  }).sort((a,b)=>b.score-a.score || b.works.length-a.works.length || a.repeat-b.repeat ||
    (semantic?.get(b.entry.row[4])??0)-(semantic?.get(a.entry.row[4])??0) ||
    a.entry.name.localeCompare(b.entry.name) || a.entry.row[0].localeCompare(b.entry.row[0])).flatMap(({entry,works,score})=>{
    const [id,fullName,institution,unit,,,,checked]=entry.row;
    const publications=works.slice(0,8).map(({row:r})=>({id:'https://openalex.org/'+r[4],title:r[5]!,year:r[6]||0,keywords:[],methods:[]}));
    const candidate:Professor={id:'openalex-'+id.toLowerCase(),fullName,institution,countryCode:'US',department:'',
      profileOrigin:'discovery',retrievedAt:checked,urls:{},publications,
      affiliationHistory:[{institution,years:publications.map(p=>p.year).filter(Boolean)}],
      candidateEvidence:topic?(score===3?'topic':score===2?'related':'semantic'):publications.length?'publication':'author'};
    if(memorial(candidate))return [];
    const role=publications.length?'Publication candidate':'OpenAlex author';
    const row:Supervisor & {unit?:string}={name:fullName,institution,unit:unit??undefined,country:'US',
      role,field:role+' · appointment unverified',source:'https://openalex.org/'+id,confirmed:false,checked,candidate};
    return [row];
  });
}

export function topicCandidates(profile:StudentProfile,direct:string[],related:string[]){
  if(profile.doctoralOnly || (profile.preferredCountries?.length && !profile.preferredCountries.includes('US')))return [];
  return candidates({filters:profile.indexFilters,topic:{direct,related,field:profile.field || ''}});
}
