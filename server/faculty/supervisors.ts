import {withResearch} from './campus-research.js';
import {nameVariant} from '../../src/lib/faculty-identity.js';
import {candidates} from './candidates.js';
import {compileFilters,indexFilters} from '../../src/lib/index-filters.js';
import { relatedField } from '../../src/lib/discipline.js';
import { terms } from '../../src/lib/research-intent.js';
import { campusKey, personKey } from '../../src/lib/appointments.js';
import { hasFacultyIndex } from './location.js';
import schools from './us-schools.json' with { type: 'json' };
import { countries, pageSize, type Supervisor, type FacultyPage } from '../../src/lib/faculty-index.js';
import { fold } from './index.js';
import { departmentListings, departmentEvidence, usProjects } from './us-index.js';
import { faculty,previousListings } from './coverage.js';

const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const matches = (terms: string[], tokens: string[]) =>
  terms.every(term => tokens.some(word => word.startsWith(term)));

function current(reviewed: number, now: number, expiry?:string) {
  const age = now - reviewed;
  return age >= 0 && age < 180 * 86400000 && (!expiry || now < Date.parse(expiry));
}

// Use the same reviewed roles for browsing and discovery.
function countryIndex(country: string, projects=false) {
  return Array.from(projects ? usProjects() : country==='US' ? [...faculty(country),...previousListings] : faculty(country)).map(({subjects, supplemental, acronym, ...person}) => {
    const school = words(person.institution + ' ' + acronym);
    const tokens = [...school, ...words(person.name)];
    const evidence = subjects.map(([field,source,end]) => ({field,source,end,terms:words(field)}));
    return {person, school, tokens, evidence, reviewed:Date.parse(person.checked)};
  }).sort((a,b) => Number(b.person.confirmed)-Number(a.person.confirmed) ||
    Number(Boolean(a.person.grant))-Number(Boolean(b.person.grant)) ||
    a.person.name.localeCompare(b.person.name,'en') || a.person.institution.localeCompare(b.person.institution,'en'));
}
const cache = new Map<string,ReturnType<typeof countryIndex>>();

const campuses = schools.map(s => ({
  school:s, location:words([s.name,s.city,s.state,s.id,s.host.split('.')[0]].join(' ')),
  subjects:s.fields.map(field=>words(field)),
}));
const ids = new Set(schools.map(s=>s.id));

