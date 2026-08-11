import type { DiscoveryMeta, Professor, StudentProfile } from '../../src/types';

export function buildApiTestDiscovery(studentProfile: StudentProfile): { professors: Professor[]; discoveryMeta: DiscoveryMeta } {
  const currentYear = new Date().getFullYear();
  const professors = Array.from({ length: 12 }, (_, index): Professor => ({
    id: `openalex-api-fixture-${index + 1}`,
    fullName: `Dr. API Fixture ${index + 1}`,
    institution: `Fixture University ${index + 1}`,
    department: studentProfile.field,
    country: 'United States',
    countryCode: 'US',
    profileOrigin: 'discovery',
    sourceType: 'Faculty Page',
    sourceConfidence: 0.86,
    sourceSummary: 'OpenAlex and ORCID fixture evidence for isolated API verification.',
    sourceFetched: true,
    highlights: ['Fixture profile includes public research and advising-activity metadata.'],
    urls: {
      orcid: `https://orcid.org/0000-0002-0000-${String(index + 1).padStart(4, '0')}`,
      faculty: `https://example.edu/faculty/api-fixture-${index + 1}`,
    },
    bio: `${studentProfile.researchInterests} ${studentProfile.methods.join(' ')}`,
    publications: [0, 1, 2].map((offset) => ({
      id: `api-fixture-${index + 1}-publication-${offset + 1}`,
      title: `${studentProfile.field} fixture publication ${offset + 1}`,
      year: currentYear - offset,
      venue: 'MentorFit API Test Journal',
      keywords: studentProfile.researchInterests.split(/\s+/).filter(Boolean).slice(0, 8),
      methods: studentProfile.methods,
      coauthors: ['A. Fixture', 'B. Fixture'],
    })),
    identityResolution: {
      confidence: 'high',
      matchedSources: ['openalex', 'orcid', 'faculty_page'],
      identifiers: {
        openAlexId: `A-API-${index + 1}`,
        orcidId: `0000-0002-0000-${String(index + 1).padStart(4, '0')}`,
      },
      evidence: ['OpenAlex and ORCID fixture identifiers agree.'],
      warnings: [],
      possibleDuplicateIds: [],
    },
  }));

  return {
    professors,
    discoveryMeta: {
      generatedAt: new Date().toISOString(),
      candidateCount: professors.length,
      resultCount: professors.length,
      sources: [
        { source: 'openAlex', status: 'success', detail: 'Isolated OpenAlex API fixture.' },
        { source: 'orcid', status: 'success', detail: 'Isolated ORCID API fixture.' },
        { source: 'semanticScholar', status: 'skipped', detail: 'External enrichment is disabled in API test mode.' },
        { source: 'facultyPages', status: 'success', detail: 'Isolated faculty-page API fixture.' },
        { source: 'nihFunding', status: 'skipped', detail: 'External funding enrichment is disabled in API test mode.' },
      ],
    },
  };
}
