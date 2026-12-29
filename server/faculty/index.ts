import {identityIssue} from '../../src/lib/faculty-identity.js';
import type { DatabaseSync } from 'node:sqlite';
import type { Appointment, FacultyRecord, DirectoryPage } from '../../src/lib/faculty-index.js';
import { latestYear, pageSize } from '../../src/lib/faculty-index.js';

const roles = new Map<string, Appointment['role']>([
  ['PERMANENTE','Permanent'], ['COLABORADOR','Collaborating'], ['VISITANTE','Visiting'],
]);

export function fold(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// Only the allowlisted fields below survive ingestion. CAPES IDs are used in
// memory for reconciliation, never persisted or returned to the browser.
export class Roster {
  people = new Map<string, FacultyRecord>();
  conflicts = new Set<string>();
  rejected = 0;

  add(row: Record<string,string>, year: number) {
    const id = row.ID_PESSOA?.trim();
    const name = row.NM_DOCENTE?.trim().replace(/\s+/g, ' ');
    const role = roles.get(row.DS_CATEGORIA_DOCENTE?.trim());
    const institution = row.NM_ENTIDADE_ENSINO?.trim();
    const program = row.NM_PROGRAMA_IES?.trim();
    if (String(year) !== row.AN_BASE || !/^\d+$/.test(id || '') || !role ||
        !institution || !program || !name?.includes(' ') || identityIssue(name) || /\d/.test(name) ||
        !row.NM_GRAU_PROGRAMA || !row.NM_AREA_CONHECIMENTO) {
      this.rejected++;
      return;
    }
    if (this.conflicts.has(id)) return;
    const previous = this.people.get(id);
    if (previous && fold(previous.name) !== fold(name)) {
      this.people.delete(id);
      this.conflicts.add(id);
      return;
    }
    if (previous && previous.year > year) return;
    const appointment: Appointment = {
      institution, program, role, field: row.NM_AREA_CONHECIMENTO.trim(),
      acronym: row.SG_ENTIDADE_ENSINO?.trim() || '',
      doctoral: row.NM_GRAU_PROGRAMA.includes('DOUTORADO'),
    };
    if (previous?.year === year) {
      if (!previous.appointments.some(a => JSON.stringify(a) === JSON.stringify(appointment))) {
        previous.appointments.push(appointment);
      }
    } else this.people.set(id, { name, year, appointments:[appointment] });
  }
}

export function populate(db: DatabaseSync, roster: Roster) {
  db.exec(`BEGIN;
    CREATE TABLE profile(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE summary(profiles INTEGER, latest INTEGER, built TEXT);
    CREATE VIRTUAL TABLE lookup USING fts5(person UNINDEXED, slot UNINDEXED, name, institution, subject, degree, cohort,
      tokenize='unicode61 remove_diacritics 2');`);
  const profile = db.prepare('INSERT INTO profile VALUES(?,?)');
  const index = db.prepare('INSERT INTO lookup VALUES(?,?,?,?,?,?,?)');
  let id = 0, latest = 0;
  const years: Record<number,number> = {};
  const sorted = [...roster.people.values()].sort((a,b) => fold(a.name).localeCompare(fold(b.name),'pt'));
  for (const record of sorted) {
    profile.run(++id, JSON.stringify(record));
    if (record.year === latestYear) latest++;
    years[record.year] = (years[record.year] || 0) + 1;
    for (const [slot,a] of record.appointments.entries()) {
      index.run(id, slot, record.name, a.institution + ' ' + a.acronym, a.field + ' ' + a.program,
        a.doctoral ? 'doctoral' : 'masters', String(record.year));
    }
  }
  db.prepare('INSERT INTO summary VALUES(?,?,?)').run(id, latest, new Date().toISOString());
  db.exec("INSERT INTO lookup(lookup) VALUES('optimize'); COMMIT;");
  return { profiles:id, latest, years, conflicts:roster.conflicts.size, rejected:roster.rejected };
}

export function parseSearch(body: unknown) {
  if (!body || typeof body !== 'object') return;
  const { query, institution = '', offset = 0, doctoral = false, historical = false } = body as Record<string,unknown>;
  if (typeof query !== 'string' || typeof institution !== 'string' || query.length + institution.length > 120 ||
      typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000 ||
      typeof doctoral !== 'boolean' || typeof historical !== 'boolean') return;
  const tokens = (s: string) => fold(s).match(/[\p{L}\p{N}]+/gu) ?? [];
  const main = tokens(query), school = tokens(institution);
  const all = [...main,...school];
  if (!all.some(s => s.length >= 3) || all.length > 10) return;
  const prefix = (s: string) => '"' + s + '"' + (s.length >= 3 ? '*' : '');
  const terms = [
    ...main.map(s => '{name institution subject} : ' + prefix(s)),
    ...school.map(s => 'institution : ' + prefix(s)),
  ];
  if (doctoral) terms.push('degree : doctoral');
  if (!historical) terms.push('cohort : ' + latestYear);
  return { expression: terms.join(' AND '), offset };
}

export function search(db: DatabaseSync, params: NonNullable<ReturnType<typeof parseSearch>>): DirectoryPage {
  // Require all filters to match one appointment. Page distinct people, not jobs.
  const matches = db.prepare(`SELECT data, slots FROM profile JOIN (
    SELECT person, group_concat(slot) AS slots FROM lookup WHERE lookup MATCH ?
    GROUP BY person ORDER BY person LIMIT ? OFFSET ?
  ) ON person=id ORDER BY id`).all(params.expression, pageSize+1, params.offset);
  const summary = db.prepare('SELECT * FROM summary').get()!;
  return {
    profiles:Number(summary.profiles), latest:Number(summary.latest), built:String(summary.built),
    more:matches.length > pageSize,
    records:matches.slice(0,pageSize).map(m => {
      const person: FacultyRecord = JSON.parse(String(m.data));
      const slots = new Set(String(m.slots).split(',').map(Number));
      return { ...person, appointments:person.appointments.filter((_,i) => slots.has(i)) };
    }).filter(p=>!identityIssue(p.name)),
  };
}