export function supervisors(input: Record<string,unknown>, now = Date.now()): FacultyPage | undefined {
  const {country, grants=false, mode='people', unit, query, institution = '', offset = 0, historical = false, doctoral = false} = input;
  if (typeof country !== 'string' || !Object.hasOwn(countries,country) ||
      typeof query !== 'string' || typeof institution !== 'string' || query.length + institution.length > 120 ||
      typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 ||
      historical !== false || typeof doctoral !== 'boolean') return;
  if (typeof grants !== 'boolean' || (grants && country !== 'US')) return;
  if (mode !== 'people' && mode !== 'schools') return;
  if (mode === 'schools' && (country !== 'US' || unit !== undefined)) return;
  if (unit !== undefined && (country !== 'US' || typeof unit !== 'string' || !ids.has(unit))) return;
  const main = words(query), school = words(institution);
  if (main.length + school.length > 10 || (!main.length && query.trim()) || (!school.length && institution.trim())) return;
  const index = cache.get(country) ?? countryIndex(country);
  cache.set(country,index);
  const required=compileFilters(input.indexFilters);
  const authorsOnly=indexFilters(input.indexFilters)?.evidence==='authors';
  const projectsOnly=indexFilters(input.indexFilters)?.projects;
  const includeProjects=country==='US' && !doctoral && (mode==='schools'||grants||projectsOnly);
  if(includeProjects && !cache.has('projects')) {
    const known=new Set(index.map(({person:p})=>p.unit+'|'+personKey(p.name)));
    cache.set('projects',countryIndex('US',true).filter(({person:p})=>!known.has(p.unit+'|'+personKey(p.name))));
  }
  if(includeProjects && projectsOnly && !cache.has('awards'))cache.set('awards',countryIndex('US',true));
  const extra=includeProjects?cache.get('projects')!:[];
  const combined=projectsOnly?(includeProjects?cache.get('awards')!:[]):extra.length?index.concat(extra):index;
  if (mode === 'schools') {
    const counts = new Map<string, {listed:number;eligible:number;leads:number}>();
    for (const {person,reviewed,evidence} of combined) {
      if(person.grant && !evidence.some(e=>!e.end || Date.parse(e.end)>now)) continue;
      if (!person.unit || !current(reviewed,now,person.expiry)) continue;
      const group = counts.get(person.unit) ?? {listed:0,eligible:0,leads:0};
      if (person.grant) group.leads++;
      else group.listed++;
      if (person.confirmed) group.eligible++;
      counts.set(person.unit,group);
    }
    const found = [];
    for (const {school:campus,location,subjects} of campuses) {
      const {listed=0,eligible=0,leads=0} = counts.get(campus.id) ?? {};
      if ((doctoral && !eligible) || !matches(school,location)) continue;
      const position = subjects.findIndex(tokens=>matches(main,tokens));
      if (main.length && position < 0) continue;
      const fields = campus.fields.slice();
      if (position > 0) fields.unshift(...fields.splice(position,1));
      found.push({...campus,fields,listed,eligible,leads});
    }
    found.sort((a,b)=>b.eligible-a.eligible || b.listed-a.listed || b.leads-a.leads);
    return {records:found.slice(offset,offset+pageSize), more:found.length>offset+pageSize,
      profiles:schools.length, latest:schools.length, total:found.length, built:'2024'};
  }
  // Partition before pagination so a common surname cannot bury an exact
  // match. Cap both prefixes at the requested page boundary.
  const exact:Supervisor[]=[],variants:Supervisor[]=[],others:Supervisor[]=[];
  const nameQuery=main.join(' ');
  const queryKey=personKey(query);
  const middle=main.slice(1,-1);
  let profiles = 0, total = 0, confirmed = 0, built = '';
  for (const {person, school:institutionWords, tokens, evidence, reviewed} of combined) {
    if (person.grant && ((!grants && !projectsOnly) || doctoral)) continue;
    if ((unit && person.unit !== unit) || !current(reviewed,now,person.expiry)) continue;
    if(person.grant && !evidence.some(e=>!e.end || Date.parse(e.end)>now)) continue;
    profiles++;
    if (person.confirmed) confirmed++;
    if (person.checked > built) built = person.checked;
    if (authorsOnly || (doctoral && !person.confirmed) || !matches(school,institutionWords)) continue;
    // All unmatched terms must occur in the same program as the linked evidence.
    const remaining = main.filter(term => !tokens.some(word => word.startsWith(term)));
    const variant=main.length>=2 && (remaining.length===0 || remaining.every(t=>middle.includes(t))) &&
      nameVariant(queryKey,personKey(person.name));
    const hit = evidence.find(item => (!item.end || Date.parse(item.end)>now) && (variant || matches(remaining,item.terms)) && (!required || required(person.institution,item.field,person.grant)));
    if (!hit) continue;
    total++;
    const bucket=main.length>1 && words(person.name).join(' ')===nameQuery ? exact : variant ? variants : others;
    if(bucket.length<offset+pageSize)bucket.push({...person, field:hit.field, source:hit.source});
  }
  const authors:Supervisor[]=[];
  if((input.includeAuthors===true || authorsOnly) && country==='US' && !doctoral && !projectsOnly && main.length){
    for(const row of candidates({name:query,institution,unit:unit as string|undefined,filters:input.indexFilters,now})){
      total++;
      if(personKey(row.name)===personKey(query))exact.push(row);
      else authors.push(row);
    }
  }
  const records=exact.concat(variants,others,authors).slice(offset,offset+pageSize).map(row=>withResearch(row,now));
  return { records, more:total > offset+pageSize, profiles, latest:profiles, built, total, confirmed };
}

export const canonical = (value:string) => words(value).join(' ');
const lookups = new Map<string,Map<string,ReturnType<typeof countryIndex>>>();
function directoryKey(name:string,institution:string) {
  return personKey(name)+'|'+campusKey(institution);
}

// Match only an exact, unique official profile. Never guess from a URL slug.
let profilesByUrl:Map<string,Supervisor|null> | undefined;
export function profileByUrl(url:string,now=Date.now()) {
  if(!hasFacultyIndex())return;
  if(!profilesByUrl){
    profilesByUrl=new Map();
    for(const {subjects,acronym,...person} of [...departmentListings(),...departmentEvidence(),...departmentEvidence(true)]){
      if(!person.profileUrl)continue;
      const key=new URL(person.profileUrl).href;
      const [[field,source]]=subjects;
      const prior=profilesByUrl.get(key);
      if(prior && prior.name===person.name && prior.institution===person.institution)continue;
      profilesByUrl.set(key,profilesByUrl.has(key)?null:{...person,field,source});
    }
  }
  const row=profilesByUrl.get(url);
  if(row && current(Date.parse(row.checked),now))return withResearch(row,now);
}

