import type { MatchResult, Professor } from '../types';
import { buildIdentityResolution } from './identity-resolution';

export type ProvenanceBadge = {
  label: string;
  tone: 'default' | 'muted' | 'success' | 'warning';
};

export function getProvenanceBadges(professor: Professor): ProvenanceBadge[] {
  const badges: ProvenanceBadge[] = [];

  if (professor.profileOrigin === 'discovery' || professor.identityResolution?.identifiers.openAlexId) {
    badges.push({ label: 'OpenAlex-backed', tone: 'default' });
  }

  if (professor.profileOrigin === 'user') {
    badges.push({ label: professor.directory?'Directory record':'Manual URL profile', tone: 'warning' });
  }

  if (professor.identityResolution?.matchedSources.includes('orcid')) {
    badges.push({ label: 'ORCID record retrieved', tone: 'success' });
  } else if (professor.urls.orcid) {
    badges.push({ label: 'ORCID identifier only', tone: 'muted' });
  }

  if (professor.fundingEvidence) {
    badges.push({ label: 'NIH funding evidence', tone: 'success' });
  }

  if ((professor.urls.faculty || professor.urls.lab) && professor.sourceFetched) {
    badges.push({ label: 'Faculty/lab preview', tone: 'success' });
  } else if (professor.urls.faculty || professor.urls.lab) {
    badges.push({ label: 'Faculty/lab URL only', tone: 'muted' });
  }

  if (professor.sourceType === 'Google Scholar') {
    badges.push({ label: 'Scholar URL input', tone: 'muted' });
  }

  return badges.slice(0, 4);
}

export function getConfidenceMeta(match: MatchResult) {
  if (match.evidenceConfidenceScore >= 75) {
    return {
      label: 'High evidence confidence',
      tone: 'success' as const,
      summary: 'This profile has multiple public data signals and enough structure for a relatively strong fit estimate.',
    };
  }

  if (match.evidenceConfidenceScore >= 55) {
    return {
      label: 'Moderate evidence confidence',
      tone: 'default' as const,
      summary: 'This profile is usable for ranking, but some signals still depend on partial metadata or inferred structure.',
    };
  }

  return {
    label: 'Needs review',
    tone: 'warning' as const,
    summary: 'This profile should be treated as directional because the public data is thin or incomplete.',
  };
}

export function getIdentityMeta(professor: Professor) {
  const identity = professor.identityResolution ?? buildIdentityResolution(professor);

  if (identity.confidence === 'high') {
    return {
      label: 'High identity confidence',
      tone: 'success' as const,
      summary: 'Identity is supported by OpenAlex plus an external identifier or source confirmation.',
    };
  }

  if (identity.confidence === 'medium') {
    return {
      label: 'Medium identity confidence',
      tone: 'default' as const,
      summary: 'Identity has plausible structured evidence but lacks strong external confirmation.',
    };
  }

  return {
    label: 'Low identity confidence',
    tone: 'warning' as const,
    summary: 'Identity should be manually checked because evidence is sparse, manual-only, or potentially duplicated.',
  };
}

export function formatDisplayBand(displayBand: MatchResult['displayBand']) {
  switch (displayBand) {
    case 'high_fit_high_confidence':
      return 'High fit, high evidence';
    case 'high_fit_medium_confidence':
      return 'High fit, medium evidence';
    case 'medium_fit_high_confidence':
      return 'Medium fit, high evidence';
    case 'medium_fit_medium_confidence':
      return 'Medium fit, medium evidence';
    case 'low_fit':
      return 'Low fit';
    case 'insufficient_evidence':
      return 'Insufficient evidence';
    default:
      return displayBand;
  }
}

export function getCompletenessMeta(professor: Professor) {
  if ((professor.sourceConfidence ?? 0) >= 0.8 && professor.sourceFetched) {
    return {
      label: 'Complete public profile',
      tone: 'success' as const,
    };
  }

  if ((professor.sourceConfidence ?? 0) >= 0.6) {
    return {
      label: 'Moderate public coverage',
      tone: 'default' as const,
    };
  }

  return {
    label: 'Limited public coverage',
    tone: 'warning' as const,
  };
}

export function getSourceCoverageText(professor: Professor) {
  const parts = getProvenanceBadges(professor).map((badge) => badge.label);
  return parts.length > 0 ? parts.join(' • ') : 'Public-source profile';
}
