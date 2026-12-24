import type { Supervisor } from '../../src/lib/faculty-index.js';

export const header = ['Name','Institution','Country','Field or project','Evidence','Listed role',
  'Checked','Source URL','Expires','Acronym','IPEDS ID'];
export const divider = ' ◆ ';
export type Listing = Omit<Supervisor,'source'|'field'> & {
  subjects: string[][]; unit?: string; acronym: string; expiry?: string;
};

// Only validated public fields from the reviewed snapshot belong in search responses.
export function listing(row: string[]): Listing {
  const [name,institution,country,fields,evidence,role,checked,links,expiry,acronym,unit] = row;
  const sources = links.split(divider);
  return {
    name, institution, country:country as Supervisor['country'], role, checked,
    confirmed:evidence === 'Doctoral evidence', grant:evidence === 'Grant lead',
    subjects: fields.split(divider).map((field,i) => [field,sources[i]]),
    expiry:expiry || undefined, acronym, unit:unit || undefined,
  };
}
