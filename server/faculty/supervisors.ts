import { countries, pageSize, type FacultyPage } from '../../src/lib/faculty-index.js';
import { fold } from './index.js';
import { rosters } from './rosters.js';

const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const matches = (terms: string[], tokens: string[]) =>
  terms.every(term => tokens.some(word => word.startsWith(term)));

export function current(checked: string, now: number) {
  const age = now - Date.parse(checked);
  return age >= 0 && age < 180 * 86400000;
}

// Keep the directory separate from advisor fit scoring.
const index = rosters.flatMap(({people, acronym, ...source}) => {
  const school = words(source.institution + ' ' + acronym);
  return Object.entries(people).map(([name, field]) => ({
    person: { ...source, name, field },
    school, tokens: [...school, ...words(name + ' ' + field)],
  }));
});

export function supervisors(input: Record<string,unknown>, now = Date.now()): FacultyPage | undefined {
  const {country, query, institution = '', offset = 0, historical = false, doctoral = false} = input;
  if (typeof country !== 'string' || !Object.hasOwn(countries,country) ||
      typeof query !== 'string' || typeof institution !== 'string' || query.length + institution.length > 120 ||
      typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 ||
      historical !== false || typeof doctoral !== 'boolean') return;
  const main = words(query), school = words(institution);
  if (main.length + school.length > 10 || (!main.length && query.trim()) || (!school.length && institution.trim())) return;
  const pool = index.filter(({person}) => person.country === country && current(person.checked,now));
  const found = pool.filter(row => matches(main,row.tokens) && matches(school,row.school));
  return {
    records: found.slice(offset,offset+pageSize).map(row => row.person),
    more: found.length > offset + pageSize, profiles: pool.length, latest: pool.length,
    built: pool[0]?.person.checked ?? '',
  };
}