export function directoryMatch(name:string, institution:string, country:string, source?:string) {
  if (!hasFacultyIndex() || !Object.hasOwn(countries,country) || !institution || words(name).length<2) return;
  let lookup=lookups.get(country);
  if (!lookup) {
    const index = cache.get(country) ?? countryIndex(country);
    cache.set(country,index);
    lookup=new Map();
    for (const row of index) {
      if (row.person.grant) continue;
      const key=directoryKey(row.person.name,row.person.institution);
      lookup.set(key,[...(lookup.get(key)??[]),row]);
    }
    lookups.set(country,lookup);
  }
  const matches=(lookup.get(directoryKey(name,institution))??[]).filter(({person,reviewed,evidence})=>
    current(reviewed,Date.now(),person.expiry) && (!source || evidence.some(e=>e.source===source)));
  // A department card has its own source and cannot borrow a doctoral role.
  if(!matches.length && source && country==='US'){
    const independent=[];
    for(const {subjects,acronym,...person} of departmentEvidence(true)){
      if(person.name!==name || person.institution!==institution || !current(Date.parse(person.checked),Date.now()))continue;
      const [[field,url]]=subjects;
      if(url===source)independent.push({...person,field,source});
    }
    if(independent.length===1)return withResearch(independent[0]);
  }
  if (matches.length!==1) return;
  const {person,evidence}=matches[0];
  const {field,source:url}=evidence.find(e=>e.source===source) ?? evidence[0];
  return withResearch({...person,field,source:url});
}

// Rank separate, source-linked supervision leads. Publication scores are never
// assigned to directory records on the strength of a department label.
export function topicSupervisors(query:string, discipline:string, selected:string[], now=Date.now()) {
  const topic=canonical(query);
  const field=canonical(discipline);
  const related=relatedField(topic);
  const meaningful=terms(topic).filter(word=>!generic.has(word));
  const phrases=meaningful.slice(1).map((word,i)=>meaningful[i]+' '+word)
    .filter(phrase=>topic.includes(phrase));
  const hits: {record:Supervisor;score:number}[]=[];
  const scope=selected.length ? [...new Set(selected)] : Object.keys(countries);
  for (const country of scope) {
    const index=cache.get(country) ?? countryIndex(country);
    cache.set(country,index);
    for(const {person,evidence,reviewed} of index) {
      if(!person.confirmed || person.grant || !current(reviewed,now,person.expiry)) continue;
      let best=0;
      let hit:Supervisor|undefined;
      for(const subject of evidence) {
        const label=subject.terms.join(' ');
        const overlap=meaningful.filter(word=>subject.terms.includes(word));
        const phrase=phrases.some(s=>(' '+label+' ').includes(' '+s+' '));
        const direct=phrase || overlap.some(term=>!ambiguous.has(term) &&
          !(term==='memory' && topic.includes('working memory') && label.includes('collective memory')));
        const exactField=field && field!=='any discipline' && (' '+label+' ').includes(' '+field+' ');
        const adjacent=related?.test(label);
        if(!direct && !adjacent && !exactField) continue;
        const score=(phrase?100:0)+(direct?40:0)+overlap.length*3+(exactField?4:0)+(adjacent?2:0);
        if(score<=best) continue;
        best=score;
        hit={...person,field:subject.field,source:subject.source,connection:direct?'topic':'field'};
      }
      if(hit) hits.push({record:hit,score:best});
    }
  }
  hits.sort((a,b)=>b.score-a.score || a.record.name.localeCompare(b.record.name,'en'));
  // Diversify institutions within each evidence tier.
  const used=new Set<string>();
  const first:Supervisor[]=[],rest:Supervisor[]=[];
  for(const {record} of hits) {
    (used.has(record.institution)?rest:first).push(record);
    used.add(record.institution);
  }
  return [...first,...rest].sort((a,b)=>Number(b.connection==='topic')-Number(a.connection==='topic')).slice(0,6);
}

const generic=new Set('what which does can want understand people effects effect impact role use studies based related using change science sciences data methods modeling modelling'.split(' '));
const ambiguous=new Set('collective working social decision making control neural learning networks network human health development processing model models'.split(' '));
