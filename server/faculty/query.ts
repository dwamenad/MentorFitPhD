import { hasFacultyIndex, indexFile } from './location.js';
import { parseSearch, search } from './index.js';

export async function queryFaculty(input: unknown) {
  const params = parseSearch(input);
  if (!params) return { status:400, body:{ error:'Use at least one word with three letters and up to ten search terms.' } };
  if (hasFacultyIndex()) {
    try {
      const { DatabaseSync } = await import('node:sqlite');
      const db = new DatabaseSync(indexFile, { readOnly:true });
      try { return { status:200, body:search(db,params) }; }
      finally { db.close(); }
    } catch { /* Keep the other discovery routes available during rebuilds. */ }
  }
  return { status:503, body:{ error:'Faculty directory unavailable. Try the regular advisor search.' } };
}
