import { affiliationLabel } from './appointments.js';
import { doctoral, relevance } from './relevance.js';
import type { Professor, Publication, StudentProfile } from '../types';
import { paperUrl, publicProfile, rankedReadings } from './decision-brief';
import { directoryEntry } from './opportunities';

export const stages = ['Exploring', 'Researching', 'Contacted', 'Applying', 'Submitted', 'Interviewed', 'Offer', 'Declined', 'Withdrawn'] as const;
export type Application = {
  stage: typeof stages[number];
  tags: string;
  notes: string;
  contacts?: string;
  followUp?: string;
  checks?: string[];
  next: string;
  deadline: string;
  program: string;
  documents: { name: string; done: boolean }[];
  papers: (Pick<Publication, 'id' | 'title' | 'year'> & { rationale: string; read: boolean })[];
};

export function application(p: Professor): Application {
  return p.application ?? { stage: 'Exploring', tags: '', notes: '', next: '', deadline: '', program: '',
    documents: ['Statement of purpose', 'CV', 'Transcripts', 'References'].map(name => ({ name, done: false })), papers: [] };
}

export function addPaper(p: Professor, paper: Publication, rationale: string): Application {
  const plan = application(p);
  if (plan.papers.some(item => item.id === paper.id)) return plan;
  return { ...plan, papers: [...plan.papers, { id: paper.id, title: paper.title, year: paper.year, rationale, read: false }] };
}

export function draft(p: Professor, profile: StudentProfile) {
  const reading = rankedReadings(p, profile).find(item => relevance(profile,item.publication).score >= 55 && paperUrl(item.publication.id));
  if (!reading) return '';
  return [
    'Dear ' + p.fullName + ',', '',
    'I am exploring doctoral research on ' + profile.researchInterests.trim().replace(/[.]+$/, '') + '.',
    'I came across “' + reading.publication.title + '” and would like to learn more about your current research.',
    'Are you considering new doctoral students for ' + ([profile.entryTerm, profile.entryYear].filter(Boolean).join(' ') || 'the next admissions cycle') + ', and which program should I review?',
    '', 'Thank you,', profile.name === 'Guest researcher' || profile.name === 'Example search' ? '[Your name]' : profile.name,
  ].join('\n');
}

export function grants(p: Professor) {
  if (p.claims?.some(c => c.conflict) || p.identityResolution?.possibleDuplicateIds?.length) return 'Identity needs review';
  return p.awardRecords?.flatMap(s => s.awards.map(a => [s.source.toUpperCase(), a.id, a.role, a.url].join(' '))).join('\n')
    || (p.fundingEvidence?.activeProjectCount ? 'NIH projects on file' : 'Unknown');
}

function fields(p: Professor) {
  const a = application(p);
  return {
    Researcher: p.fullName, ID: p.id, Institution: p.institution, Country: p.country || 'Unknown',
    'Affiliation evidence': affiliationLabel(p), 'Doctoral advisor': doctoral(p)?'Listed':'Unverified',
    Source: publicProfile(p)?.url || '', Retrieved: p.retrievedAt || '', Stage: a.stage, Tags: a.tags,
    Notes: a.notes, Contacts: a.contacts || '', 'Follow up': a.followUp || '', 'Verified by me': a.checks?.join(', ') || '', 'Next action': a.next, 'Personal deadline': a.deadline, 'Program link': a.program || directoryEntry(p)?.notice.url || '',
    Checklist: a.documents.map(d => (d.done ? '[x] ' : '[ ] ') + d.name).join('\n'),
    Reading: a.papers.map(item => [item.read ? 'Read' : 'Unread', item.title, item.year || 'Undated', paperUrl(item.id) || item.id, item.rationale].join(' · ')).join('\n'),
    'Award records (student funding unconfirmed)': grants(p),
  };
}

export function exportText(records: Professor[], csv: boolean) {
  const rows = records.map(fields);
  if (!rows.length) return '';
  if (!csv) return rows.map(row => Object.entries(row).map(([key, value]) => key + ' — ' + (value || '—')).join('\n')).join('\n\n────────────\n\n');
  const cell = (s: string) => '"' + (/^\s*[=+@-]|^[\t\n\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  return [Object.keys(rows[0]), ...rows.map(row => Object.values(row))].map(row => row.map(cell).join(',')).join('\r\n');
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: name.endsWith('.ics') ? 'text/calendar;charset=utf-8' : name.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
