import {identityIssue} from '../../src/lib/faculty-identity.js';
import { campusKey, personKey } from '../../src/lib/appointments.js';
import {compileFilters,indexFilters} from '../../src/lib/index-filters.js';
import { directoryMatch } from '../faculty/supervisors.js';
import { concepts } from '../../src/lib/relevance.js';
import { intent, terms } from '../../src/lib/research-intent.js';
import { ANY_DISCIPLINE } from '../../src/lib/profile-config.js';
import { isSupportedCountryCode, normalizePreferredCountries } from '../../src/lib/countries.js';
import type { StudentProfile } from '../../src/types.js';
import { readThroughCache } from './cache.js';
import { fetchJsonWithPolicy } from './http.js';

export type OpenAlexInstitution = {
  ror?: string;
  id?: string;
  display_name?: string;
  country_code?: string;
  type?: string;
};

type OpenAlexAuthorReference = {
  id?: string;
  display_name?: string;
  orcid?: string;
};

export type OpenAlexTopic = {
  display_name?: string;
  subfield?: {
    display_name?: string;
  };
  field?: {
    display_name?: string;
  };
};

export type OpenAlexKeyword = {
  display_name?: string;
};

type OpenAlexAuthorship = {
  author_position?: string;
  author?: OpenAlexAuthorReference;
  institutions?: OpenAlexInstitution[];
};

export type OpenAlexWork = {
  retrievedAt?: string;
  id: string;
  display_name?: string;
  relevance_score?: number;
  publication_year?: number;
  cited_by_count?: number;
  abstract_inverted_index?: Record<string, number[]>;
  authorships?: OpenAlexAuthorship[];
  primary_location?: {
    source?: {
      display_name?: string;
    };
  };
  keywords?: OpenAlexKeyword[];
  topics?: OpenAlexTopic[];
};

export type OpenAlexAuthor = {
  retrievedAt?: string;
  id: string;
  display_name?: string;
  orcid?: string;
  works_count?: number;
  cited_by_count?: number;
  summary_stats?: {
    h_index?: number;
  };
  display_name_alternatives?: string[];
  affiliations?: Array<{institution: OpenAlexInstitution; years: number[]}>;
  last_known_institutions?: OpenAlexInstitution[];
  topics?: OpenAlexTopic[];
};

type OpenAlexListResponse<T> = {
  results: T[];
};

export type CandidateAuthor = {
  authorId: string;
  matchedWorks: OpenAlexWork[];
  displayName: string;
  orcid?: string;
  institutionHints: string[];
  countryHints: string[];
  score: number;
};

const OPENALEX_API_BASE = 'https://api.openalex.org';
const OPENALEX_WORK_FILTER = 'is_paratext:false,has_abstract:true,type:article|book-chapter|preprint';
const OPENALEX_EMAIL = process.env.OPENALEX_EMAIL;

const MAX_DISCOVERY_QUERIES = 3;
const OPENALEX_WORKS_PER_QUERY = 100;
const MAX_DISCOVERY_CANDIDATES = 250;
const MAX_PUBLICATIONS_PER_PROFESSOR = 6;

const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const AUTHOR_TTL_MS = 72 * 60 * 60 * 1000;
const WORKS_TTL_MS = 48 * 60 * 60 * 1000;

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function compact<T>(values: Array<T | null | undefined | false>) {
  return values.filter(Boolean) as T[];
}

function extractOpenAlexId(value: string) {
  return value.replace(/^https?:\/\/openalex\.org\//, '');
}

function normalizeOrcid(value?: string) {
  return value?.replace(/^https?:\/\/orcid\.org\//, '').trim();
}

function isLikelyPersonName(value: string) {
  return !identityIssue(value);
}

function buildOpenAlexUrl(pathname: string, query?: Record<string, string | number | undefined>) {
  const url = new URL(`${OPENALEX_API_BASE}${pathname}`);

  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && `${value}`.length > 0) {
      url.searchParams.set(key, `${value}`);
    }
  });

  const apiKey = process.env.OPENALEX_API_KEY?.trim();
  if (apiKey) url.searchParams.set('api_key', apiKey);

  if (OPENALEX_EMAIL) {
    url.searchParams.set('mailto', OPENALEX_EMAIL);
  }

  return url.toString();
}

