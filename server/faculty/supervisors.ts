import { campusKey, personKey } from '../../src/lib/appointments.js';
import { hasFacultyIndex } from './location.js';
import schools from './us-schools.json' with { type: 'json' };
import { countries, pageSize, type FacultyPage } from '../../src/lib/faculty-index.js';
import { fold } from './index.js';
import { faculty } from './coverage.js';

const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const matches = (terms: string[], tokens: string[]) =>
  terms.every(term => tokens.some(word => word.startsWith(term)));

function current(reviewed: number, now: number, expiry?:string) {
  const age = now - reviewed;
  return age >= 0 && age < 180 * 86400000 && (!expiry || now < Date.parse(expiry));
}

// Use the same reviewed roles for browsing and discovery.
function countryIndex(country: string) {
  return Array.from(faculty(country)).map(({subjects, acronym, ...person}) => {
    const school = words(person.institution + ' ' + acronym);
    const tokens = [...school, ...words(person.name)];
    const evidence = subjects.map(([field,source]) => ({field,source, terms:words(field)}));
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
  if (mode === 'schools') {
    const counts = new Map<string, {listed:number;eligible:number;leads:number}>();
    for (const {person,reviewed} of index) {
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
  const records: FacultyPage['records'] = [];
  let profiles = 0, total = 0, confirmed = 0, built = '';
  for (const {person, school:institutionWords, tokens, evidence, reviewed} of index) {
    if (person.grant && (!grants || doctoral)) continue;
    if ((unit && person.unit !== unit) || !current(reviewed,now,person.expiry)) continue;
    profiles++;
    if (person.confirmed) confirmed++;
    if (person.checked > built) built = person.checked;
    if ((doctoral && !person.confirmed) || !matches(school,institutionWords)) continue;
    // All unmatched terms must occur in the same program as the linked evidence.
    const remaining = main.filter(term => !tokens.some(word => word.startsWith(term)));
    const hit = evidence.find(item => matches(remaining,item.terms));
    if (!hit) continue;
    total++;
    if (total <= offset || records.length >= pageSize) continue;
    records.push({...person, field:hit.field, source:hit.source});
  }
  return { records, more:total > offset+pageSize, profiles, latest:profiles, built, total, confirmed };
}

export const canonical = (value:string) => words(value).join(' ');
const lookups = new Map<string,Map<string,ReturnType<typeof countryIndex>>>();
function directoryKey(name:string,institution:string) {
  return personKey(name)+'|'+campusKey(institution);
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
  if (matches.length!==1) return;
  const {person,evidence}=matches[0];
  const {field,source:url}=evidence.find(e=>e.source===source) ?? evidence[0];
  return {...person,field,source:url};
}
