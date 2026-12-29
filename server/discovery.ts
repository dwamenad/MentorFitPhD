import {identityIssue} from '../src/lib/faculty-identity.js';
import { appointment, reconcile, campusKey, personKey, memorial } from '../src/lib/appointments.js';
import { directoryMatch } from './faculty/supervisors.js';
import { relevance } from '../src/lib/relevance.js';
import { getCountryLabel, normalizePreferredCountries } from '../src/lib/countries.js';
import { buildIdentityResolution } from '../src/lib/identity-resolution.js';
import type { DiscoveryMeta, DiscoverySourceMeta, Professor, Publication, StudentProfile } from '../src/types.js';
import { readThroughCache } from './services/cache.js';
import { fetchSourcePreview, inferSourceTypeFromUrl } from './services/faculty-page.js';
import { guestSamples, buildDiscoveryQueries, type CandidateAuthor, type OpenAlexAuthor, type OpenAlexWork, fetchOpenAlexAuthor, fetchOpenAlexAuthorWorks, searchCandidateAuthors } from './services/openalex.js';
import { fetchOrcidRecord, getCurrentEmployment, getResearcherUrls, normalizeOrcid, type OrcidEmploymentSummary, type OrcidRecord } from './services/orcid.js';
import { fetchSemanticScholarAuthor, type SemanticScholarAuthor } from './services/semantic-scholar.js';
import { fetchNihFundingEvidence } from './services/nih-reporter.js';

const DISCOVERY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DISCOVERY_CACHE_NAMESPACE = 'discovery-v11-broad';
const DISCOVERY_ENRICHMENT_CONCURRENCY = 6;

type DiscoveryBuildResult = {
  professor: Professor;
  sourceSignals: {
    orcid: boolean;
    semanticScholar: boolean;
    facultyPageUrl: boolean;
    facultyPageFetched: boolean;
    nihFunding: boolean;
  };
};

