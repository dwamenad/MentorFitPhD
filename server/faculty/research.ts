import {identityIssue} from '../../src/lib/faculty-identity.js';
import {departmentMatch,disciplineLabels} from '../../src/lib/academic-fields.js';
import {topicCandidates} from './candidates.js';
import {relatedTopics} from '../../src/lib/topic-concepts.js';
import {compileFilters,indexFilters} from '../../src/lib/index-filters.js';
import { searchFocus } from '../../src/lib/search-focus.js';
import { conflictsWithDiscipline } from '../../src/lib/discipline.js';
import { concepts } from '../../src/lib/relevance.js';
import { terms } from '../../src/lib/research-intent.js';
import { campusKey, personKey } from '../../src/lib/appointments.js';
import type { Professor, StudentProfile } from '../../src/types.js';
import { faculty } from './coverage.js';
import { hasFacultyIndex } from './location.js';
import { canonical } from './supervisors.js';
import type { Supervisor } from '../../src/lib/faculty-index.js';
import { usProfiles, usProjects, projectProfile } from './us-index.js';
import { listing, type Listing } from './directory.js';
import type { DiscoveryMeta } from '../../src/types.js';

import descriptions from './profile-subjects.json' with {type:'json'};
import profiles from './research-profiles.json' with {type:'json'};
import { equivalentTopics, subtopics } from './topics.js';

// Distinguish individual research descriptions from bulk course catalog headings.
const reviewedProfiles = new Set([...profiles,...descriptions].map(r=>r[7]));
export function researchPhrases(query:string) {
  const focus=canonical(query);
  const variants=equivalentTopics(focus);
  const group=[...new Set(variants.flatMap(v=>concepts.find(g=>g.includes(v)) ?? [v]))];
  return {direct:[...new Set([...group,...group.flatMap(subtopics)])],related:group.flatMap(relatedTopics)};
}


// The shared tokenizer omits two-letter terms. Index standalone AI as a
// complete token, never as a substring of another word.
function indexTerms(text:string) {
  const tokens=terms(text);
  if (/\bai\b/.test(text)) tokens.push('ai');
  return tokens;
}

type Entry={row:Listing;field:string;source:string;label:string;expires:number};
const indexes=new Map<string,Map<string,Entry[]>>();
function postings(country:string) {
  const cached=indexes.get(country);
  if(cached) return cached;
  const map=new Map<string,Entry[]>();
  function add(row:Listing) {
    if(/emeritus|appointment requires confirmation/i.test(row.role) || identityIssue(row.name,row.profileUrl,row.institution))return;
    for(const [field,source,end] of row.subjects) {
      const label=' '+canonical(field)+' ';
      const expiry=end||row.expiry;
      const expires=Math.min(Date.parse(row.checked)+180*86400000,expiry?Date.parse(expiry):Infinity);
      const entry={row,field,source,label,expires};
      for(const token of indexTerms(label)){
        const list=map.get(token);
        if(list) list.push(entry);
        else map.set(token,[entry]);
      }
    }
  }
  for(const {supplemental,...row} of faculty(country)){
    add(row);
    if(supplemental) add({...row,confirmed:false,role:'Research profile',subjects:supplemental});
  }
  // A standalone profile never inherits eligibility from a similarly named roster entry.
  for(const description of descriptions) if(description[2]===country) add(listing(description));
  if(country==='US') {
    for(const row of usProfiles(true)) add(row);
    for(const row of usProjects()) add(row);
  }
  indexes.set(country,map);
  return map;
}

