import {candidates} from '../faculty/candidates.js';
import {equivalentTopics} from '../../src/lib/topic-concepts.js';
import {campusKey,personKey} from '../../src/lib/appointments.js';
import {identityIssue} from '../../src/lib/faculty-identity.js';
import {matchesIndexFilters} from '../../src/lib/index-filters.js';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {doctoral,relevance} from '../../src/lib/relevance.js';
import {memorial} from '../../src/lib/appointments.js';
import type {Professor,StudentProfile} from '../../src/types.js';

export const dataRoot=process.env.MENTORFIT_DATA_ROOT?.trim() || join(process.cwd(),'.data','mentorfit');
export const paperPath=join(dataRoot,'publication-index.json.gz');
export type IndexedAuthor={expires:number;professor:Professor};

export function rankIndexed(records:IndexedAuthor[],profile:StudentProfile,now=Date.now()){
  return records.flatMap(({expires,professor:p})=>{
    if(identityIssue(p.fullName,undefined,p.institution)||!matchesIndexFilters(p,profile.indexFilters) || !(expires>now) || memorial(p) || (profile.doctoralOnly && !doctoral(p))) return [];
    if(profile.preferredCountries.length && !profile.preferredCountries.some(code=>code===p.countryCode))return [];
    const identity=p.identityResolution;
    const id=identity?.identifiers.openAlexId?.split('/').pop();
    if(identity?.possibleDuplicateIds?.length || p.claims?.some(c=>c.conflict) ||
      identity?.warnings?.some(w=>w.includes('Conflicting ORCID')) ||
      (id && p.id.startsWith('openalex-') && p.id.toLowerCase()!=='openalex-'+id.toLowerCase()))return [];
    if(p.affiliationHistory?.length && !p.affiliationHistory.some(a=>campusKey(a.institution)===campusKey(p.institution)))return [];
    const scores=p.publications.map(work=>relevance(profile,work).score);
    const strong=scores.filter(score=>score>=55);
    if(!strong.length)return [];
    return [{p,score:Math.max(...strong)+Math.min(4,strong.length)*9}];
  }).sort((a,b)=>b.score-a.score).slice(0,30).map(row=>row.p);
}

// When the detailed author cache expires, retain only literal title evidence
// from the independently dated US bylines. No inferred appointment or role.
export function titleFallback(profile:StudentProfile, now=Date.now()) {
  const query=personKey(profile.researchInterests);
  if(query.length<3 || profile.doctoralOnly ||
    (profile.preferredCountries.length && !profile.preferredCountries.includes('US')))return [];
  const direct=equivalentTopics(query);
  return candidates({filters:profile.indexFilters, now,
    topic:{direct,related:[],field:profile.field,titleOnly:true}})
    .slice(0,30).map(row=>row.candidate!);
}

export async function cachedPublications(profile:StudentProfile) {
  const file=process.env.VERCEL==='1' ? join(process.cwd(),'server/faculty/us-publications.json.gz') : paperPath;
  try{
    const snapshot=JSON.parse(gunzipSync(await readFile(file)).toString('utf8'));
    if(snapshot.version===1){
      const matches=rankIndexed(snapshot.records,profile);
      if(matches.length)return matches;
    }
  }catch{ /* The detailed cache is optional. */ }
  return titleFallback(profile);
}
