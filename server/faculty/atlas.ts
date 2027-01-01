import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import type {Listing} from './directory.js';
import type {Supervisor} from '../../src/lib/faculty-index.js';

type RecordRow=[string,string,string,string,string,string,string,string[],[string,string,number][],boolean];
const rows:RecordRow[]=process.env.ATLAS_BUILD_BASE==='1'?[]:JSON.parse(
  gunzipSync(readFileSync('server/faculty/us-atlas.json.gz')).toString());
const index=new Map(rows.map(row=>[row[1]+'|'+row[2],row]));
export const additions:Listing[]=rows.filter(row=>row[9]).map(([unit,institution,name,profileUrl,checked,role,field])=>({
  unit,institution,name,profileUrl,checked,role,country:'US',confirmed:false,acronym:'',subjects:[[field,profileUrl]]
}));
type Profile=Pick<Supervisor,'name'|'institution'|'profileUrl'|'country'|'grant'|'candidate'>;
export function enrich(p:Profile,base:Supervisor['research'],now:number):Supervisor['research']{
  if(p.country!=='US'||p.grant||p.candidate)return base;
  const row=index.get(p.institution+'|'+p.name);
  if(!row)return base;
  const [,,,source,checked,,,topics,papers]=row;
  const age=now-Date.parse(checked);
  if(!(age>=0&&age<180*86400000)||p.profileUrl && p.profileUrl.replace(/\/$/,'')!==source ||
      base && base.source.replace(/\/$/,'')!==source || !(topics.length||papers.length))return base;
  const interests=[...new Set([...(base?.interests??[]),...topics])];
  const publications=[...base?.publications??[]];
  for(const [id,title,year] of papers){
    if(!publications.some(w=>w.id===id||w.title.toLowerCase()===title.toLowerCase()))
      publications.push({id,title,year,keywords:[],methods:[]});
  }
  return {...base,interests,publications,source:base?.source??source,checked:base&&base.checked<checked?base.checked:checked};
}
