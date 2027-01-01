import {existsSync,readFileSync} from 'node:fs';
import type {Listing} from './directory.js';
import {identityIssue} from '../../src/lib/faculty-identity.js';

type Row={checked?:string;name:string;institution:string;country:Listing['country'];department:string;source:string;profile:string;area:string};
function load(path:string):Listing[] {
  if(process.env.NODE_ENV==='production'||process.env.VERCEL_ENV==='production'||
    process.env.OUTSIDE_PREVIEW==='0'||!existsSync(path))return [];
  const {checked:batchDate,rows}:{checked:string;rows:Row[]}=JSON.parse(readFileSync(path,'utf8'));
  const seen=new Set<string>();
  const result:Listing[]=[];
  for(const {name:rawName,institution,country,department,source,profile,area,checked=batchDate} of rows){
    const name=rawName.replace(/^AsPr /,'');
    if(!Number.isFinite(Date.parse(checked)))continue;
    // Do not pool biographies or infer joint appointments from matching names.
    const key=JSON.stringify([institution,name.toLowerCase()]);
    if(seen.has(key)||identityIssue(name,profile===source?undefined:profile,institution,department))continue;
    seen.add(key);
    result.push({name,institution,country,checked,acronym:'',role:'Faculty listing',confirmed:false,
      profileUrl:profile===source?undefined:profile,subjects:[[department,source]],
      research:area?{source:profile,checked,interests:[area],publications:[]}:undefined});
  }
  return result;
}
export const outsideFaculty=[...load('.data/mentorfit/outside.json'),...load('.data/mentorfit/wide-world.json'),
  ...(process.env.CAMPUS_SWEEP_PREVIEW==='0'||process.env.WIDE_PREVIEW==='0'?[]:load('.data/mentorfit/sweep-world.json'))];
