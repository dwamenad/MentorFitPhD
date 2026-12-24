import { reviews } from '../../src/lib/appointments.js';
import discovery from './us-discovery.json' with { type:'json' };
import schools from './us-schools.json' with { type: 'json' };
import additions from './us-people.json' with { type: 'json' };
import snapshot from './snapshot.json' with { type: 'json' };
import { rosters } from './rosters.js';
import type { Supervisor } from '../../src/lib/faculty-index.js';

type Evidence = { unit?: string; expiry?: string; grant?: boolean } & Pick<Supervisor,'country'|'institution'|'role'|'confirmed'> & { acronym: string };
const institutions: Record<string, Evidence> = {
  Duke: { unit:'198419', country:'US', institution:'Duke University', acronym:'Duke',
    role:'Full graduate faculty · eligible to direct dissertations', confirmed:true },
  UMD: { unit:'163286', country:'US', institution:'University of Maryland, College Park', acronym:'UMD',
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

const schoolNames = new Map(schools.map(s => [s.id,s.name]));
const roles: Record<string,[string,string,boolean]> = {
  '218724':['CCU','Full graduate member · eligible to direct dissertations',true],
  '126775':['Mines','Full graduate faculty · eligible to advise doctoral research',true],
  '220862':['UofM','Full graduate faculty · eligible to chair doctoral committees',true],
  '220978':['MTSU','Full graduate faculty · doctoral chair approval unconfirmed',false],
};

const evidenceLabels: Record<string,string> = {
  advisor:'Listed PhD advisor',
  phd:'Listed PhD mentor for the fall 2027 cycle',
  consider:'Potential clinical psychology mentor · confirm availability',
  grad:'Listed graduate mentor · confirm degree and availability',
  chair:'Approved graduate committee chair · confirm doctoral program',
  faculty:'University faculty listing · PhD supervision unconfirmed',
  career:'NSF CAREER investigator · confirm appointment and supervision',
};

type Entry = Evidence & {name:string; checked:string; subjects:string[][]};
export function* sourceRosters(country?: string): Generator<Entry> {
  if (!country || country === 'US') {
    const reviewed = new Set<string>();
    for (const row of reviews) {
      if (row.country!=='US' || row.emeritus) continue;
      reviewed.add(row.unit+'|'+row.name);
      yield {unit:row.unit, country:'US', name:row.name, institution:row.institution,
        acronym:'', checked:row.checked, role:row.role, confirmed:row.doctoral,
        subjects:[[row.field,row.program ?? row.faculty]]};
    }
    // UC Davis Psychology Fall 2027 roster. Exclude future appointments.
    const areas = {
      'Biological Psychology':['Karen Bales','Eliza Bliss-Moreau','Andrew Fox','Brian Trainor','Brian Wiltgen'],
      'Developmental Psychology':['Amanda Guyer','Yuko Munakata','Luis Parra','Meagan Talbott'],
      'Perception, Cognition and Cognitive Neuroscience':['Kirsten Adam','Xiaomo Chen','Joy Geng','Andrew Yonelinas'],
      'Quantitative Psychology':['Philippe Rast','Jeff Schank'],
      'Social and Personality Psychology':['Emorie Beck','Paul Eastwick','Ariel Mosley','Jeff Sherman','Andrew Todd','Dulce Westberg'],
    };
    for (const [area,names] of Object.entries(areas)) for (const name of names) {
      reviewed.add('110644|'+name);
      yield {unit:'110644',country:'US',name,institution:'University of California, Davis',acronym:'UCD',
        checked:'2026-12-22',role:'Listed Fall 2027 Psychology PhD mentor',confirmed:true,
        subjects:[[area,'https://psychology.ucdavis.edu/graduate/how-to-apply']]};
    }
    for (const [unit,name,field,kind,source,expiry] of discovery) {
      if (kind==='career' && reviewed.has(unit+'|'+name)) continue;
      const institution = schoolNames.get(unit);
      if (!institution || !Object.hasOwn(evidenceLabels,kind)) throw new Error('Invalid directory evidence');
      yield {country:'US', unit, institution, acronym:'', name, checked:'2026-12-21', expiry,
        role:evidenceLabels[kind], confirmed:kind==='advisor'||kind==='phd', grant:kind==='career',
        subjects:[[field,source]]};
    }
    for (const {id,name,checked,expiry,source,field} of additions) {
      const [acronym,role,confirmed] = roles[id];
      const institution = schoolNames.get(id);
      if (!institution) throw new Error('Unknown IPEDS institution');
      yield {country:'US',unit:id,institution,acronym,name,checked,expiry,role,confirmed,subjects:[[field,source]]};
    }
  }
  for (const {people,source,...info} of rosters) {
    if (country && info.country !== country) continue;
    for (const [name, field] of Object.entries(people)) {
      yield {...info, unit:info.country==='US'?'238032':undefined, confirmed:info.country==='US' || info.country==='AU', name, subjects:[[field,source]]};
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
