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
  const reasons = match.assessment?.unassessed ? 'Add your own research interests in your Research brief to assess alignment.' :
    !professor.publications.length ? 'No papers loaded. Search publications or check the linked source to assess research fit.' :
    grounded ? describeResearch(reading,match.assessment?.recentDirect ?? 0) :
    'No direct topic match in the available papers. Check the researcher’s current work.';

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

// Describe only what the linked publication supports. Avoid inferring a lab agenda from one paper.
function describeResearch({publication:p,sharedTerms,sharedMethods}:Reading,recent:number) {
  const title=p.title.toLowerCase();
  const terms=sharedTerms.filter(t=>t.length>3).sort((a,b)=>b.length-a.length);
  const term=terms.find(t=>title.includes(t)) ?? terms[0];
  const subject=term || 'your topic';
  const lead=recent>=2 ? recent+' recent papers address '+subject+'.' :
    recent===0 ? 'Only older work overlaps your interests.' : 'One recent paper addresses '+subject+'.';
  // Quote a short, specific subject from the title. Never turn the paper's conclusion into a lab claim.
  const namedTask=p.title.match(/\b(?:[A-Z][a-z]+ ){1,3}(?:Task|Scale|Inventory|Test)\b/)?.[0];
  const technique=p.title.match(/\b(?:fMRI|EEG|SEEG|[A-Z]{2}-tDCS|MEG|PET|TMS|MRI)\b/)?.[0] ??
    sharedMethods.find(m=>title.includes(m.toLowerCase()));
  if (namedTask) return lead+' The linked study focuses on the '+namedTask+(technique?' and '+technique:'')+'.';
  const focus=title.match(/\b(?:decision[- ]making|learning|memory|attention|performance|behavior|behaviour|processing|responses?) (?:under|during|in|among|with|to) [^:.?!]{5,72}(?=[:.?!]|$)/)?.[0];
  if (focus) return lead+' The authors examine '+focus+'.';
  if (technique) return lead+' The research includes work with '+technique+'.';
  const sentence=p.abstract?.split(/(?<=[.!?])\s+/).find(t=>t.length>48 && t.length<158 &&
    /\b(examined|investigated|tested|explored|measured|assessed|analyzed|analysed)\b/i.test(t) &&
    terms.some(term=>t.toLowerCase().includes(term)) && !/https?:|copyright/i.test(t));
  return sentence ? lead+' From the abstract — “'+sentence.trim()+'”' : lead;
}
