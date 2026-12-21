import { relevance as scorePaper } from './relevance.js';
import type { MatchResult, Professor, Publication, StudentProfile } from '../types.js';

const normal = (text: string) => text.trim().toLowerCase();

type Reading = { score:number; publication: Publication; url?: string; sharedTerms: string[]; sharedMethods: string[] };

export function paperUrl(id: string) {
  if (/^https:\/\/openalex\.org\/W\d+$/i.test(id)) return id;
  if (/^https:\/\/doi\.org\/10\.\d{4,9}\/[^\s]+$/i.test(id)) return id;
  return undefined;
}

export function publicProfile(professor: Professor) {
  for (const [label, value] of [
    ['Faculty profile', professor.urls.faculty],
    ['Personal website', professor.urls.personal],
    ['Lab website', professor.urls.lab],
    ['ORCID profile', professor.urls.orcid],
    ['Google Scholar profile', professor.urls.scholar],
  ] as const) {
    try {
      const url = new URL(value ?? '');
      if (url.protocol === 'https:' && !url.username && !url.password) return { label, url: url.href };
    } catch { /* no usable link */ }
  }
  const id = professor.identityResolution?.identifiers.openAlexId;
  return id && /^A\d+$/i.test(id) ? { label: 'OpenAlex researcher record', url: `https://openalex.org/${id}` } : undefined;
}

function readingsFor(professor: Professor, profile: StudentProfile) {
  const methods = new Set(profile.methods.map(normal));
  const papers: Reading[] = professor.publications.map(publication => {
    const {score,shared}=scorePaper(profile,publication);
    return {
    publication,
    url: paperUrl(publication.id),
    score, sharedTerms:shared,
    sharedMethods: publication.methods.filter(method => methods.has(normal(method))),
    };
  });
  const relevance = (p: Reading) => p.score;
  papers.sort((a, b) => relevance(b) - relevance(a) || b.publication.year - a.publication.year || a.publication.title.localeCompare(b.publication.title));
  return { papers, relevance };
}

export function rankedReadings(professor: Professor, profile: StudentProfile) {
  return readingsFor(professor, profile).papers;
}

export function buildDecisionBrief(professor: Professor, match: MatchResult, profile: StudentProfile) {
  const { papers, relevance } = readingsFor(professor, profile);
  const reading = papers[0];
  const profileSource = publicProfile(professor);
  const grounded = reading && relevance(reading) >= 55;
  const reasons = grounded ? [
    reading.sharedTerms.length ? `Shared topics in the paper record: ${reading.sharedTerms.slice(0, 3).join(', ')}.` : '',
    reading.sharedMethods.length ? `Possible method overlap: ${reading.sharedMethods.slice(0, 2).join(', ')}.` : '',
  ].filter(Boolean).join(' ') : 'The available papers do not establish a current topic match. Check the lab’s current research before shortlisting.';

  return {
    reasons,
    reading: grounded ? reading : undefined,
    profileSource,
    nextQuestion: grounded ? `How could a doctoral student extend your work on “${reading.publication.title}” in your current projects?` : reading?.sharedMethods.length
      ? `Are doctoral students using ${reading.sharedMethods[0]} on current projects in this lab?`
      : reading?.sharedTerms.length
        ? 'Are doctoral students still working on the questions in this paper, or has the lab changed direction?'
        : 'Which current projects would be a fit for a new doctoral student with my interests?',
  };
}