export function buildDiscoveryQueries(profile: StudentProfile, expanded = false) {
  const { topics, related, tags, methods } = intent(profile);
  const discipline = profile.field.toLowerCase() === ANY_DISCIPLINE.toLowerCase() ? [] : terms(profile.field);
  const priority=terms(profile.primaryTopic ?? '');
  const primary = priority.length ? priority : topics.slice(0, 4);
  const focus = ' '+primary.join(' ')+' ';
  const alternatives = concepts.filter(group=>group.some(term=>focus.includes(' '+term+' ')))
    .flatMap(group=>group.map(term=>terms(term)));
  const facets = [
    ...(tags.length ? [[...primary, ...tags.slice(0,6)]] : []),
    primary, [...topics.slice(0, 2), ...methods.slice(0, 3)],
    [...topics.slice(0, 2), ...discipline.slice(0, 2)],
    [...terms(related.join(' ')), ...tags], ...alternatives, topics.slice(3, 7), topics.slice(0, 2),
  ];
  return unique(facets.map(words => unique(words).join(' ').slice(0, 128)).filter(Boolean))
    .slice(0, expanded ? 5 : MAX_DISCOVERY_QUERIES);
}

export function diversify(candidates: CandidateAuthor[]) {
  const seen = new Map<string, number>();
  return candidates.sort((a, b) => b.score - a.score || a.authorId.localeCompare(b.authorId))
    .map(candidate => {
      const key = candidate.institutionHints[0] || candidate.authorId;
      const position = seen.get(key) ?? 0;
      seen.set(key, position + 1);
      return { candidate, round: Math.floor(position / 2) };
    }).sort((a, b) => a.round - b.round).slice(0, MAX_DISCOVERY_CANDIDATES).map(row => row.candidate);
}

async function searchWorks(query: string, region='', recent=false, titleOnly=false) {
  return readThroughCache({
    namespace: 'openalex-work-search-v3',
    key: query.toLowerCase()+"|"+region+"|"+recent+"|"+titleOnly,
    ttlMs: SEARCH_TTL_MS,
    loader: async () => {
      const response = await fetchJsonWithPolicy<OpenAlexListResponse<OpenAlexWork>>(
        buildOpenAlexUrl('/works', {
          ...(titleOnly ? {} : {search:query}),
          filter: OPENALEX_WORK_FILTER+(titleOnly ? ',title.search:'+query : '')+(region ? ',institutions.country_code:'+region : '')+
            (recent ? ',from_publication_date:'+(new Date().getFullYear()-5)+'-01-01' : ''),
          select:'id,display_name,publication_year,authorships,abstract_inverted_index,primary_location,keywords,topics,cited_by_count',
          'per-page': OPENALEX_WORKS_PER_QUERY,
        }), undefined, {retries:0,timeoutMs:8000},
      );

      const retrievedAt = new Date().toISOString();
      return response.results.map(work => ({ ...work, retrievedAt }));
    },
    // Large raw work lists can exhaust a warm function. The final result is cached separately.
    shouldCache: rows => rows.length > 0 && !process.env.VERCEL,
  });
}

