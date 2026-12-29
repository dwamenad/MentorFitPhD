import {nameVariant} from '../../src/lib/faculty-identity.js';
import {indexFilters} from '../../src/lib/index-filters.js';
import { countries } from '../../src/lib/faculty-index.js';
import { personKey } from '../../src/lib/appointments.js';
import { supervisors, topicSupervisors } from './supervisors.js';
import { hasBrazilIndex, hasFacultyIndex, indexFile } from './location.js';
import { parseSearch, search } from './index.js';

export async function queryFaculty(input: unknown) {
  if (input && typeof input==='object' && 'mode' in input && input.mode==='topic') {
    const {query,discipline,selected}=input as Record<string,unknown>;
    if (typeof query!=='string' || !query.trim() || query.length>240 ||
      typeof discipline!=='string' || discipline.length>100 || !Array.isArray(selected) ||
      selected.length>Object.keys(countries).length || !selected.every(c=>typeof c==='string' && Object.hasOwn(countries,c)))
      return {status:400,body:{error:'Invalid topic or country selection.'}};
    if (!hasFacultyIndex()) return {status:503,body:{error:'Directory unavailable.'}};
    return {status:200,body:{records:topicSupervisors(query,discipline,selected)}};
  }
  if (input && typeof input==='object' && 'mode' in input && input.mode==='suggest') {
    const {query,country,offset=0,doctoral}=input as Record<string,unknown>;
    if (typeof query!=='string' || query.length>120 || typeof country!=='string' ||
      (country && !Object.hasOwn(countries,country)) || typeof offset!=='number' ||
      !Number.isSafeInteger(offset) || offset<0 || offset>10000) return {status:400,body:{error:'Invalid search'}};
    const term=personKey(query).replace(/^(department|school|college) of /,'');
    if (term.length<2 || term.split(' ').length>10) return {status:400,body:{error:'Use a shorter name or field'}};
    const filters=indexFilters((input as Record<string,unknown>).indexFilters);
    const pages=(country?[country]:Object.keys(countries)).map(code=>supervisors({includeAuthors:true,indexFilters:filters,country:code,query:term,offset,doctoral:doctoral===true}));
    const records=pages.flatMap(page=>page?.records ?? []).filter((row):row is import('../../src/lib/faculty-index.js').Supervisor=>'confirmed' in row && (!row.grant || !!filters?.projects));
    records.sort((a,b)=>Number(personKey(b.name)===term)-Number(personKey(a.name)===term) ||
      Number(nameVariant(term,personKey(b.name)))-Number(nameVariant(term,personKey(a.name))) ||
      Number(b.confirmed)-Number(a.confirmed));
    return {status:200,body:{records,more:pages.some(page=>page?.more),total:pages.reduce((n,v)=>n+(v?.total??0),0),
      profiles:pages.reduce((n,v)=>n+(v?.profiles??0),0),latest:0,built:''}};
  }
  if (input && typeof input === 'object' && 'country' in input && input.country !== 'BR') {
    const body = supervisors(input as Record<string,unknown>);
    if (!body) return { status:400, body:{ error:'Check the country and use up to ten search terms.' } };
    if (!hasFacultyIndex() || (!body.profiles && !('unit' in input))) return { status:503, body:{ error:'Supervisor roster unavailable.' } };
    return { status:200, body };
  }
  const params = parseSearch(input);
  if (!params) return { status:400, body:{ error:'Use at least one word with three letters and up to ten search terms.' } };
  if (hasBrazilIndex()) {
    try {
      const { DatabaseSync } = await import('node:sqlite');
      const db = new DatabaseSync(indexFile, { readOnly:true });
      try { return { status:200, body:search(db,params) }; }
      finally { db.close(); }
    } catch { /* Keep the other discovery routes available during rebuilds. */ }
  }
  return { status:503, body:{ error:'Faculty directory unavailable. Try the regular advisor search.' } };
}
