import type { MatchResult, Professor, Publication, StudentProfile } from '../types.js';

const ignored = new Set(['about', 'and', 'are', 'for', 'from', 'have', 'how', 'into', 'more', 'people', 'research', 'study', 'that', 'the', 'their', 'these', 'this', 'use', 'using', 'want', 'what', 'when', 'with', 'work', 'would']);
const tokens = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/g).filter(word => word.length >= 3 && !ignored.has(word));
const normal = (text: string) => text.trim().toLowerCase();

type Reading = { publication: Publication; url?: string; sharedTerms: string[]; sharedMethods: string[] };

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
  const focus = new Set(tokens([...(profile.interestTags ?? []), profile.researchInterests].join(' ')));
  const methods = new Set(profile.methods.map(normal));
  const papers: Reading[] = professor.publications.map(publication => ({
    publication,
    url: paperUrl(publication.id),
    sharedTerms: [...new Set(tokens([publication.title, publication.abstract, ...publication.keywords].join(' ')))].filter(word => focus.has(word)),
    sharedMethods: publication.methods.filter(method => methods.has(normal(method))),
  }));
  const relevance = (p: Reading) => 2 * p.sharedMethods.length + p.sharedTerms.length;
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
  const grounded = reading && relevance(reading) > 0;
  const topicEvidence = match.scoreAudit.weightedInputs.find(value => value.dimension === 'topic')?.evidence[0];
  const reasons = grounded ? [
    reading.sharedTerms.length ? `Shared topics in the paper record: ${reading.sharedTerms.slice(0, 3).join(', ')}.` : '',
    reading.sharedMethods.length ? `Possible method overlap: ${reading.sharedMethods.slice(0, 2).join(', ')}.` : '',
  ].filter(Boolean).join(' ') : topicEvidence || 'No direct overlap was identified in the available paper records. Check the lab’s current research before shortlisting.';

  return {
    reasons,
    reading,
    profileSource,
    nextQuestion: reading?.sharedMethods.length
      ? `Are doctoral students using ${reading.sharedMethods[0]} on current projects in this lab?`
      : reading?.sharedTerms.length
        ? 'Are doctoral students still working on the questions in this paper, or has the lab changed direction?'
        : 'Which current projects would be a fit for a new doctoral student with my interests?',
  };
}