export async function searchCandidateAuthors(profile: StudentProfile, expanded = false) {
  const candidates = new Map<string, CandidateAuthor>();
  const queries = buildDiscoveryQueries(profile, expanded);
  const preferredCountries = new Set(normalizePreferredCountries((profile as Partial<StudentProfile>).preferredCountries));

  const region=[...preferredCountries].sort().join('|');
  const requests=queries.map(query=>searchWorks(query,region));
  // Every discipline gets a second sample independent of all-time citation rank.
  for (const query of queries.slice(0,expanded ? 3 : 1)) requests.push(searchWorks(query,region,true));
  if(expanded && queries.length && requests.length<8) requests.push(searchWorks(queries[0],region,false,true));
  const responses = await Promise.allSettled(requests);
  const partial = responses.some(response => response.status === 'rejected');
  if (partial && responses.every(response => response.status === 'rejected')) {
    const limited=responses.find(response=>response.reason?.status===429);
    if(limited) throw limited.reason;
    throw new Error('Work search failed');
  }
  for (const [queryIndex, response] of responses.entries()) {
    if (response.status === 'rejected') continue;
    const works = response.value;

    works.forEach((work, workIndex) => {
      const workScore = 1 / (1 + workIndex);
      const queryBoost = 1 / (1 + queryIndex);

      (work.authorships ?? []).slice(0, 100).forEach((authorship) => {
        if (!authorship.author?.id || !authorship.author.display_name || !isLikelyPersonName(authorship.author.display_name)) {
          return;
        }

        const authorId = extractOpenAlexId(authorship.author.id);
        if (!/^A[0-9]+$/i.test(authorId)) return;
        const countryHints = unique(
          (authorship.institutions ?? [])
            .map((institution) => institution.country_code?.trim().toUpperCase())
            .filter(Boolean) as string[],
        );
        const normalizedCountryHints = countryHints.filter(isSupportedCountryCode);

        const positionBoost =
          authorship.author_position === 'first'
            ? 1.25
            : authorship.author_position === 'last'
              ? 1.15
              : 1;
        const countryBoost =
          preferredCountries.size > 0 && normalizedCountryHints.some((countryCode) => preferredCountries.has(countryCode))
            ? 1.2
            : 1;

        const existing = candidates.get(authorId);
        if(existing?.matchedWorks.some(w=>w.id===work.id)) return;
        const nextScore = (existing?.score ?? 0) + (workScore + queryBoost + Math.max(0, 4 - workIndex) * 0.4) * positionBoost * countryBoost;
        const institutionHints = unique([
          ...(existing?.institutionHints ?? []),
          ...(authorship.institutions ?? []).map((institution) => institution.display_name).filter(Boolean) as string[],
        ]);
        const nextCountryHints = unique([
          ...(existing?.countryHints ?? []),
          ...normalizedCountryHints,
        ]);

        candidates.set(authorId, {
          authorId,
          matchedWorks: [...new Map([...(existing?.matchedWorks ?? []), work].map(w => [w.id, w])).values()].slice(0, 8),
          displayName: authorship.author.display_name,
          orcid: normalizeOrcid(authorship.author.orcid) ?? existing?.orcid,
          institutionHints,
          countryHints: nextCountryHints,
          score: nextScore,
        });
      });
    });
  }

  // Include university matches before applying the bounded author sample.
  for (const candidate of candidates.values()) {
    const eligible=candidate.countryHints.some(country=>candidate.institutionHints.some(institution=>
      directoryMatch(candidate.displayName,institution,country)));
    if (eligible) candidate.score+=5;
  }
  const required=indexFilters(profile.indexFilters);
  const institution=compileFilters({institution:required?.institution});
  const filtered=[...candidates.values()].filter(candidate=>!institution ||
    candidate.institutionHints.some(name=>institution(name,'')));
  return { candidates: diversify(filtered), queryCount: requests.length, partial };
}

export async function fetchOpenAlexAuthor(authorId: string) {
  return readThroughCache({
    namespace: 'openalex-author-v2',
    key: authorId,
    ttlMs: AUTHOR_TTL_MS,
    loader: async () => ({
      ...await fetchJsonWithPolicy<OpenAlexAuthor>(buildOpenAlexUrl(`/authors/${authorId}`)),
      retrievedAt: new Date().toISOString(),
    }),
  });
}

