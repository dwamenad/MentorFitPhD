import {profileSimilarity} from './profile-similarity.js';
import {personalBonus,focusBonus,parentLabels,supportBonus,narrowerTopics} from './national-rank.js';
import {compactTopic} from './topic-forms.js';
import {campusResearch,withResearch} from './campus-research.js';
import {identityIssue} from '../../src/lib/faculty-identity.js';
import {departmentMatch,disciplineLabels} from '../../src/lib/academic-fields.js';
import {topicCandidates} from './candidates.js';
import {relatedTopics} from '../../src/lib/topic-concepts.js';
import {compileFilters,indexFilters} from '../../src/lib/index-filters.js';
import { searchFocus } from '../../src/lib/search-focus.js';
import { conflictsWithDiscipline } from '../../src/lib/discipline.js';
import { teachingTitle, concepts } from '../../src/lib/relevance.js';
import { terms } from '../../src/lib/research-intent.js';
import { campusKey, personKey } from '../../src/lib/appointments.js';
import type { Professor, StudentProfile } from '../../src/types.js';
import { faculty } from './coverage.js';
import { hasFacultyIndex } from './location.js';
import { canonical } from './supervisors.js';
import type { Supervisor } from '../../src/lib/faculty-index.js';
import { departmentEvidence, usProfiles, usProjects, projectProfile } from './us-index.js';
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
  const labels=new Map<string,{label:string;tokens:string[]}>();
  function add(row:Listing) {
    if(/emeritus|appointment requires confirmation/i.test(row.role) || identityIssue(row.name,row.profileUrl,row.institution))return;
    for(const [field,source,end] of row.subjects) {
      let parsed=labels.get(field);
      if(!parsed){
        const label=' '+canonical(field)+' ';
        parsed={label,tokens:indexTerms(label)};
        if(field.length<90)labels.set(field,parsed);
      }
      const {label,tokens}=parsed;
      const expiry=end||row.expiry;
      const expires=Math.min(Date.parse(row.checked)+180*86400000,expiry?Date.parse(expiry):Infinity);
      const entry={row,field,source,label,expires};
      for(const token of tokens){
        const list=map.get(token);
        if(list) list.push(entry);
        else map.set(token,[entry]);
      }
    }
  }
  const independent=country==='US'?[...usProfiles(true)]:[];
  const standAlone=new Set(independent.map(r=>JSON.stringify([r.unit,r.name,r.subjects[0][0]])));
  for(const {supplemental,...row} of faculty(country)){
    add(row);
    // Match one interest or paper at a time. Keep the original appointment
    // and its source separate from publication and biography evidence.
    const research=row.research ?? campusResearch(row);
    if(research){
      const until=new Date(Date.parse(research.checked)+180*86400000).toISOString();
      const end=row.expiry && row.expiry<until?row.expiry:until;
      const topics=[...research.interests,...research.publications.map(p=>p.title)];
      const subjects=topics.filter(t=>!standAlone.has(JSON.stringify([row.unit,row.name,t])) && !row.subjects.some(([field])=>field===t)).map(t=>{
        const link=research.identity;
        return [t,research.source,link?.added.includes(t) && link.expires<end ? link.expires : end];
      });
      if(subjects.length)add({...row,subjects,researchBase:row.subjects[0],
        profileUrl:row.research ? row.profileUrl : research.source,
        // Only the same official program row can document both facts.
        confirmed:row.confirmed && row.subjects[0][1]===research.source,
        role:row.confirmed && row.subjects[0][1]===research.source?row.role:'Research profile'});
    }
    if(supplemental) add({...row,confirmed:false,role:'Research profile',subjects:supplemental});
  }
  // A standalone profile never inherits eligibility from a similarly named roster entry.
  for(const description of descriptions) if(description[2]===country) add(listing(description));
  if(country==='US') {
    for(const row of independent) add(row);
    for(const row of departmentEvidence(true)) add(row);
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
  const publicationDirect=direct.slice();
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
  const filters=indexFilters(profile.indexFilters);
  const personal=
    process.env.PERSONAL_RANK_PREVIEW!=='0' && scope.length===1 && scope[0]==='US' &&
    !filters?.institution && !filters?.projects && !profile.doctoralOnly;
  const national=
    process.env.NATIONAL_RANK_PREVIEW!=='0' && scope.length===1 && scope[0]==='US' &&
    !filters?.institution && !filters?.projects && filters?.evidence!=='authors' && !disciplines.length;
  const parents=national?parentLabels(focus):[];
  if(national)direct.push(...narrowerTopics(focus));
  const signals=new Map<string,{interest:boolean;paper:boolean}>();
  const support=new Map<string,Set<string>>();
  const tokens=indexTerms([...direct,...related,...disciplines].join(' '));
  const required=compileFilters(profile.indexFilters);
  const hits=new Map<string,{record:Supervisor & {unit?:string};score:number}>();
  let similarity:ReturnType<typeof profileSimilarity>|undefined;
  const examined=new Set<Entry>();
  const authorsOnly=indexFilters(profile.indexFilters)?.evidence==='authors';
  for(const country of authorsOnly?[]:scope){
    const index=postings(country);
    for(const token of tokens) for(const entry of index.get(token)??[]) {
      if(examined.has(entry)) continue;
      examined.add(entry);
      const {row,label,source,field,expires}=entry;
      if(!(now<expires && now>=Date.parse(row.checked)) || (profile.doctoralOnly && !row.confirmed)) continue;
      if(required && !required(row.institution,row.researchBase?.[0]??field,row.grant))continue;
      const contains=(phrase:string)=>label.includes(' '+phrase+' ');
      const primary=!row.grant && disciplines.length>0 && departmentMatch(label,disciplines);
      const phrases=row.grant?publicationDirect:direct;
      const phrase=phrases.some(contains) && (!/[,;•]/.test(field) ||
        field.split(/[,;•]/).some(part=>{
          const text=' '+canonical(part)+' ';
          return phrases.some(p=>text.includes(' '+p+' '));
        }));
      const exact=primary || phrase || (facets.length>1 && facets.every(group=>group.some(contains)) &&
        field.split(/[;,•]/).some(part=>{
          const text=' '+canonical(part)+' ';
          return facets.every(group=>group.some(phrase=>text.includes(' '+phrase+' ')));
        }));
      const shared=words.filter(contains).length;
      // Separate items in a list cannot jointly establish a direct topic.
      const literal=shared===words.length && (exact || field.split(/[;,•]/).some(part=>{
        const tokens=new Set(indexTerms(canonical(part)));
        return words.every(word=>tokens.has(word));
      }));
      const complete=literal || (!exact && !row.grant && !facets.length && !disciplines.length &&
        shared>0 && shared>=words.length/2 && words.length>=2 &&
        compactTopic(words,field.split(/[;,•.!?]/).map(part=>canonical(part).split(' '))));
      const parentOnly=national && !row.grant && !row.researchBase && departmentMatch(label,parents);
      const vector=country==='US' && row.researchBase && shared && !facets.length && !profile.doctoralOnly
        ? (similarity??=profileSimilarity(focus))(row.institution,row.name,source) : 0;
      const semanticOnly=!exact && !complete && !related.some(contains) && !(shared>=2 && shared>=words.length/2);
      if(semanticOnly && !(expanded && vector>=.72 && words.length>=2 && shared>=words.length/2)) continue;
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
      // For a broad discipline prefer a documented department over a passing
      // mention. An opaque CMS slug should not demote an official listing.
      const evidence=primary && !personal?campusResearch(row,now):undefined;
      const appointment=primary ? 32 + (row.profileUrl?4:0) + (evidence?.interests.length?5:0)
        + (evidence?.publications.length?5:0) : 0;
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
      let score=specialization+appointment+(exact||complete?100:0)+(specific ? 18 : detail ? 14 : 0)+(row.grant?0:25)+(primary||contains(focus)?65:exact?55:complete?45:0)+
        (row.confirmed?5:0)+(primary?words.length:shared)*2+(profile.methods??[]).filter(m=>contains(canonical(m))).length;
      const key=JSON.stringify([row.country,row.unit || campusKey(row.institution),personKey(row.name)]);
      if(row.researchBase && teachingTitle(field,focus))score-=110;
      if(personal && row.researchBase && !row.grant && (phrase||literal) && !alternatives.length){
        const linked=row.research??campusResearch(row,now);
        if(linked && linked.source===source){
          const evidenceKey=JSON.stringify([key,source]);
          const signal=signals.get(evidenceKey)??{interest:false,paper:false};
          const interest=linked.interests.includes(field);
          const paper=linked.publications.some(p=>p.title===field);
          signal.interest ||= interest;
          signal.paper ||= paper;
          signals.set(evidenceKey,signal);
          score+=personalBonus(interest,paper);
        }
      }
      if(national && !row.grant){
        if(exact||complete){
          const subject=canonical(row.researchBase?.[0]??field);
          score+=focusBonus(label,focus,subject,parents);
          // Only corroborate evidence from the same verified profile URL.
          if(row.researchBase && row.profileUrl===source){
            const evidenceKey=JSON.stringify([key,source]);
            const items=support.get(evidenceKey)??new Set<string>();
            items.add(label);
            support.set(evidenceKey,items);
          }
        }else if(parentOnly){
          // Broad matches remain below genuine topical and related evidence.
          score=row.profileUrl?2:0;
        }else{
          score+=Math.min(18,shared*5)+(specific||row.researchBase?5:0);
        }
      }
      // Similarity only breaks close scores. Count independent recent titles,
      // never award count, citation volume or an unverified author identity.
      if(vector>0 && (exact||complete) && !teachingTitle(field,focus)){
        score+=Math.round(12*vector);
        const evidence=row.research??campusResearch(row,now);
        if(evidence?.source===source){
          const recent=new Set(evidence.publications.filter(p=>p.year>=new Date(now).getUTCFullYear()-5 &&
            !teachingTitle(p.title,focus) && (' '+canonical(p.title)+' ').includes(' '+focus+' ')).map(p=>canonical(p.title)));
          score+=Math.min(3,recent.size)*4;
        }
      }
      if(semanticOnly)score=Math.round(vector*14);
      if((hits.get(key)?.score??-1)>=score) continue;
      const {subjects,acronym,researchBase,...person}=row;
      const original=researchBase;
      hits.set(key,{score,record:{...person,...(semanticOnly?{semanticProfile:true}:{}),topicStrength:specialization,matchedResearch:original?field:undefined,field:original?.[0]??field,source:original?.[1]??source,connection:exact||complete?'topic':'field'}});
    }
  }
  for(const [key,hit] of hits){
    if(national && hit.record.matchedResearch && hit.record.connection==='topic')
      hit.score+=supportBonus(support.get(JSON.stringify([key,hit.record.profileUrl])));
    if(personal && hit.record.matchedResearch){
      const signal=signals.get(JSON.stringify([key,hit.record.research?.source??hit.record.profileUrl]));
      if(signal?.interest && signal.paper)hit.score+=16;
    }
  }
  const seen=new Map<string,number>();
  const ranked=[...hits.values()].sort((a,b)=>b.score-a.score || a.record.name.localeCompare(b.record.name))
    .map(hit=>{
      // Balance campuses across comparable direct matches, not just exact score ties.
      const k=hit.record.institution+'|'+(Math.floor(hit.score/6));
      const round=seen.get(k)??0;
      seen.set(k,round+1);
      return {...hit,round};
    }).sort((a,b)=>{
      if(Math.floor(a.score/6)===Math.floor(b.score/6))
        return a.round-b.round || b.score-a.score;
      return b.score-a.score || a.round-b.round;
    });
  // Candidate evidence has its own page budget and never displaces a listing.
  // Avoid displaying two cards for an identical byline and campus. No
  // identity merge or publication transfer. Author-only search stays intact.
  const byline=(r:Supervisor)=>personKey(r.name)+'|'+campusKey(r.institution);
  const listed=new Set(ranked.filter(h=>!h.record.grant).map(h=>byline(h.record)));
  const authors=hybrid ? topicCandidates(profile,publicationDirect,publicationRelated)
    .filter(author=>!listed.has(byline(author))) : [];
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
  return visible.map(({record})=>withResearch(record,now)).map((row,index):Professor=>({
    id:'roster-'+encodeURIComponent([row.name,row.institution].join('|')),fullName:row.name,
    institution:row.institution,department:row.grant?'':row.field,countryCode:row.country,directory:{...row,discoveryRank:page*limit+index+1},
    profileOrigin:'discovery',sourceType:row.grant?undefined:'Faculty Page',retrievedAt:row.checked,
    urls:{faculty:row.grant?projectProfile(row.unit,row.name,row.source,now):row.profileUrl ?? row.source},publications:row.research?.publications??[],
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
