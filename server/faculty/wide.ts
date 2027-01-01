import {gunzipSync} from 'node:zlib';
import {existsSync,readFileSync} from 'node:fs';
import {identityIssue} from '../../src/lib/faculty-identity.js';
import {personKey} from '../../src/lib/appointments.js';
import type {Listing} from './directory.js';
import schools from './us-schools.json' with {type:'json'};

const units=new Map(schools.map(s=>[s.id,s]));
const duplicateHosts=new Set(schools.filter(s=>schools.some(other=>other.id!==s.id&&other.host===s.host)).map(s=>s.host));
type Entry=[string,string,string,string,string,string];
export const campusPerson=(name:string,institution:string)=>institution+'|'+personKey(name);

export function wideListings(rows:Entry[],now=Date.now()){
  const found=new Map<string,Listing>();
  for(const [unit,name,role,field,source,checked] of rows){
    const school=units.get(unit);
    if(!school||duplicateHosts.has(school.host)||identityIssue(name,undefined,school.name,field))continue;
    const age=now-Date.parse(checked);
    if(!(age>=0&&age<180*86400000)||!field||!/^((Assistant|Associate|Clinical|Research|Teaching|Full|University|Distinguished) ){0,3}Professor$/.test(role))continue;
    let url:URL;
    try{url=new URL(source);}catch{continue;}
    if(/\b(qatar|stage|stg|staging|test|dev|preview)\./i.test(url.hostname)||url.protocol!=='https:'||url.username||url.password||url.port||!('.'+url.hostname).endsWith('.'+school.host))continue;
    const key=campusPerson(name,school.name);
    if(!found.has(key))found.set(key,{unit,name,role,checked,country:'US',institution:school.name,
      acronym:school.host.split('.')[0],confirmed:false,subjects:[[field,source]]});
  }
  return found;
}

const paths=['.data/mentorfit/wide.json','.data/mentorfit/wide-indexed.json'];

export const wideFaculty=process.env.WIDE_PREVIEW!=='1'||process.env.NODE_ENV==='production'||process.env.VERCEL_ENV==='production'?new Map<string,Listing>():wideListings(
    paths.filter(path=>existsSync(path)).flatMap(path=>JSON.parse(readFileSync(path,'utf8')) as Entry[]));

const sweepPath='.data/mentorfit/sweep.json';
const experimental=process.env.WIDE_PREVIEW!=='1'||process.env.NODE_ENV==='production'||process.env.VERCEL_ENV==='production'||
  process.env.CAMPUS_SWEEP_PREVIEW==='0'||!existsSync(sweepPath)
  ?new Map<string,Listing>():wideListings((JSON.parse(readFileSync(sweepPath,'utf8')) as Entry[])
    .filter(([,name])=>! /^(Clinical|Certified|Licensed|Practicing|Chief|Consulting|Senior|General|Medical) /i.test(name)));

const compiling=process.env.COMPILE_CAMPUS==='1';
const packed=()=>JSON.parse(gunzipSync(readFileSync('server/faculty/us-campus-'+(compiling?'candidates':'additions')+'.json.gz')).toString());
export const sweepFaculty:Map<string,Listing>=process.env.CAMPUS_SWEEP_PREVIEW==='0'?new Map():
  compiling?wideListings(packed()):process.env.WIDE_PREVIEW==='1' && experimental.size?experimental:new Map(packed());