const ignore=new Set('people studying impact using effects based methods understanding interested investigate examine'.split(' '));
export function researchListings(profile:StudentProfile, expanded:boolean,
  inspectRanking?:(rows:ReadonlyArray<Supervisor & {unit?:string}>)=>void, page=0, hybrid=false) {
  if(!hasFacultyIndex()) throw Error('Directory disabled');
  const {topic:query,alternatives}=searchFocus(profile.primaryTopic || profile.researchInterests);
  const focus=canonical(query);
  const {direct,related}=researchPhrases(query);
  const publicationRelated=related.slice();
  // These broad fields can suggest a directory to explore. A single paper
  // mentioning them is insufficient evidence of neuroeconomics.
  if(direct.includes('neuroeconomics'))related.push('decision making','reinforcement learning');
  const disciplines=disciplineLabels(focus);
  // Department aliases are deliberately excluded from publication searches.
  const words=indexTerms(alternatives.length ? canonical(alternatives.join(' ')) : focus).filter(w=>!ignore.has(w));
  const facets=alternatives.map(part=>researchPhrases(part).direct);
  related.push(...facets.flat());
  if(!words.length) return [];
  const now=Date.now();
  const scope=profile.preferredCountries?.length?profile.preferredCountries:['US','GB','CA','AU','FR'];
  // Department names can provide related leads for narrow subfields.
  const parent=words.at(-1);
  if(words.length>1 && parent && /^(history|economics|engineering|chemistry|physics|biology|anthropology|philosophy|literature|mathematics|linguistics|psychology|sociology|geography|law|education|music|architecture)$/.test(parent)) related.push(parent);
  const tokens=indexTerms([...direct,...related,...disciplines].join(' '));
  const required=compileFilters(profile.indexFilters);
  const hits=new Map<string,{record:Supervisor & {unit?:string};score:number}>();
  const examined=new Set<Entry>();
  const authorsOnly=indexFilters(profile.indexFilters)?.evidence==='authors';
  for(const country of authorsOnly?[]:scope){
    const index=postings(country);
    for(const token of tokens) for(const entry of index.get(token)??[]) {
      if(examined.has(entry)) continue;
      examined.add(entry);
      const {row,label,source,field,expires}=entry;
      if(!(now<expires && now>=Date.parse(row.checked)) || (profile.doctoralOnly && !row.confirmed)) continue;
      if(required && !required(row.institution,field,row.grant))continue;
      const contains=(phrase:string)=>label.includes(' '+phrase+' ');
      const primary=!row.grant && disciplines.length>0 && departmentMatch(label,disciplines);
      const exact=primary || direct.some(contains) || (facets.length>1 && facets.every(group=>group.some(contains)) &&
        field.split(/[;,•]/).some(part=>{
          const text=' '+canonical(part)+' ';
          return facets.every(group=>group.some(phrase=>text.includes(' '+phrase+' ')));
        }));
      const shared=words.filter(contains).length;
      // Separate items in a list cannot jointly establish a direct topic.
      const complete=shared===words.length && (exact || field.split(/[;,•]/).some(part=>{
        const tokens=new Set(indexTerms(canonical(part)));
        return words.every(word=>tokens.has(word));
      }));
      if(!exact && !complete && !related.some(contains) && !(shared>=2 && shared>=words.length/2)) continue;
      if(conflictsWithDiscipline(focus,profile.field,label)) continue;
      // Within the direct tier prefer specific faculty research over a generic department.
      const surname=personKey(row.name).split(' ').at(-1) ?? '';
      const specific = !row.grant && exact && (reviewedProfiles.has(source) ||
        (surname.length>=4 && canonical(source).split(' ').includes(surname)));
      // A named research area or appointment with a specialization carries
      // more information than a bare department repeated across a roster.
      const detail=exact && !row.grant && !specific && /[;,]/.test(field) &&
        terms(field).filter(t=>!words.includes(t) && !/^(director|program|department|chair|professor|center|school|university|college|institute)$/.test(t)).length>=3;
      // For a discipline query, a dedicated appointment with an official
      // profile outranks a passing reference in another department's bio.
      const appointment=primary ? (row.profileUrl ? 36 : 12) : 0;
      // Reward corroborating subfields, not repetition of a query or an
      // unrelated supervisor credential. Penalize long mixed-topic tag lists.
      // A shared subtopic alone (e.g. social mobility) cannot establish
      // disciplinary specialization. Keep it eligible without the bonus.
      const explicitDiscipline=disciplines.some(contains);
      const depth=disciplines.length && !explicitDiscipline && focus!=='business'
        ? 0 : new Set(subtopics(focus).filter(contains)).size;
      const technical=/^(artificial intelligence|ai|machine learning)$/.test(focus);
      const method=technical && /\b(neural networks?|algorithms?|explainable|interpretable|adversarial|optimization|robustness|statistical learning|transformers?|reinforcement learning|trustworthy|generative models?)\b/.test(label);
      const specialization=exact && !row.grant ? Math.min(3,depth)*16 + (method?28:0)
        + (focus==='business' && depth?36:0) - (technical && field.split(/[,;]/).length>5 && !method ? 24:0)
        - (/teaching professor|lecturer|adjunct|instructor/i.test(row.role)?15:0) : 0;
      const score=specialization+appointment+(exact||complete?100:0)+(specific ? 18 : detail ? 14 : 0)+(row.grant?0:25)+(primary||contains(focus)?65:exact?55:complete?45:0)+
        (row.confirmed?5:0)+(primary?words.length:shared)*2+(profile.methods??[]).filter(m=>contains(canonical(m))).length;
      const key=JSON.stringify([row.country,row.unit || campusKey(row.institution),personKey(row.name)]);
      if((hits.get(key)?.score??-1)>=score) continue;
      const {subjects,acronym,...person}=row;
      hits.set(key,{score,record:{...person,topicStrength:specialization,field,source,connection:exact||complete?'topic':'field'}});
    }
  }
  const seen=new Map<string,number>();
  const ranked=[...hits.values()].sort((a,b)=>b.score-a.score || a.record.name.localeCompare(b.record.name))
    .map(hit=>{
      // Balance campuses across comparable direct matches, not just exact score ties.
      const k=hit.record.institution+'|'+(disciplines.length && hit.score>=180?'direct':hit.score);
      const round=seen.get(k)??0;
      seen.set(k,round+1);
      return {...hit,round};
    }).sort((a,b)=>{
      if(disciplines.length && Math.min(a.score,b.score)>=180)
        return a.round-b.round || b.score-a.score;
      return b.score-a.score || a.round-b.round;
    });
  // Candidate evidence has its own page budget and never displaces a listing.
  const authors=hybrid ? topicCandidates(profile,direct,publicationRelated) : [];
  inspectRanking?.([...ranked.map(hit=>hit.record),...authors]);
  const limit=expanded?150:40;
  // Preserve room for evidence from university rosters when awards dominate.
  const chosen=ranked.slice(0,limit);
  const facultyCount=chosen.filter(h=>!h.record.grant && !h.record.candidate).length;
  const extra=ranked.slice(limit).filter(h=>!h.record.grant && !h.record.candidate).slice(0,Math.max(0,limit/2-facultyCount));
  for(const item of extra) {
    const i=chosen.map(h=>h.record.grant).lastIndexOf(true);
    if(i>=0) chosen.splice(i,1,item);
  }
  // Keep reserved faculty on page one and return displaced leads exactly
  // once on subsequent pages. No extra requests to external services.
  let visible=chosen;
  if(expanded && page>0){
    const first=new Set(chosen);
    visible=ranked.filter(hit=>!first.has(hit)).slice((page-1)*limit,page*limit);
  }
  const authorLimit=publicationPageSize(expanded,ranked.length);
  const start=expanded?page*authorLimit:0;
  const publications=authors.slice(start,start+authorLimit).map(row=>row.candidate!);
  return visible.map(({record:row}):Professor=>({
    id:'roster-'+encodeURIComponent([row.name,row.institution].join('|')),fullName:row.name,
    institution:row.institution,department:row.grant?'':row.field,countryCode:row.country,directory:row,
    profileOrigin:'discovery',sourceType:row.grant?undefined:'Faculty Page',retrievedAt:row.checked,
    urls:{faculty:row.grant?projectProfile(row.unit,row.name,row.source,now):row.profileUrl ?? row.source},publications:[],
  })).concat(publications);
}

