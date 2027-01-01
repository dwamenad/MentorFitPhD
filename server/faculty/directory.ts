import {kingProfile,programFor} from '../../src/lib/program-evidence.js';
import type { Supervisor } from '../../src/lib/faculty-index.js';

export const header = ['Name','Institution','Country','Field or project','Evidence','Listed role',
  'Checked','Source URL','Expires','Acronym','IPEDS ID'];
export const divider = ' ◆ ';
export type Listing = Omit<Supervisor,'source'|'field'> & {
  researchBase?:string[]; supplemental?:string[][]; subjects: string[][]; unit?: string; acronym: string; expiry?: string;
};

// Only validated public fields from the reviewed snapshot belong in search responses.
export function listing(row: string[]): Listing {
  const [name,institution,country,fields,evidence,role,checked,links,expiry,acronym,unit] = row;
  const sources = links.split(divider);
  return {
    name, institution, country:country as Supervisor['country'], role, checked,
    confirmed:evidence === 'Doctoral evidence', grant:evidence === 'Grant lead',
    subjects: fields.split(divider).map((field,i) => [field,sources[i]]),
    expiry:expiry || undefined, acronym, unit:unit || undefined,
  };
}

export function assessListing(person:Listing):Listing {
  const {name,institution}=person;
  if(name==='Alan King' && institution==='University of North Dakota' && person.profileUrl===kingProfile){
    return {...person,confirmed:true,role:'Clinical Psychology PhD mentor · 2027–28',checked:'2026-12-29',
      expiry:'2027-06-27',subjects:[['Clinical Psychology',kingProfile]]};
  }
  if(!person.confirmed)return person;
  const programSources=person.subjects.filter(([field,source])=>programFor({...person,field,source}));
  if(programSources.length)return {...person,subjects:programSources};
  let role='Graduate listing · program eligibility unverified';
  if(name==='Scott McCalla' && institution==='University of Phoenix-Arizona')role='DM and DBA dissertation chair · PhD eligibility unverified';
  if(name==='Abdeslam Maghraoui' && institution==='Duke University')role='Emeritus · new supervision unverified';
  if(name==='Marcelo G. Simoes' && institution==='Colorado School of Mines')role='Current appointment requires confirmation';
  return {...person,confirmed:false,role};
}
