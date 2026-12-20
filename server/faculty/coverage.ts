import snapshot from './snapshot.json' with { type: 'json' };
import { rosters } from './rosters.js';
import type { Supervisor } from '../../src/lib/faculty-index.js';

type Evidence = Pick<Supervisor,'country'|'institution'|'role'|'confirmed'> & { acronym: string };
const institutions: Record<string, Evidence> = {
  Duke: { country:'US', institution:'Duke University', acronym:'Duke',
    role:'Full graduate faculty · eligible to direct dissertations', confirmed:true },
  UMD: { country:'US', institution:'University of Maryland, College Park', acronym:'UMD',
    role:'Full member · eligible to direct doctoral dissertations', confirmed:true },
  UBC: { country:'CA', institution:'University of British Columbia', acronym:'UBC',
    role:'Full supervisory privileges in a PhD program', confirmed:true },
  BU: { country:'GB', institution:'Bournemouth University', acronym:'BU',
    role:'University-listed PhD supervisor', confirmed:true },
  Sheffield: { country:'GB', institution:'University of Sheffield', acronym:'Sheffield',
    role:'Research supervisor listed in PhD search · confirm eligibility', confirmed:false },
  Exeter: { country:'GB', institution:'University of Exeter', acronym:'Exeter',
    role:'Potential PhD supervisor in management', confirmed:false },
  ANU: { country:'AU', institution:'Australian National University', acronym:'ANU',
    role:'PhD or MPhil supervisor · confirm degree', confirmed:false },
  UQ: { country:'AU', institution:'University of Queensland', acronym:'UQ',
    role:'General supervision · PhD eligibility unconfirmed', confirmed:false },
};

type Entry = Evidence & {name:string; checked:string; subjects:string[][]};
export function* faculty(country?: string): Generator<Entry> {
  for (const {people,source,...info} of rosters) {
    if (country && info.country !== country) continue;
    for (const [name, field] of Object.entries(people)) {
      yield {...info, confirmed:info.country==='US' || info.country==='AU', name, subjects:[[field,source]]};
    }
  }
  for (const [key,people] of Object.entries(snapshot.schools)) {
    if (!Object.hasOwn(institutions,key)) throw new Error('Unknown faculty source');
    if (country && institutions[key].country !== country) continue;
    for (const [name,subjects] of people) {
      if (typeof name !== 'string' || !Array.isArray(subjects)) throw new Error('Invalid faculty row');
      yield {...institutions[key], checked:snapshot.checked, name, subjects};
    }
  }
}
