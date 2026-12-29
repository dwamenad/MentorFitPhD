import {identityIssue} from './faculty-identity.js';
import { getCountryLabel } from './countries';
import { reconcile } from './appointments';
import { computeMatch } from './mentor-engine';
import { buildIdentityResolution, normalizeComparableText, normalizePublicationTitle } from './identity-resolution';
import type { MatchResult, Professor, StudentProfile } from '../types';

type DuplicateStrength = 'high' | 'medium' | 'low' | 'none';

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function cloneProfessor(professor: Professor): Professor {
  professor = reconcile(professor);
  const identityResolution = buildIdentityResolution(professor);

  return {
    ...professor,
    country: getCountryLabel(professor.countryCode || professor.country),
    department: professor.department?.trim().replace(/\s+/g,' ').replace(/^department of /i,''),
    urls: { ...professor.urls },
    highlights: professor.highlights ? [...professor.highlights] : undefined,
    identityResolution: {
      ...identityResolution,
      identifiers: { ...identityResolution.identifiers },
      matchedSources: [...identityResolution.matchedSources],
      evidence: [...identityResolution.evidence],
      warnings: [...identityResolution.warnings],
      possibleDuplicateIds: [...identityResolution.possibleDuplicateIds],
    },
    publications: mergePublications([], professor.publications).map((publication) => ({
      ...publication,
      keywords: [...publication.keywords],
      methods: [...publication.methods],
      coauthors: publication.coauthors ? [...publication.coauthors] : undefined,
    })),
  };
}

function identifierValues(professor: Professor) {
  return [
    professor.identityResolution?.identifiers.openAlexId ? `openalex:${professor.identityResolution.identifiers.openAlexId.toLowerCase()}` : '',
    professor.identityResolution?.identifiers.orcidId ? `orcid:${professor.identityResolution.identifiers.orcidId.toLowerCase()}` : '',
    professor.identityResolution?.identifiers.semanticScholarId ? `semantic:${professor.identityResolution.identifiers.semanticScholarId.toLowerCase()}` : '',
  ].filter(Boolean);
}

function publicationTitleSet(professor: Professor) {
  return new Set(
    professor.publications
      .map((publication) => normalizePublicationTitle(publication.title))
      .filter((title) => title.length > 8),
  );
}

function publicationTitleOverlap(left: Professor, right: Professor) {
  const leftTitles = publicationTitleSet(left);
  const rightTitles = publicationTitleSet(right);
  if (leftTitles.size === 0 || rightTitles.size === 0) {
    return 0;
  }

  const shared = [...leftTitles].filter((title) => rightTitles.has(title)).length;
  return shared / Math.min(leftTitles.size, rightTitles.size);
}

function detectDuplicateStrength(left: Professor, right: Professor): DuplicateStrength {
  const leftIdentifiers = new Set(identifierValues(left));
  const rightIdentifiers = identifierValues(right);

  const shared = rightIdentifiers.some(identifier => leftIdentifiers.has(identifier));
  const conflict = rightIdentifiers.some(id => [...leftIdentifiers].some(other =>
    id.split(':')[0] === other.split(':')[0] && id !== other));
  // A local key or shared identifier must never override conflicting stable IDs.
  if (conflict && (shared || left.id===right.id)) return 'medium';
  if (left.id===right.id) return 'high';
  if (!conflict && left.directory && right.directory && left.directory.name===right.directory.name &&
      left.directory.institution===right.directory.institution && left.directory.source===right.directory.source &&
      (left.id.startsWith('roster-') || right.id.startsWith('roster-'))) return 'high';
  if (shared) {
    return 'high';
  }

  const sameName = normalizeComparableText(left.fullName) === normalizeComparableText(right.fullName);
  const sameInstitution = normalizeComparableText(left.institution) === normalizeComparableText(right.institution);
  const titleOverlap = publicationTitleOverlap(left, right);

  if ((sameName && sameInstitution) || (sameName && titleOverlap >= 0.34)) {
    return 'medium';
  }

  if (sameName) {
    return 'low';
  }

  return 'none';
}

