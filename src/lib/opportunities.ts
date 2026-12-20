import type { Professor } from '../types';

export type Notice = {
  scope: 'lab' | 'program';
  cycle: string;
  status: 'open' | 'closed';
  checked: string;
  expires: string;
  url: string;
};

export function cycleStatus(notice: Notice | undefined, scope: Notice['scope'], cycle: string, today: string) {
  if (!notice || !cycle || notice.scope !== scope || notice.cycle !== cycle ||
      !notice.url.startsWith('https://') || !notice.checked || !notice.expires ||
      notice.checked > today || notice.expires < today) return 'unknown';
  return notice.status;
}

const sdn = 'https://www.hss.caltech.edu/graduate-studies/social-and-decision-neuroscience-phd-program';
const directory = [{
  id: 'A5103949769', institution: 'California Institute of Technology', name: 'Antonio Rangel',
  faculty: 'https://www.hss.caltech.edu/people/antonio-rangel',
  lab: 'https://www.rnl.caltech.edu/',
  program: 'Social and Decision Neuroscience PhD', roster: sdn + '/faculty',
  requirements: 'Research experience and interests, three recommendations and GRE scores. Recheck requirements before applying.',
  role: 'Professor of Neuroscience, Behavioral Biology, and Economics',
  notice: { scope: 'program', cycle: '2026–2027 academic year', status: 'closed',
    checked: '2026-12-20', expires: '2027-06-30', url: sdn + '/admissions' } satisfies Notice,
}];

// Reviewed directory data never participates in retrieval or scoring.
export function directoryEntry(p: Professor) {
  if (p.claims?.some(c => c.conflict) || p.identityResolution?.possibleDuplicateIds?.length) return;
  return directory.find(entry => entry.id === p.identityResolution?.identifiers.openAlexId &&
    entry.institution === p.institution && entry.name === p.fullName);
}
