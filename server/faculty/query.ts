import { supervisors } from './supervisors.js';
import { hasBrazilIndex, hasFacultyIndex, indexFile } from './location.js';
import { parseSearch, search } from './index.js';

export async function queryFaculty(input: unknown) {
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