function mergeUrls(left: Professor['urls'], right: Professor['urls']) {
  return {
    personal: left.personal ?? right.personal,
    scholar: left.scholar ?? right.scholar,
    orcid: left.orcid ?? right.orcid,
    faculty: left.faculty ?? right.faculty,
    lab: left.lab ?? right.lab,
  };
}

function mergePublications(left: Professor['publications'], right: Professor['publications']) {
  const byKey = new Map<string, Professor['publications'][number]>();

  [...left, ...right].forEach((publication) => {
    const key = publication.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim() || publication.id;
    const prior = byKey.get(key);
    if (!prior) byKey.set(key, publication);
    else byKey.set(key, {
      ...prior, abstract: prior.abstract || publication.abstract,
      methods: unique([...prior.methods, ...publication.methods]),
      keywords: unique([...prior.keywords, ...publication.keywords]),
      versions: unique([...(prior.versions ?? []), publication.id, ...(publication.versions ?? [])]).filter(id=>id!==prior.id),
    });
  });

  return [...byKey.values()];
}

function mergeHighConfidenceDuplicate(existing: Professor, incoming: Professor): Professor {
  const merged: Professor = {
    ...existing,
    directory: incoming.directory ?? existing.directory,
    application: existing.application ?? incoming.application,
    awardRecords: existing.awardRecords ?? incoming.awardRecords,
    profileOrigin: existing.profileOrigin === 'discovery' || incoming.profileOrigin === 'discovery' ? 'discovery' : existing.profileOrigin,
    sourceType: existing.sourceType ?? incoming.sourceType,
    sourceConfidence: Math.max(existing.sourceConfidence ?? 0, incoming.sourceConfidence ?? 0),
    sourceFetched: Boolean(existing.sourceFetched || incoming.sourceFetched),
    sourceSummary: unique([existing.sourceSummary, incoming.sourceSummary].filter(Boolean) as string[]).join(' + '),
    highlights: unique([...(existing.highlights ?? []), ...(incoming.highlights ?? [])]).slice(0, 6),
    claims: [...new Map([...(existing.claims ?? []), ...(incoming.claims ?? [])]
      .map(claim => [JSON.stringify(claim), claim])).values()],
    urls: mergeUrls(existing.urls, incoming.urls),
    publications: mergePublications(existing.publications, incoming.publications),
  };

  return {
    ...merged,
    identityResolution: buildIdentityResolution(merged, {
      matchedSources: unique([
        ...(existing.identityResolution?.matchedSources ?? []),
        ...(incoming.identityResolution?.matchedSources ?? []),
      ]),
      identifiers: {
        openAlexId: existing.identityResolution?.identifiers.openAlexId ?? incoming.identityResolution?.identifiers.openAlexId,
        orcidId: existing.identityResolution?.identifiers.orcidId ?? incoming.identityResolution?.identifiers.orcidId,
        semanticScholarId: existing.identityResolution?.identifiers.semanticScholarId ?? incoming.identityResolution?.identifiers.semanticScholarId,
      },
      evidence: unique([
        ...(existing.identityResolution?.evidence ?? []),
        ...(incoming.identityResolution?.evidence ?? []),
        `Merged duplicate profile ${incoming.id} into ${existing.id} using a shared identifier.`,
      ]),
      warnings: unique([
        ...(existing.identityResolution?.warnings ?? []),
        ...(incoming.identityResolution?.warnings ?? []),
      ]),
    }),
  };
}

function attachDuplicateWarning(professor: Professor, duplicateId: string, strength: Exclude<DuplicateStrength, 'high' | 'none'>) {
  return cloneProfessor({
    ...professor,
    identityResolution: buildIdentityResolution(professor, {
      possibleDuplicateIds: unique([...(professor.identityResolution?.possibleDuplicateIds ?? []), duplicateId]),
      warnings: unique([
        ...(professor.identityResolution?.warnings ?? []),
        `${strength === 'medium' ? 'Possible' : 'Weak possible'} duplicate with ${duplicateId}; not merged automatically because confidence is insufficient.`,
      ]),
    }),
  });
}

