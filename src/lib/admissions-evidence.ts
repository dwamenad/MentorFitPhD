import { fresh } from './appointments.js';
import type { Professor } from '../types.js';

export interface AdmissionRecord {
  id: string;
  advisor: string;
  institution: string;
  track: string;
  cycle: string;
  recruiting: 'listed' | 'not-recruiting';
  recruitingUrl: string;
  admissionsUrl: string;
  application: { kind: 'standard-deadline'; date: string } | { kind: 'closed' };
  checked: string;
  note?: string;
}
const temple = {
  institution: 'Temple University', track: 'Cognition and Neuroscience', cycle: 'Fall 2027',
  recruitingUrl: 'https://liberalarts.temple.edu/academics/departments-and-programs/psychology/graduate/cognition-and-neuroscience',
  admissionsUrl: 'https://liberalarts.temple.edu/academics/departments-and-programs/psychology/graduate/phd-program',
  application: { kind: 'standard-deadline', date: '2026-11-15' } as const, checked: 'Dec 19, 2026',
};
export const admissionRecords: readonly AdmissionRecord[] = [
  { ...temple, id: 'A5070030457', advisor: 'David V. Smith', recruiting: 'listed' },
  { ...temple, id: 'A5046289645', advisor: 'Ingrid Olson', recruiting: 'not-recruiting' },
  { id: 'A5072414238', advisor: 'Kevin LaBar', institution: 'Duke University',
    track: 'Cognition & the Brain', cycle: 'Fall 2027', recruiting: 'listed',
    recruitingUrl: 'https://psychandneuro.duke.edu/graduate/apply/admitting-faculty',
    admissionsUrl: 'https://psychandneuro.duke.edu/graduate/apply',
    application: { kind: 'standard-deadline', date: '2026-12-01' }, checked: 'Dec 19, 2026',
    note: 'Duke lists the advisor at the department level; its Cognition & the Brain faculty roster lists LaBar in this track.',
  },
  { id: 'A5021460267', advisor: 'J. Devin McAuley', institution: 'Michigan State University',
    track: 'Cognition & Cognitive Neuroscience', cycle: 'Fall 2027', recruiting: 'listed',
    recruitingUrl: 'https://psychology.msu.edu/academics/graduate/doctoral/faq',
    admissionsUrl: 'https://psychology.msu.edu/academics/graduate/doctoral/admission',
    application: { kind: 'closed' }, checked: 'Dec 19, 2026',
  },
];

export function getAdmissionRecord(professor: Pick<Professor, 'institution' | 'identityResolution' | 'claims' | 'fullName'>) {
  if (professor.claims?.some(c => c.conflict) || professor.identityResolution?.possibleDuplicateIds?.length) return;
  const id = /^(?:https:\/\/openalex\.org\/)?(A\d+)$/i.exec(professor.identityResolution?.identifiers.openAlexId ?? '')?.[1].toUpperCase();
  const institution = professor.institution.trim().toLowerCase();
  return admissionRecords.find(record => record.id === id && record.advisor === professor.fullName && record.institution.toLowerCase() === institution);
}

export function formatApplication(record: AdmissionRecord, today = new Date().toISOString().slice(0, 10)) {
  if (record.application.kind === 'closed') return { label: 'Applications closed', date: undefined };
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${record.application.date}T00:00:00Z`));
  return { label: today > record.application.date ? 'Standard deadline passed' : 'Standard deadline listed', date };
}

// A historical listing or a program deadline alone cannot establish an open lab.
export function recruitingStatus(record: AdmissionRecord | undefined, profile: Pick<import('../types.js').StudentProfile,'entryTerm'|'entryYear'>, now=Date.now()) {
  if (!record || !fresh(record.checked,now)) return 'Unknown';
  const [term,year]=record.cycle.split(' ');
  if ((profile.entryYear && String(profile.entryYear)!==year) ||
      (profile.entryTerm && profile.entryTerm.trim().toLowerCase()!==term.toLowerCase())) return 'Unknown';
  if (record.recruiting==='not-recruiting') return 'Closed';
  if (record.application.kind==='closed' || record.application.date<new Date(now).toISOString().slice(0,10)) return 'Unknown';
  return 'Open';
}
