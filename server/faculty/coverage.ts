import rows from './directory.json' with {type:'json'};
import { listing } from './directory.js';

// Directory browsing, exact lookup and discovery enrichment share one approved release.
export function* faculty(country?: string) {
  for (const row of rows) {
    if (!country || row[2] === country) yield listing(row);
  }
}
