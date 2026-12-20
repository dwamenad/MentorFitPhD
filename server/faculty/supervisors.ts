import { countries, pageSize, type FacultyPage } from '../../src/lib/faculty-index.js';
import { fold } from './index.js';
import { faculty } from './coverage.js';

const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const matches = (terms: string[], tokens: string[]) =>
  terms.every(term => tokens.some(word => word.startsWith(term)));

function current(reviewed: number, now: number) {
  const age = now - reviewed;
  return age >= 0 && age < 180 * 86400000;
}

// Keep the directory separate from advisor fit scoring.
function countryIndex(country: string) {
  return Array.from(faculty(country)).map(({subjects, acronym, ...person}) => {
    const school = words(person.institution + ' ' + acronym);
    const tokens = [...school, ...words(person.name)];
    const evidence = subjects.map(([field,source]) => ({field,source, terms:words(field)}));
    return {person, school, tokens, evidence, reviewed:Date.parse(person.checked)};
  }).sort((a,b) => Number(b.person.confirmed)-Number(a.person.confirmed) ||
    a.person.name.localeCompare(b.person.name,'en') || a.person.institution.localeCompare(b.person.institution,'en'));
}
const cache = new Map<string,ReturnType<typeof countryIndex>>();

export function supervisors(input: Record<string,unknown>, now = Date.now()): FacultyPage | undefined {
  const {country, query, institution = '', offset = 0, historical = false, doctoral = false} = input;
  if (typeof country !== 'string' || !Object.hasOwn(countries,country) ||
      typeof query !== 'string' || typeof institution !== 'string' || query.length + institution.length > 120 ||
      typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 ||
      historical !== false || typeof doctoral !== 'boolean') return;
  const main = words(query), school = words(institution);
  if (main.length + school.length > 10 || (!main.length && query.trim()) || (!school.length && institution.trim())) return;
  const index = cache.get(country) ?? countryIndex(country);
  cache.set(country,index);
  const records: FacultyPage['records'] = [];
  let profiles = 0, total = 0, confirmed = 0, built = '';
  for (const {person, school:institutionWords, tokens, evidence, reviewed} of index) {
    if (!current(reviewed,now)) continue;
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