function publicationPageSize(expanded:boolean,listed:number) {
  if(!listed)return expanded?150:40;
  return expanded?40:10;
}

export function directoryDiscovery(profile:StudentProfile,expanded:boolean,page=0) {
  const directoryPage=expanded && Number.isSafeInteger(page) && page>=0 && page<=10000?page:0;
  let poolSize=0,publicationCount=0;
  const leads=researchListings(profile,expanded,rows=>{
    poolSize=rows.length;
    publicationCount=rows.filter(row=>row.candidate).length;
  },directoryPage,true);
  const directoryCount=poolSize-publicationCount;
  const resultPages=Math.max(1,Math.ceil(directoryCount/150),Math.ceil(publicationCount/publicationPageSize(true,directoryCount)));
  const discoveryMeta:DiscoveryMeta={resultPages,directoryCount,publicationCount,expanded,generatedAt:new Date().toISOString(),queryCount:0,
    directoryPage,poolSize,candidateCount:poolSize,resultCount:leads.length,sources:[
      {source:'facultyPages',status:'success',detail:'MentorFit directory and dated project records.'},
      {source:'openAlex',status:leads.some(p=>p.candidateEvidence)?'success':'skipped',detail:'OpenAlex titles, author records and semantic matches. Appointments unverified.'}
    ]};
  return {professors:[] as Professor[],leads,partial:false,discoveryMeta};
}