const METHOD_PATTERNS: Array<{ method: Publication['methods'][number]; patterns: RegExp[] }> = [
  { method: 'fMRI', patterns: [/\bfmri\b/i, /functional magnetic resonance/i] },
  { method: 'EEG', patterns: [/\beeg\b/i, /electroencephal/i] },
  { method: 'TMS', patterns: [/\btms\b/i, /transcranial magnetic stimulation/i] },
  { method: 'Survey Methods', patterns: [/\bsurvey\b/i, /questionnaire/i, /\bself-report\b/i] },
  { method: 'Qualitative Interviews', patterns: [/\binterview/i, /\bqualitative\b/i] },
  { method: 'Computational Modeling', patterns: [/\bcomputational (?:model|simulat)/i, /reinforcement learning/i, /drift diffusion/i] },
  { method: 'Machine Learning', patterns: [/\bmachine learning\b/i, /\bdeep learning\b/i, /\bneural network/i] },
  { method: 'RCTs', patterns: [/\brandomi[sz]ed (?:controlled |clinical )?trial/i, /\brcts?\b/i] },
  { method: 'Field Experiments', patterns: [/\bfield experiment/i] },
  { method: 'Animal Models', patterns: [/\brat\b/i, /\bmouse\b/i, /\banimal model/i, /\bprimate\b/i] },
  { method: 'Neuroimaging', patterns: [/\bneuroimaging\b/i, /\bpet\b/i, /\bmri\b/i, /\bbrain imaging\b/i] },
  { method: 'Longitudinal Analysis', patterns: [/\blongitudinal\b/i, /\bpanel\b/i, /\bcohort\b/i] },
  { method: 'Social Network Analysis', patterns: [/\bsocial network analys/i, /\bsocial graph\b/i] },
];

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function compact<T>(values: Array<T | null | undefined | false> | undefined) {
  return (values ?? []).filter(Boolean) as T[];
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = { status: 'fulfilled', value: await worker(items[index]) };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()));
  return results;
}

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function buildTextPool(parts: Array<string | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function decodeAbstract(abstractInvertedIndex?: Record<string, number[]>) {
  if (!abstractInvertedIndex) {
    return undefined;
  }

  const pairs = Object.entries(abstractInvertedIndex)
    .flatMap(([word, positions]) => positions.map((position) => [position, word] as const))
    .sort((left, right) => left[0] - right[0]);

  return normalizeWhitespace(pairs.map(([, word]) => word).join(' ')) || undefined;
}

export function inferMethods(text: string) {
  return METHOD_PATTERNS
    .filter(({ patterns }) => patterns.some((pattern) => pattern.test(text)))
    .map(({ method }) => method);
}

import {indexFilters} from '../src/lib/index-filters.js';
function buildDiscoveryCacheKey(profile: StudentProfile) {
  return JSON.stringify({
    indexFilters:indexFilters(profile.indexFilters),
    doctoralOnly:profile.doctoralOnly===true,
    primaryTopic:profile.primaryTopic?.trim(),
    field: profile.field.trim().toLowerCase(),
    interests: profile.researchInterests.trim().toLowerCase(),
    interestTags: [...(profile.interestTags ?? [])].sort(),
    methods: [...profile.methods].sort(),
    preferredCountries: normalizePreferredCountries((profile as Partial<StudentProfile>).preferredCountries).sort(),
    careerGoal: profile.careerGoal,
  });
}

function pickBestProfileUrl(orcidRecord: OrcidRecord | null, semanticScholarAuthor: SemanticScholarAuthor | null) {
  const ranked = unique([
    ...getResearcherUrls(orcidRecord),
    semanticScholarAuthor?.homepage?.trim(),
  ].filter(Boolean) as string[]);

  return ranked.find((url) => !url.includes('scholar.google.com') && !url.includes('semanticscholar.org')) ?? null;
}

// Prefer one corroborated appointment over the order of publication affiliations.
// Do not guess a country when uncorroborated affiliations span countries.
export function resolveInstitution(author: OpenAlexAuthor) {
  const entries = author.last_known_institutions ?? [];
  const indexed = entries.filter(i => i.display_name && i.country_code &&
    directoryMatch(author.display_name ?? '', i.display_name, i.country_code.toUpperCase()));
  if (indexed.length === 1) return indexed[0];
  if (indexed.length > 1) return;
  if (new Set(entries.map(i => i.country_code?.toUpperCase()).filter(Boolean)).size > 1) return;
  return entries.find(i=>i.type==='education') ?? entries.find(i=>i.type==='healthcare') ?? entries[0];
}

function pickDepartment(author: OpenAlexAuthor, employment: OrcidEmploymentSummary | undefined) {
  if (employment?.['department-name']) {
    return employment['department-name'];
  }

  const primaryTopic = author.topics?.[0];
  return primaryTopic?.subfield?.display_name
    ?? primaryTopic?.field?.display_name
    ?? 'Interdisciplinary Research';
}

function buildMetricsHighlight(author: OpenAlexAuthor) {
  const worksCount = author.works_count ?? 0;
  const citedBy = author.cited_by_count ?? 0;
  const hIndex = author.summary_stats?.h_index;

  const parts = compact([
    worksCount > 0 ? `${worksCount} works indexed in OpenAlex` : null,
    citedBy > 0 ? `${citedBy.toLocaleString()} citations` : null,
    hIndex ? `h-index ${hIndex}` : null,
  ]);

  return parts.length > 0 ? parts.join(' • ') : null;
}

function buildTopicHighlight(author: OpenAlexAuthor) {
  const topics = compact(author.topics?.slice(0, 3).map((topic) => topic.display_name));
  return topics.length > 0 ? `Recent work clusters around ${topics.join(', ')}.` : null;
}

function buildEmploymentHighlight(employment: OrcidEmploymentSummary | undefined) {
  if (!employment?.organization?.name) {
    return null;
  }

  const role = employment['role-title'] ?? 'Researcher';
  const department = employment['department-name'];
  return department
    ? `${role} in ${department} at ${employment.organization.name}.`
    : `${role} at ${employment.organization.name}.`;
}

function buildSemanticScholarHighlight(semanticScholarAuthor: SemanticScholarAuthor | null) {
  if (!semanticScholarAuthor) {
    return null;
  }

  const parts = compact([
    semanticScholarAuthor.paperCount ? `${semanticScholarAuthor.paperCount} papers in Semantic Scholar` : null,
    semanticScholarAuthor.citationCount ? `${semanticScholarAuthor.citationCount.toLocaleString()} citations` : null,
    semanticScholarAuthor.hIndex ? `h-index ${semanticScholarAuthor.hIndex}` : null,
  ]);

  return parts.length > 0 ? parts.join(' • ') : null;
}

function buildKeywords(work: OpenAlexWork) {
  return unique([
    ...(work.keywords ?? []).map((keyword) => keyword.display_name).filter(Boolean) as string[],
    ...(work.topics ?? []).map((topic) => topic.display_name).filter(Boolean) as string[],
  ]).slice(0, 5);
}

function mapOpenAlexWorkToPublication(work: OpenAlexWork, professorName: string): Publication {
  const abstract = decodeAbstract(work.abstract_inverted_index);
  const keywords = buildKeywords(work);
  const methods = inferMethods(buildTextPool([work.display_name, abstract, keywords.join(' ')]));

  return {
    id: work.id,
    title: work.display_name ?? 'Untitled publication',
    abstract,
    year: work.publication_year ?? 0,
    venue: work.primary_location?.source?.display_name,
    keywords,
    methods,
    coauthors: unique(
      compact(
        work.authorships?.map((authorship) => authorship.author?.display_name).filter((name) => name && name !== professorName)
      )
    ).slice(0, 4),
  };
}

function buildSourceSummary(orcidRecord: OrcidRecord | null, semanticScholarAuthor: SemanticScholarAuthor | null, previewUrl: string | null, previewFetched: boolean) {
  const parts = ['OpenAlex author and works data'];

  if (orcidRecord) {
    parts.push('ORCID public record');
  }

  if (semanticScholarAuthor) {
    parts.push('Semantic Scholar author graph');
  }

  if (previewUrl) {
    parts.push(previewFetched ? 'faculty or lab page metadata' : 'faculty or lab page URL');
  }

  return `Discovered from ${parts.join(', ')}.`;
}

function buildBio(name: string, institution: string, department: string, author: OpenAlexAuthor, orcidRecord: OrcidRecord | null, previewDescription?: string) {
  const topics = compact(author.topics?.slice(0, 3).map((topic) => topic.display_name));
  const bioFromOrcid = orcidRecord?.person?.biography?.content?.trim();

  return normalizeWhitespace([
    `${name} · Last reported affiliation: ${institution}. Research area or department: ${department}.`,
    bioFromOrcid,
    topics.length > 0 ? `OpenAlex topics include ${topics.join(', ')}.` : '',
    previewDescription,
  ].filter(Boolean).join(' '));
}

export function matchesByline(author:OpenAlexAuthor, work:OpenAlexWork){
  const id=author.id.split('/').pop();
  const byline=work.authorships?.filter(a=>a.author?.id?.split('/').pop()===id);
  if(!id || byline?.length!==1)return false;
  const {author:credit,institutions}=byline[0];
  if(credit?.orcid && author.orcid && normalizeOrcid(credit.orcid)!==normalizeOrcid(author.orcid))return false;
  if(credit?.display_name && author.display_name && personKey(credit.display_name)!==personKey(author.display_name))return false;
  const campuses=[...(author.last_known_institutions??[]),...(author.affiliations??[])
    .filter(a=>!work.publication_year || a.years.includes(work.publication_year)).map(a=>a.institution)];
  const comparable=(institutions??[]).filter(i=>i.id || i.display_name);
  return !comparable.length || !campuses.length || comparable.some(i=>campuses.some(c=>
    i.id && c.id ? i.id===c.id : !!i.display_name && !!c.display_name && campusKey(i.display_name)===campusKey(c.display_name)));
}

export async function buildDiscoveredProfessor(candidate: CandidateAuthor, preferredCountries: string[], publicGuest = false, topicQuery='', sample?:{author:OpenAlexAuthor;recent:OpenAlexWork[];related:OpenAlexWork[]}): Promise<DiscoveryBuildResult | null> {
  const [author, recent,related] = sample ? [sample.author,sample.recent,sample.related] as const : await Promise.all([
    fetchOpenAlexAuthor(candidate.authorId),
    fetchOpenAlexAuthorWorks(candidate.authorId),
    topicQuery ? fetchOpenAlexAuthorWorks(candidate.authorId,topicQuery).catch(()=>[]) : [],
  ]);

  if (author.id.split('/').pop()?.toLowerCase() !== candidate.authorId.toLowerCase()) {
    throw new Error('Mismatched author record');
  }
  const works = [...new Map([...candidate.matchedWorks, ...related,...recent]
    .filter(work => matchesByline(author,work))
    .map(work => [work.id, work])).values()];
  if (works.length === 0) {
    return null;
  }

  if(identityIssue(author.display_name ?? candidate.displayName))return null;
  const orcidConflict = Boolean(author.orcid && candidate.orcid && normalizeOrcid(author.orcid) !== normalizeOrcid(candidate.orcid));
  const orcidId = orcidConflict ? undefined : normalizeOrcid(author.orcid ?? candidate.orcid);
  const orcidRecord = orcidId && !publicGuest ? await fetchOrcidRecord(orcidId) : null;
  const employment = getCurrentEmployment(orcidRecord);
  const affiliation = resolveInstitution(author);
  const institution = affiliation?.display_name ?? employment?.organization?.name ?? 'Affiliation not verified';
  const review = !orcidConflict && appointment(candidate.authorId,author.display_name ?? candidate.displayName,orcidId);
  const countryCode = (review && review.country) || affiliation?.country_code?.toUpperCase();

  if (preferredCountries.length > 0 && (!countryCode || !preferredCountries.includes(countryCode))) {
    return null;
  }

  const scholarHit = publicGuest ? null : await fetchSemanticScholarAuthor(author.display_name ?? candidate.displayName, institution);
  const semanticScholarAuthor = orcidId && normalizeOrcid(scholarHit?.externalIds?.ORCID) === orcidId ? scholarHit : null;
  const previewUrl = publicGuest ? null : pickBestProfileUrl(orcidRecord, semanticScholarAuthor);
  const preview = previewUrl ? await fetchSourcePreview(previewUrl) : null;
  const sourceType = preview?.sourceType ?? (previewUrl ? inferSourceTypeFromUrl(previewUrl) : (orcidId ? 'ORCID' : undefined));
  const department = pickDepartment(author, employment);

  const urls: Professor['urls'] = {
    orcid: orcidId ? `https://orcid.org/${orcidId}` : undefined,
    scholar: undefined,
    faculty: previewUrl && sourceType !== 'Lab Page' ? previewUrl : undefined,
    lab: previewUrl && sourceType === 'Lab Page' ? previewUrl : undefined,
  };

  const highlights = unique(
    compact([
      buildEmploymentHighlight(employment),
      buildMetricsHighlight(author),
      buildTopicHighlight(author),
      buildSemanticScholarHighlight(semanticScholarAuthor),
      preview?.description,
    ])
  ).slice(0, 3);

  const retrievedAt = author.retrievedAt ?? new Date().toISOString();

  const reportedRole = employment?.['role-title'];
  const conflict = Boolean(employment?.organization?.name && affiliation?.display_name &&
    campusKey(employment.organization.name) !== campusKey(affiliation.display_name));
  const claims: NonNullable<Professor['claims']> = [{
    label: 'Last known affiliation', value: institution, source: author.id, retrievedAt,
    extraction: affiliation?.display_name ? 'OpenAlex last known' : 'Unverified fallback',
    confidence: affiliation?.display_name ? 'medium' : 'low', conflict,
  }, ...works.map(work => ({
    label: 'Authorship', value: work.display_name ?? work.id, source: work.id, retrievedAt: work.retrievedAt ?? retrievedAt,
    extraction: 'OpenAlex author ID', confidence: 'high' as const, conflict: false,
  }))];
  const publications = works.map(work => mapOpenAlexWorkToPublication(work, author.display_name ?? candidate.displayName));
  publications.forEach((paper, index) => {
    if (paper.methods.length) claims.push({
      label: 'Possible methods', value: paper.methods.join(', '), source: paper.id,
      retrievedAt: works[index].retrievedAt ?? retrievedAt,
      extraction: 'Pattern in title, abstract or keywords', confidence: 'low', conflict: false,
    });
  });
  if (reportedRole && orcidId) claims.push({
    label: 'Reported role', value: reportedRole, source: 'https://orcid.org/' + orcidId,
    retrievedAt, extraction: 'ORCID employment without end date', confidence: 'medium', conflict,
  });
  const directory = !orcidConflict && !conflict && affiliation?.display_name && countryCode
    ? directoryMatch(author.display_name || '',affiliation.display_name,countryCode) : undefined;
  if (directory) claims.push({label:'University role',value:directory.role,source:directory.source,
    retrievedAt:directory.checked,extraction:'Normalized name and campus match',confidence:'medium',conflict:false});
  if (orcidId) claims.push({label:'ORCID',value:orcidId,source:author.id,retrievedAt,
    extraction:orcidRecord ? 'Public ORCID record retrieved' : 'Imported identifier only',confidence:orcidRecord?'medium':'low',conflict:false});
  const professor: Professor = {
      directory, claims, retrievedAt, reportedRole,
      institutionId: affiliation?.ror ?? affiliation?.id,
      aliases: author.display_name_alternatives?.slice(0, 8),
      affiliationHistory: author.affiliations?.slice().sort((a,b)=>
        Number(campusKey(b.institution.display_name ?? '')===campusKey(institution))-
        Number(campusKey(a.institution.display_name ?? '')===campusKey(institution))).slice(0, 8).map(item => ({
        institution: item.institution.display_name ?? 'Unknown', years: item.years ?? [],
      })),
      id: `openalex-${candidate.authorId.toLowerCase()}`,
      fullName: author.display_name ?? candidate.displayName,
      institution,
      department,
      country: getCountryLabel(countryCode),
      countryCode,
      profileOrigin: 'discovery',
      sourceType,
      sourceConfidence: clamp(
        0.56
          + (orcidRecord ? 0.12 : 0)
          + (semanticScholarAuthor ? 0.08 : 0)
          + (preview?.fetched ? 0.12 : 0)
          + (works.length >= 4 ? 0.06 : 0),
        0.45,
        0.96,
      ),
      sourceSummary: buildSourceSummary(orcidRecord, semanticScholarAuthor, previewUrl, preview?.fetched ?? false),
      sourceFetched: Boolean(orcidRecord || semanticScholarAuthor || preview?.fetched),
      highlights,
      urls,
      bio: buildBio(author.display_name ?? candidate.displayName, institution, department, author, orcidRecord, preview?.description),
      publications,
    };

  return {
    professor: reconcile({
      ...professor,
      identityResolution: buildIdentityResolution(professor, {
        warnings: compact([
          orcidConflict ? 'Conflicting ORCID identifiers. Verify this author before merging.' : null,
          conflict ? 'Employment and last-known affiliation differ.' : null,
        ]),
        matchedSources: compact([
          'openalex',
          orcidRecord ? 'orcid' : null,
          semanticScholarAuthor ? 'semantic_scholar' : null,
          previewUrl ? 'faculty_page' : null,
        ]),
        identifiers: {
          openAlexId: candidate.authorId,
          orcidId,
          semanticScholarId: semanticScholarAuthor?.authorId,
        },
        evidence: compact([
          `OpenAlex author id ${candidate.authorId} is the canonical record anchor.`,
          orcidRecord ? 'ORCID public record was fetched for identity enrichment.' : null,
          semanticScholarAuthor ? 'Semantic Scholar author record was fetched for identity enrichment.' : null,
          preview?.fetched ? 'Faculty, lab, or personal page metadata was readable.' : null,
          `Publication affiliation context · ${institution}. Check the dated appointment evidence.`,
        ]),
      }),
    }),
    sourceSignals: {
      orcid: Boolean(orcidRecord),
      semanticScholar: Boolean(semanticScholarAuthor),
      facultyPageUrl: Boolean(previewUrl),
      facultyPageFetched: Boolean(preview?.fetched),
      nihFunding: false,
    },
  };
}

function buildSourceMeta({
  totalResults,
  totalCandidates,
  builtResults,
}: {
  totalResults: number;
  totalCandidates: number;
  builtResults: DiscoveryBuildResult[];
}): DiscoveryMeta {
  const semanticScholarEnabled = Boolean(process.env.SEMANTIC_SCHOLAR_API_KEY);
  const orcidCount = builtResults.filter((result) => result.sourceSignals.orcid).length;
  const semanticScholarCount = builtResults.filter((result) => result.sourceSignals.semanticScholar).length;
  const facultyUrlCount = builtResults.filter((result) => result.sourceSignals.facultyPageUrl).length;
  const facultyFetchedCount = builtResults.filter((result) => result.sourceSignals.facultyPageFetched).length;
  const nihFundingCount = builtResults.filter((result) => result.sourceSignals.nihFunding).length;

  const sources: DiscoverySourceMeta[] = [
    {
      source: 'openAlex',
      status: totalResults > 0 ? 'success' : 'degraded',
      detail: totalResults > 0
        ? `Built ${totalResults} ranked profiles from ${totalCandidates} OpenAlex author candidates.`
        : 'OpenAlex returned no usable researcher candidates for this profile.',
    },
    {
      source: 'orcid',
      status: orcidCount === 0 ? 'degraded' : orcidCount === totalResults ? 'success' : 'degraded',
      detail: orcidCount > 0
        ? `ORCID enriched ${orcidCount}/${totalResults} discovered profiles.`
        : 'No public ORCID records were linked for the discovered profiles.',
    },
    {
      source: 'semanticScholar',
      status: !semanticScholarEnabled ? 'skipped' : semanticScholarCount === 0 ? 'degraded' : semanticScholarCount === totalResults ? 'success' : 'degraded',
      detail: !semanticScholarEnabled
        ? 'Semantic Scholar enrichment is disabled because no API key is configured.'
        : semanticScholarCount > 0
          ? `Semantic Scholar enriched ${semanticScholarCount}/${totalResults} discovered profiles.`
          : 'Semantic Scholar enrichment was unavailable or rate-limited for this run.',
    },
    {
      source: 'facultyPages',
      status: facultyFetchedCount === 0 ? (facultyUrlCount > 0 ? 'degraded' : 'skipped') : facultyFetchedCount === facultyUrlCount ? 'success' : 'degraded',
      detail: facultyFetchedCount > 0
        ? `Fetched readable faculty or lab page metadata for ${facultyFetchedCount}/${Math.max(facultyUrlCount, 1)} discovered profiles with public URLs.`
        : facultyUrlCount > 0
          ? 'Public faculty or lab URLs were found, but metadata fetches degraded during this run.'
          : 'No public faculty or lab pages were available from ORCID or Semantic Scholar links.',
    },
    {
      source: 'nihFunding',
      status: nihFundingCount === 0 ? 'skipped' : 'success',
      detail: nihFundingCount > 0
        ? `NIH funding evidence was matched for ${nihFundingCount}/${totalResults} researchers through the NIH RePORTER data model used by ScienceDex.`
        : 'No active NIH funding evidence was matched in this US-focused enrichment pass.',
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    candidateCount: totalCandidates,
    resultCount: totalResults,
    sources,
  };
}

export async function discoverAcademicProfessors(studentProfile: StudentProfile, { publicGuest = false, expanded = false } = {}) {
  const preferredCountries = normalizePreferredCountries((studentProfile as Partial<StudentProfile>).preferredCountries);

  return readThroughCache({
    namespace: publicGuest ? `${DISCOVERY_CACHE_NAMESPACE}-public` : DISCOVERY_CACHE_NAMESPACE,
    key: String(expanded) + buildDiscoveryCacheKey(studentProfile),
    ttlMs: DISCOVERY_CACHE_TTL_MS,
    loader: async () => {
      const search = await searchCandidateAuthors(studentProfile, expanded);
      const foundCandidates = search.candidates.filter(candidate=>{
        const row=appointment(candidate.authorId,candidate.displayName,candidate.orcid);
        return !row || !preferredCountries.length || preferredCountries.some(code=>code===row.country);
      }).map(candidate=>{
        const scores=candidate.matchedWorks.map(work=>relevance(studentProfile,mapOpenAlexWorkToPublication(work,candidate.displayName)).score);
        const topical=Math.max(0,...scores);
        const repeat=Math.min(4,scores.filter(score=>score>=55).length);
        const listing=candidate.countryHints.flatMap(code=>candidate.institutionHints.map(school=>
          directoryMatch(candidate.displayName,school,code))).find(Boolean);
        const eligible=listing?.confirmed;
        return {candidate,priority:topical + repeat*9 + (listing && topical>0 ? 30 : 0) + (eligible && topical>=55 ? (studentProfile.doctoralOnly ? 110 : 25) : 0)};
      }).sort((a,b)=>b.priority-a.priority).map(row=>row.candidate);
      const candidates = publicGuest ? foundCandidates.slice(0, expanded ? 48 : 30) : foundCandidates.slice(0,50);
      // Check for repeat publications among leading candidates, bounded per search.
      const topicQuery=buildDiscoveryQueries(studentProfile)[0] ?? '';
      const leaders=new Set(candidates.slice(0,expanded ? 20 : 12));
      const batch=publicGuest && candidates.length>1 ? await guestSamples(candidates,topicQuery,leaders.size) : undefined;
      const results = await mapWithConcurrency(
        candidates,
        DISCOVERY_ENRICHMENT_CONCURRENCY,
        (candidate) => buildDiscoveredProfessor(candidate, preferredCountries, publicGuest,leaders.has(candidate)?topicQuery:'',batch?.samples.get(candidate.authorId)),
      );
      const builtResults = results.flatMap((result) => (result.status === 'fulfilled' && result.value && !memorial(result.value.professor) ? [result.value] : []));
      const fundingEvidence = publicGuest ? new Map() : await fetchNihFundingEvidence(
        builtResults.map((result) => ({ id: result.professor.id, fullName: result.professor.fullName })),
      ).catch(() => new Map());
      const enrichedResults = builtResults.map((result) => {
        const evidence = fundingEvidence.get(result.professor.id);
        if (!evidence) {
          return result;
        }

        const professor: Professor = {
          ...result.professor,
          fundingEvidence: {
            source: 'nihReporter',
            attribution: 'ScienceDex methodology',
            ...evidence,
            caveat: 'Active NIH funding is a public research-capacity signal. It does not establish advising availability or mentorship quality.',
          },
          highlights: unique([
            ...(result.professor.highlights ?? []),
            `${evidence.activeProjectCount} active NIH project${evidence.activeProjectCount === 1 ? '' : 's'} (FY${evidence.mostRecentFiscalYear}).`,
          ]).slice(0, 3),
          sourceSummary: `${result.professor.sourceSummary} NIH funding evidence is based on the NIH RePORTER data model documented by ScienceDex.`,
        };

        return {
          ...result,
          professor: {
            ...professor,
            identityResolution: buildIdentityResolution(professor, {
              matchedSources: [...(result.professor.identityResolution?.matchedSources ?? []), 'nih_reporter'],
              evidence: [
                ...(result.professor.identityResolution?.evidence ?? []),
                `${evidence.activeProjectCount} active NIH project${evidence.activeProjectCount === 1 ? '' : 's'} matched through NIH RePORTER.`,
              ],
            }),
          },
          sourceSignals: { ...result.sourceSignals, nihFunding: true },
        };
      });
      const professors = enrichedResults.map((result) => result.professor);
      const discoveryMeta = buildSourceMeta({
        totalResults: professors.length,
        totalCandidates: candidates.length,
        builtResults: enrichedResults,
      });

      discoveryMeta.expanded = expanded;
      discoveryMeta.queryCount = search.queryCount;
      discoveryMeta.poolSize = foundCandidates.length;
      const partial = search.partial || !!batch?.partial || results.some((result) => result.status === 'rejected');
      if (partial && professors.length === 0) throw new Error('Discovery sources did not return usable researcher records.');
      if (!partial) discoveryMeta.sources[0].status = 'success';
      if (publicGuest) {
        const primary = discoveryMeta.sources[0];
        discoveryMeta.sources = [{
          ...primary,
          status: partial ? 'degraded' : 'success',
          detail: partial ? 'Some OpenAlex researcher records did not load.' : 'OpenAlex authors checked against current university directory records.',
        }];
      }
      return { professors, discoveryMeta, partial };
    },
    shouldCache: (value) => !value.partial && value.professors.length > 0,
  });
}
