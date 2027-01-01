import { campusKey, personKey } from '../../src/lib/appointments.js';
import { directoryMatch, profileByUrl } from '../faculty/supervisors.js';
import { resolveAuthor, fetchOpenAlexAuthorWorks, buildDiscoveryQueries } from './openalex.js';
import { buildDiscoveredProfessor } from '../discovery.js';
import { buildProfessorProfile, computeMatch, type SourcePreview } from '../../src/lib/mentor-engine.js';
import type { StudentProfile } from '../../src/types.js';
import { fetchSourcePreview } from './faculty-page.js';
import { assertSafeExternalUrl } from './http.js';

export function validProfile(value: unknown): value is StudentProfile {
  const p = value as Partial<StudentProfile> | null;
  const strings = (items: unknown) => Array.isArray(items) && items.every(item => typeof item === 'string');
  return Boolean(p && [p.id, p.name, p.field].every(v => typeof v === 'string' && v.trim())
    && typeof p.researchInterests==='string' && (p.researchInterests.trim() || p.browseOnly===true)
    && (p.primaryTopic==null || typeof p.primaryTopic==='string') && strings(p.methods) && (p.interestTags == null || strings(p.interestTags))
    && (p.preferredCountries == null || strings(p.preferredCountries))
    && p.preferences && typeof p.preferences === 'object' && !Array.isArray(p.preferences)
    && Object.values(p.preferences).every(Number.isFinite));
}

export async function manualPreview(url: string, profile: StudentProfile, fixture?: SourcePreview, selection?: unknown, enrich=false) {
  let parsed: URL;
  try {
    if (url.length > 2048) throw new Error();
    parsed = await assertSafeExternalUrl(url);
    parsed.hash = '';
  } catch {
    return { status: 400, body: { error: 'Check the public profile URL or try another source.' } };
  }
  const selected=selection as Record<string,unknown> | undefined;
  const row=selected && typeof selected.name==='string' && typeof selected.institution==='string' && typeof selected.country==='string'
    ? directoryMatch(selected.name,selected.institution,selected.country,url) : selection || fixture ? undefined : profileByUrl(parsed.href);
  if (selection && !row) return {status:400,body:{error:'Directory entry unavailable. Refresh the directory.'}};
  const preview:SourcePreview = row ? {title:row.name,headings:[],description:row.field,fetched:true,
    sourceType:'Faculty Page',sourceReliability:.85,retrievedAt:row.checked} : {...(fixture ?? await fetchSourcePreview(parsed.href))};
  if (!preview.fetched) {
    const status = preview.failureStatus ?? 503;
    return { status, body: { error: preview.fetchNote, ...(status === 404 && { code: 'SOURCE_NOT_FOUND' }) } };
  }
  let professor = buildProfessorProfile(parsed.href, preview, profile);
  professor.retrievedAt = preview.retrievedAt;
  if (row) professor={...professor,id:'roster-'+encodeURIComponent([row.name,row.institution].join('|')),
    fullName:row.name,institution:row.institution,department:row.grant?'':row.field,countryCode:row.country,directory:row,publications:row.research?.publications??professor.publications,urls:{faculty:row.profileUrl}};
  const orcid=preview.sourceType==='ORCID' ? parsed.pathname.split('/')[1] : preview.linkedOrcid;
  if (enrich && !fixture && (row || orcid)) {
    const name=row?.name ?? (preview.sourceType==='ORCID'?preview.title:professor.fullName) ?? '';
    const candidate=await resolveAuthor(name,row?.institution,orcid).catch(()=>undefined);
    if (candidate) {
      const query=profile.browseOnly ? undefined : buildDiscoveryQueries(profile)[0];
      if (query) candidate.matchedWorks.push(...await fetchOpenAlexAuthorWorks(candidate.authorId,query).catch(()=>[]));
      const result=await buildDiscoveredProfessor(candidate,[],true).catch(()=>null);
      const p=result?.professor;
      if (p && personKey(p.fullName)===personKey(name) && (!row || campusKey(p.institution)===campusKey(row.institution)) &&
          (!orcid || p.urls.orcid==='https://orcid.org/'+orcid)) {
        professor={...p,profileOrigin:'user',sourceType:preview.sourceType,directory:row ?? p.directory,sourceFetched:true,
          claims:[...(professor.claims ?? []),...(p.claims ?? []).map(c=>c.label==='ORCID' && preview.sourceType==='ORCID'
            ? {...c,extraction:'Public ORCID name and OpenAlex identifier matched',source:parsed.href} : c)],
          urls:{...professor.urls,...Object.fromEntries(Object.entries(p.urls).filter(([,v])=>v))}};
        if (preview.sourceType==='ORCID' && professor.identityResolution) professor.identityResolution.matchedSources.push('orcid');
        preview.fetchNote='OpenAlex authorship linked by '+(row?'name and institution.':'ORCID and public name.');
      }
    }
  }
  const match = computeMatch(profile, professor, preview);
  return { status: 200, body: { professor, match, preview } };
}