export async function fetchOpenAlexAuthorWorks(authorId: string, query='') {
  return readThroughCache({
    namespace: 'openalex-author-works-v3',
    key: authorId+'|'+query,
    ttlMs: WORKS_TTL_MS,
    loader: async () => {
      const response = await fetchJsonWithPolicy<OpenAlexListResponse<OpenAlexWork>>(
        buildOpenAlexUrl('/works', {
          filter: `author.id:https://openalex.org/${authorId},${OPENALEX_WORK_FILTER}`,
          ...(query ? {search:query} : {sort: 'publication_year:desc'}),
          'per-page': MAX_PUBLICATIONS_PER_PROFESSOR,
        }),
      );

      const retrievedAt = new Date().toISOString();
      return response.results.map(work => ({ ...work, retrievedAt }));
    },
    shouldCache: rows => rows.length > 0,
  });
}

export async function resolveAuthor(name:string, institution?:string, orcid?:string) {

  if (!name || (!institution && !orcid)) return;
  const response = await fetchJsonWithPolicy<OpenAlexListResponse<OpenAlexAuthor>>(
    buildOpenAlexUrl('/authors',orcid ? {filter:'orcid:https://orcid.org/'+orcid} : {search:name,'per-page':20}));
  const hits=response.results.filter(author=>personKey(author.display_name || '')===personKey(name) &&
    (!orcid || normalizeOrcid(author.orcid)===orcid) &&
    (!institution || author.last_known_institutions?.some(i=>campusKey(i.display_name || '')===campusKey(institution))));
  if (hits.length!==1) return;
  const authorId=extractOpenAlexId(hits[0].id);
  if (/^A\d+$/i.test(authorId)) return {authorId,displayName:name,orcid,matchedWorks:[],score:0,
    institutionHints:institution?[institution]:[],countryHints:[]} satisfies CandidateAuthor;
}

// Batch guest lookups, retaining only works whose authorship IDs match.
// Missing publication samples leave the original search evidence intact.
export async function guestSamples(candidates:CandidateAuthor[], query:string, targeted:number) {
  const ids=candidates.map(c=>c.authorId);
  const samples=new Map<string,{author:OpenAlexAuthor;recent:OpenAlexWork[];related:OpenAlexWork[]}>();
  if (!ids.length) return {samples,partial:false};
  const retrievedAt=new Date().toISOString();
  const authors=await fetchJsonWithPolicy<OpenAlexListResponse<OpenAlexAuthor>>(buildOpenAlexUrl('/authors',{
    filter:'openalex:'+ids.join('|'),'per-page':ids.length,
  }));
  for(const author of authors.results) {
    const id=extractOpenAlexId(author.id);
    if(ids.includes(id)) samples.set(id,{author:{...author,retrievedAt},recent:[],related:[]});
  }
  async function collect(batch:string[],kind:'related'|'recent') {
    const response=await fetchJsonWithPolicy<OpenAlexListResponse<OpenAlexWork>>(buildOpenAlexUrl('/works',{
      filter:'author.id:'+batch.join('|')+','+OPENALEX_WORK_FILTER,
      ...(kind==='related'?{search:query}:{sort:'publication_year:desc'}),
      'per-page':100,select:'id,display_name,publication_year,authorships,abstract_inverted_index,primary_location,keywords,topics,cited_by_count',
    }));
    for(const work of response.results) for(const entry of work.authorships??[]) {
      const id=extractOpenAlexId(entry.author?.id??'');
      const list=samples.get(id)?.[kind];
      if(batch.includes(id) && list && list.length<MAX_PUBLICATIONS_PER_PROFESSOR) list.push({...work,retrievedAt});
    }
  }
  let partial=samples.size!==ids.length;
  for(let i=0;i<ids.length;i+=16) {
    const jobs=[collect(ids.slice(i,i+16),'recent')];
    if(query && i<targeted) jobs.push(collect(ids.slice(i,Math.min(i+16,targeted)),'related'));
    const results=await Promise.allSettled(jobs);
    if(results.some(r=>r.status==='rejected')) partial=true;
  }
  return {samples,partial};
}
