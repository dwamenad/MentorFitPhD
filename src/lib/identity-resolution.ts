import type { IdentityConfidence, IdentityResolution, IdentitySource, Professor } from '../types.js';

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function compact<T>(values: Array<T | null | undefined | false>) {
  return values.filter(Boolean) as T[];
}

export function normalizeComparableText(value: string | undefined) {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(university|college|department|school|the|of|and)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePublicationTitle(value: string | undefined) {
  return normalizeComparableText(value).replace(/\b(a|an|in|for|with|using|from|to)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractOrcidId(value: string | undefined) {
  return value?.match(/(\d{4}-\d{4}-\d{4}-[\dX]{4})/i)?.[1]?.toUpperCase();
}

function inferOpenAlexId(professor: Professor) {
  return professor.identityResolution?.identifiers.openAlexId
    ?? professor.id.match(/^openalex-(.+)$/i)?.[1]?.toUpperCase();
}

function inferSemanticScholarId(professor: Professor) {
  return professor.identityResolution?.identifiers.semanticScholarId;
}

function inferMatchedSources(professor: Professor, explicitSources: IdentitySource[] = []) {
  const summary = professor.sourceSummary?.toLowerCase() ?? '';
  const sources: IdentitySource[] = [...explicitSources, ...(professor.identityResolution?.matchedSources ?? [])];

  if (professor.profileOrigin === 'discovery' || professor.id.startsWith('openalex-') || summary.includes('openalex')) {
    sources.push('openalex');
  }

  if (professor.sourceType === 'ORCID' && professor.profileOrigin === 'user' && professor.sourceFetched && !professor.id.startsWith('openalex-')) {
    sources.push('orcid');
  }

  if (summary.includes('semantic scholar')) {
    sources.push('semantic_scholar');
  }

  if (professor.urls.faculty || professor.urls.lab || professor.sourceType === 'Faculty Page' || professor.sourceType === 'Lab Page' || professor.sourceType === 'Personal Website') {
    sources.push('faculty_page');
  }

  if (professor.profileOrigin === 'user') {
    sources.push('manual_url');
  }

  return unique(sources).filter(source=>source!=='orcid' || !professor.claims?.some(c=>c.label==='ORCID' && c.extraction==='Imported identifier only'));
}

function inferIdentityConfidence({
  professor,
  matchedSources,
  warnings,
}: {
  professor: Professor;
  matchedSources: IdentitySource[];
  warnings: string[];
}): IdentityConfidence {
  const hasOpenAlex = matchedSources.includes('openalex');
  const hasExternalConfirmation = matchedSources.includes('orcid') || matchedSources.includes('semantic_scholar');
  const hasProfilePage = matchedSources.includes('faculty_page');
  const hasPublications = professor.publications.length >= 2;
  const hasInstitution = Boolean(professor.institution && !/not available|independent research institute/i.test(professor.institution));
  const isManualOnly = matchedSources.includes('manual_url') && !hasOpenAlex && !hasExternalConfirmation;

  if (warnings.length > 0 || professor.identityResolution?.possibleDuplicateIds?.length) {
    return 'low';
  }

  if (isManualOnly || professor.publications.length <= 1 || (professor.sourceConfidence ?? 0) < 0.45) {
    return 'low';
  }

  if (hasOpenAlex && hasExternalConfirmation && hasPublications && hasInstitution) {
    return 'high';
  }

  if (hasOpenAlex && (hasPublications || hasProfilePage) && hasInstitution) {
    return 'medium';
  }

  return hasExternalConfirmation && hasPublications ? 'medium' : 'low';
}

export function buildIdentityResolution(
  professor: Professor,
  options?: Partial<Omit<IdentityResolution, 'confidence'>>,
): IdentityResolution {
  const matchedSources = inferMatchedSources(professor, options?.matchedSources);
  const identifiers = {
    openAlexId: options?.identifiers?.openAlexId ?? inferOpenAlexId(professor),
    orcidId: options?.identifiers?.orcidId ?? extractOrcidId(professor.urls.orcid) ?? professor.identityResolution?.identifiers.orcidId,
    semanticScholarId: options?.identifiers?.semanticScholarId ?? inferSemanticScholarId(professor),
  };
  if (identifiers.openAlexId) identifiers.openAlexId = identifiers.openAlexId.split('/').pop()?.toUpperCase();
  if (identifiers.orcidId) identifiers.orcidId = extractOrcidId(identifiers.orcidId);
  if (identifiers.semanticScholarId) identifiers.semanticScholarId = identifiers.semanticScholarId.split('/').pop();
  const warnings = unique(compact([
    ...(professor.identityResolution?.warnings ?? []),
    ...(options?.warnings ?? []),
    professor.profileOrigin === 'user' && matchedSources.length <= 2
      ? 'Manual URL profiles carry identity uncertainty until confirmed against OpenAlex, ORCID, or Semantic Scholar.'
      : null,
    professor.publications.length <= 1
      ? 'Sparse publication evidence limits identity confirmation.'
      : null,
  ]));
  const evidence = unique(compact([
    ...(professor.identityResolution?.evidence ?? []),
    ...(options?.evidence ?? []),
    matchedSources.includes('openalex') ? 'OpenAlex author record is present.' : null,
    identifiers.orcidId ? `ORCID identifier ${identifiers.orcidId} is linked.` : null,
    identifiers.semanticScholarId ? `Semantic Scholar author id ${identifiers.semanticScholarId} is linked.` : null,
    matchedSources.includes('faculty_page') && professor.sourceFetched ? 'Readable faculty, lab, or personal page metadata was fetched.' : null,
    professor.institution ? `Institution context: ${professor.institution}.` : null,
    professor.publications.length > 0 ? `${professor.publications.length} publication record${professor.publications.length === 1 ? '' : 's'} support identity context.` : null,
  ]));

  const possibleDuplicateIds = unique([
    ...(professor.identityResolution?.possibleDuplicateIds ?? []),
    ...(options?.possibleDuplicateIds ?? []),
  ]).filter((id) => id !== professor.id);

  const confidence = inferIdentityConfidence({
    professor,
    matchedSources,
    warnings: possibleDuplicateIds.length > 0
      ? unique([...warnings, 'Possible duplicate identity requires manual review.'])
      : warnings,
  });

  return {
    confidence,
    matchedSources,
    identifiers,
    evidence,
    warnings: possibleDuplicateIds.length > 0
      ? unique([...warnings, 'Possible duplicate identity requires manual review.'])
      : warnings,
    possibleDuplicateIds,
  };
}

export function identityConfidenceToScore(confidence: IdentityConfidence) {
  if (confidence === 'high') {
    return 92;
  }

  if (confidence === 'medium') {
    return 68;
  }

  return 42;
}
