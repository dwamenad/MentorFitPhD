import {additions as atlasRows} from './atlas.js';
import reviewedDepartments from './department-review.json' with {type:'json'};
import {programFaculty} from './programs.js';
import {campusPerson,wideFaculty,sweepFaculty} from './wide.js';
import {outsideFaculty} from './outside.js';
import {identityIssue,nameVariant} from '../../src/lib/faculty-identity.js';
import rows from './directory.json' with {type:'json'};
import profiles from './research-profiles.json' with {type:'json'};
import { assessListing, listing } from './directory.js';
import { usCatalog,departmentEvidence } from './us-index.js';

// Keep reviewed research descriptions independent of the synced role snapshot.
// An additional source must never extend the lifetime of a doctoral role.
const key=(r:string[])=>JSON.stringify([r[0],r[1],r[2]]);
const research=new Map(profiles.map(row=>[key(row),row]));
const roster=new Set(rows.map(key));
const campusIdentity=(name:string,school:string)=>name.toLowerCase()+'|'+school;
const programKeys=new Set(programFaculty.map(p=>campusIdentity(p.name,p.institution)));
// Historical lookups may use the earlier listing only until the new review.
export const previousListings=rows.flatMap(row=>{
  if(!programKeys.has(campusIdentity(row[0],row[1])))return [];
  const next=programFaculty.find(p=>p.name===row[0] && p.institution===row[1] && p.subjects[0][1]===row[7]);
  return next && next.checked>row[6]?[{...listing(row),confirmed:false,expiry:next.checked}]:[];
});
const catalog=new Set(Array.from(usCatalog(),p=>campusIdentity(p.name,p.institution)));
for(const [,institution,name] of reviewedDepartments)catalog.add(campusIdentity(name,institution));
export function* baseFaculty(country?: string) {
  if(!country||country==='US'){
    yield* programFaculty;
    for(const [unit,institution,name,role,field,source,checked] of reviewedDepartments){
      if(!identityIssue(name,undefined,institution,field))
        yield {unit,institution,name,role,country:'US' as const,checked,confirmed:false,acronym:'',subjects:[[field,source]]} as import('./directory').Listing;
    }
  }
  for (const row of rows) {
    if(programKeys.has(campusIdentity(row[0],row[1])))continue;
    if(identityIssue(row[0],undefined,row[1],row[3]))continue;
    if (country && row[2]!==country) continue;
    if(row[4]==='Grant lead' && catalog.has(campusIdentity(row[0],row[1]))) continue;
    const person=listing(row);
    const extra=research.get(key(row));
    if (extra && extra[6]>=row[6]) person.subjects.push(...listing(extra).subjects);
    const assessed=assessListing(person);

    if(assessed.confirmed && assessed.subjects.length<person.subjects.length){
      // Keep additional biography text out of the program evidence.
      assessed.supplemental=person.subjects.filter(pair=>!assessed.subjects.includes(pair));
    }
    yield assessed;
  }
  if (!country || country==='US') for(const person of usCatalog()) yield assessListing(person);
  for (const row of profiles) {
    if (!identityIssue(row[0]) && (!country || row[2]===country) && !roster.has(key(row))) yield assessListing(listing(row));
  }
}

// Suppress duplicate appointments without assigning one source's role or
// eligibility to a different source. Preserve independently verified records.
const existing=new Set<string>();
const packed=process.env.COMPILE_CAMPUS!=='1' && process.env.WIDE_PREVIEW!=='1';
if(!packed && (wideFaculty.size||sweepFaculty.size)){
  for(const row of baseFaculty('US'))if(!row.grant)existing.add(campusPerson(row.name,row.institution));
  for(const row of departmentEvidence())existing.add(campusPerson(row.name,row.institution));
}
const additions=[...wideFaculty].filter(([key])=>!existing.has(key)).map(([,row])=>row);
// Suppress spelling variants without transferring an appointment or eligibility.
if(packed)additions.push(...sweepFaculty.values());
else if(sweepFaculty.size){
  const variants=new Map<string,string[]>();
  function register(id:string){
    const cut=id.lastIndexOf('|'), name=id.slice(cut+1), parts=name.split(' ');
    const family=id.slice(0,cut+1)+parts[0]+' '+parts.at(-1);
    const names=variants.get(family)??[];
    if(names.some(n=>n===name||nameVariant(n,name)||nameVariant(name,n)))return false;
    names.push(name);
    variants.set(family,names);
    return true;
  }
  for(const id of existing)register(id);
  for(const id of wideFaculty.keys())register(id);
  for(const [id,row] of sweepFaculty)if(!existing.has(id)&&register(id))additions.push(row);
}
export function* faculty(country?:string){
  for(const row of outsideFaculty)if(!country||country===row.country)yield row;
  const covered=new Set(Array.from(departmentEvidence(),p=>campusIdentity(p.name,p.institution)));
  if(!country||country==='US')for(const row of [...additions,...atlasRows]){
    covered.add(campusIdentity(row.name,row.institution));
    yield row;
  }
  for(const p of baseFaculty(country)){
    if(p.grant && covered.has(campusIdentity(p.name,p.institution)))continue;
    // Only refine a generic college label on the exact same roster, with
    // the same campus, name and no supervision claim.
    const detail=p.unit && !p.confirmed && !p.grant && wideFaculty.get(campusPerson(p.name,p.institution));
    const first=p.subjects[0];
    if(detail && detail.name===p.name && detail.unit===p.unit && first[1]===detail.subjects[0][1] &&
      /^(?:university faculty|faculty roster|arts (?:and|&) sciences|liberal arts and sciences|college of arts and sciences)$/i.test(first[0])){
      yield {...p,subjects:[detail.subjects[0],...p.subjects.slice(1)]};
    }else yield p;
  }
  if(!country||country==='US')yield* departmentEvidence();
}
