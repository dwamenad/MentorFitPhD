import {identityIssue} from '../../src/lib/faculty-identity.js';
import rows from './directory.json' with {type:'json'};
import profiles from './research-profiles.json' with {type:'json'};
import { assessListing, listing } from './directory.js';
import { usCatalog } from './us-index.js';

// Keep reviewed research descriptions independent of the synced role snapshot.
// An additional source must never extend the lifetime of a doctoral role.
const key=(r:string[])=>JSON.stringify([r[0],r[1],r[2]]);
const research=new Map(profiles.map(row=>[key(row),row]));
const roster=new Set(rows.map(key));
const campusIdentity=(name:string,school:string)=>name.toLowerCase()+'|'+school;
const catalog=new Set(Array.from(usCatalog(),p=>campusIdentity(p.name,p.institution)));
export function* faculty(country?: string) {
  for (const row of rows) {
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