function resolveDuplicates(professors: Professor[]) {
  const resolved: Professor[] = [];

  professors.map(cloneProfessor).forEach((incoming) => {
    const collision = resolved.findIndex(p=>p.id===incoming.id);
    if (collision>=0 && detectDuplicateStrength(resolved[collision],incoming)!=='high') {
      // Quarantine a conflicting update. Two rendered cards must never share a workspace key.
      resolved[collision]=attachDuplicateWarning(resolved[collision],incoming.id,'medium');
      return;
    }
    const strengths = resolved.map(existing => detectDuplicateStrength(existing, incoming));
    const duplicateIndex = strengths.includes('high') ? strengths.indexOf('high') : strengths.findIndex(s => s !== 'none');

    if (duplicateIndex === -1) {
      resolved.push(incoming);
      return;
    }

    const existing = resolved[duplicateIndex];
    const strength = detectDuplicateStrength(existing, incoming);

    if (strength === 'high') {
      resolved[duplicateIndex] = mergeHighConfidenceDuplicate(existing, incoming);
      return;
    }

    if (strength === 'medium' || strength === 'low') {
      resolved[duplicateIndex] = attachDuplicateWarning(existing, incoming.id, strength);
      resolved.push(attachDuplicateWarning(incoming, existing.id, strength));
      return;
    }

    resolved.push(incoming);
  });

  return resolved;
}

export function sanitizePersistedProfessors(professors: Professor[]) {
  return resolveDuplicates(professors
    .filter((professor) => {
      const profileOrigin = (professor as { profileOrigin?: string }).profileOrigin;
      const row=professor.directory;
      if(row && identityIssue(row.name,row.profileUrl,row.institution,row.field))return false;
      if(professor.id?.startsWith('roster-') && identityIssue(professor.fullName,undefined,professor.institution))return false;
      return profileOrigin === 'discovery' || profileOrigin === 'user' || profileOrigin === undefined;
    })
    .map(cloneProfessor));
}

export function hasDiscoveryPool(professors: Professor[]) {
  return professors.some((professor) => professor.profileOrigin === 'discovery');
}

export function getUserProfessors(professors: Professor[]) {
  return professors
    .filter((professor) => professor.profileOrigin === 'user' || professor.profileOrigin === undefined)
    .map(cloneProfessor);
}

export function mergeDiscoveredProfessors(existing: Professor[], discovered: Professor[], keep: string[] = [], generatedAt?: string) {
  const stored = new Map(existing.map(p => [p.id, p]));
  const current = new Set(discovered.map(p => p.id));
  const previous = existing.filter(p => p.profileOrigin === 'discovery' && (keep.includes(p.id) || p.application) && !current.has(p.id));
  const protectedRecords = [...getUserProfessors(existing), ...previous].filter(p => keep.includes(p.id) || p.application);
  const pinned = new Set(protectedRecords.map(p => p.id));
  return resolveDuplicates([
    ...protectedRecords.map(p => p.profileOrigin === 'discovery' ? { ...p, directory:p.directory ? {...p.directory,connection:undefined} : undefined, retainedFromPreviousSearch: true } : p),
    ...discovered.map(p => {
      const old = stored.get(p.id);
      return cloneProfessor({ ...p, retrievedAt: p.retrievedAt ?? generatedAt,
        application: old?.application,
        awardRecords: old?.institution === p.institution && old.fullName === p.fullName ? old.awardRecords : undefined,
      });
    }),
    ...getUserProfessors(existing).filter(p => !pinned.has(p.id)),
  ]);
}

export function mergeProfessorPool(existing: Professor[], incoming: Professor) {
  return resolveDuplicates([...existing.map(cloneProfessor), cloneProfessor(incoming)]);
}

export function recomputeMatches(studentProfile: StudentProfile | null, professors: Professor[]): MatchResult[] {
  if (!studentProfile) {
    return [];
  }

  return resolveDuplicates(professors).map((professor) => computeMatch(studentProfile, professor));
}
