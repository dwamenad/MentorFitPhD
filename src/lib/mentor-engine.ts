import { assess, HYBRID_VERSION } from './alignment.js';
import type { CareerGoal, MatchDimensionKey, MatchResult, Professor, ProfessorSourceType, Publication, ScoreAudit, ScoreAuditDimension, ScoreAuditInput, StudentProfile } from '../types.js';
import { buildIdentityResolution, identityConfidenceToScore } from './identity-resolution.js';

export type SourcePreview = {
  linkedOrcid?: string;
  retrievedAt?: string;
  title?: string;
  description?: string;
  headings: string[];
  fetched: boolean;
  fetchNote?: string;
  failureStatus?: number;
  sourceType: ProfessorSourceType;
  sourceReliability: number;
};

type ResearchTrack = {
  id: string;
  label: string;
  department: string;
  keywords: string[];
  methods: string[];
  summary: string;
  bioLead: string;
  publicationNouns: string[];
  venues: string[];
  mentorshipSignals: string[];
};

const CURRENT_YEAR = new Date().getFullYear();
const SCORE_VERSION = 'mentorfit-score-v2.0-trust-audit';
export const ADVISING_EVIDENCE_CAVEAT = 'This reflects public evidence related to advising activity, lab visibility, and academic activity. It does not measure mentorship quality directly.';

const STOPWORDS = new Set([
  'www', 'edu', 'com', 'org', 'net', 'the', 'and', 'lab', 'labs', 'faculty', 'people', 'person',
  'department', 'dept', 'profile', 'staff', 'user', 'home', 'research', 'group', 'page',
]);

export const RESEARCH_TRACKS: ResearchTrack[] = [
  {
    id: 'cognitive-neuroscience',
    label: 'Cognitive Neuroscience',
    department: 'Psychology and Neuroscience',
    keywords: ['cognition', 'memory', 'attention', 'learning', 'brain', 'neural', 'sleep', 'perception'],
    methods: ['fMRI', 'EEG', 'Computational Modeling', 'Neuroimaging', 'Longitudinal Analysis'],
    summary: 'Focuses on memory consolidation, attention, and neural representation across behavioral and imaging studies.',
    bioLead: 'Builds a research program around how measurable brain activity maps onto learning, memory, and adaptive behavior.',
    publicationNouns: ['memory consolidation', 'attention control', 'neural encoding', 'sleep-dependent learning', 'cognitive flexibility'],
    venues: ['Journal of Cognitive Neuroscience', 'Nature Human Behaviour', 'Cerebral Cortex', 'Neuron'],
    mentorshipSignals: ['Runs a cross-disciplinary lab with graduate and post-baccalaureate researchers.', 'Frequently mentors students on experimental design and analysis pipelines.'],
  },
  {
    id: 'computational-social-science',
    label: 'Computational Social Science',
    department: 'Sociology and Data Science',
    keywords: ['social', 'network', 'mobility', 'policy', 'behavior', 'inequality', 'data', 'community'],
    methods: ['Machine Learning', 'Social Network Analysis', 'Longitudinal Analysis', 'Survey Methods'],
    summary: 'Studies institutions and social behavior with large-scale behavioral data, network analysis, and causal inference.',
    bioLead: 'Combines network methods with administrative and behavioral data to study institutions, diffusion, and opportunity.',
    publicationNouns: ['network diffusion', 'policy adoption', 'mobility pathways', 'institutional trust', 'behavioral spillovers'],
    venues: ['American Journal of Sociology', 'Nature Communications', 'PNAS', 'Computational Social Science Journal'],
    mentorshipSignals: ['Maintains active collaborations across public-interest and applied research teams.', 'Often publishes with graduate co-authors and interdisciplinary collaborators.'],
  },
  {
    id: 'public-policy',
    label: 'Public Policy',
    department: 'Public Policy',
    keywords: ['policy', 'governance', 'evaluation', 'public', 'institutions', 'equity', 'programs', 'government'],
    methods: ['RCTs', 'Field Experiments', 'Survey Methods', 'Qualitative Interviews', 'Longitudinal Analysis'],
    summary: 'Evaluates public programs and institutions with mixed methods, causal inference, and implementation-focused fieldwork.',
    bioLead: 'Works at the boundary of public systems, rigorous evaluation, and implementation strategy.',
    publicationNouns: ['program evaluation', 'implementation fidelity', 'policy spillovers', 'public service delivery', 'equity outcomes'],
    venues: ['Journal of Policy Analysis and Management', 'World Development', 'Policy Studies Journal', 'Public Administration Review'],
    mentorshipSignals: ['Advises projects that combine public-sector partnerships with rigorous evaluation.', 'Supports students who want to work across research, policy, and implementation.'],
  },
  {
    id: 'machine-learning',
    label: 'Machine Learning',
    department: 'Computer Science',
    keywords: ['machine', 'learning', 'representation', 'optimization', 'vision', 'language', 'robustness', 'models'],
    methods: ['Machine Learning', 'Computational Modeling', 'Longitudinal Analysis'],
    summary: 'Builds machine learning systems with an emphasis on robust modeling, representation learning, and evaluation.',
    bioLead: 'Studies how modern learning systems generalize, adapt, and remain reliable under real-world constraints.',
    publicationNouns: ['representation learning', 'robust training', 'multimodal reasoning', 'model evaluation', 'adaptive inference'],
    venues: ['NeurIPS', 'ICML', 'ICLR', 'Transactions on Machine Learning Research'],
    mentorshipSignals: ['Publishes frequently with student co-authors on both theoretical and applied work.', 'Supports projects that move from methods development to real-world deployment.'],
  },
  {
    id: 'biomedical-science',
    label: 'Biomedical Science',
    department: 'Molecular Biology and Genetics',
    keywords: ['cell', 'gene', 'molecular', 'cancer', 'protein', 'biology', 'disease', 'genomics'],
    methods: ['Animal Models', 'Machine Learning', 'Longitudinal Analysis'],
    summary: 'Connects molecular mechanisms to disease progression through translational experiments and computational analysis.',
    bioLead: 'Investigates how cellular and molecular pathways drive disease progression and treatment response.',
    publicationNouns: ['tumor progression', 'genomic regulation', 'protein signaling', 'translational biomarkers', 'disease mechanisms'],
    venues: ['Cell', 'Cancer Discovery', 'Nature Genetics', 'Genome Biology'],
    mentorshipSignals: ['Leads a translational research team with strong wet-lab and computational collaboration.', 'Structures student projects around publication-ready milestones and cross-training.'],
  },
  {
    id: 'education-psychology',
    label: 'Education Psychology',
    department: 'Education and Psychology',
    keywords: ['education', 'classroom', 'learning', 'motivation', 'students', 'assessment', 'teachers', 'development'],
    methods: ['Qualitative Interviews', 'Survey Methods', 'Longitudinal Analysis', 'Field Experiments'],
    summary: 'Studies learning environments, student development, and instructional design with mixed qualitative and quantitative methods.',
    bioLead: 'Explores how institutions, teaching practice, and motivation shape developmental and educational outcomes.',
    publicationNouns: ['student motivation', 'classroom climate', 'instructional design', 'equity in learning', 'teacher development'],
    venues: ['American Educational Research Journal', 'Learning and Instruction', 'Educational Psychologist', 'Journal of Educational Psychology'],
    mentorshipSignals: ['Builds collaborative, practice-facing research projects with school and community partners.', 'Mentors students who work across qualitative and quantitative designs.'],
  },
  {
    id: 'neuroeconomics',
    label: 'Neuroeconomics',
    department: 'Economics and Neuroscience',
    keywords: ['decision', 'reward', 'value', 'risk', 'choice', 'emotion', 'incentives', 'altruism'],
    methods: ['fMRI', 'Computational Modeling', 'Survey Methods', 'Neuroimaging', 'Longitudinal Analysis'],
    summary: 'Studies how the brain computes value, uncertainty, self-control, and social choice using tools from economics, psychology, and neuroscience.',
    bioLead: 'Builds an interdisciplinary research program around reward, valuation, risk, and strategic or social decision-making.',
    publicationNouns: ['value-based choice', 'reward anticipation', 'social preferences', 'self-control', 'risk and ambiguity'],
    venues: ['Nature Reviews Neuroscience', 'Neuron', 'Journal of Neuroscience', 'Journal of Economic Behavior & Organization'],
    mentorshipSignals: ['Often mentors students across economics, psychology, and neuroscience training paths.', 'Publishes collaborative work that links behavioral experiments with brain and computational measures.'],
  },
];

const PREFERENCE_TO_SUBSCORE = {
  topicOverlap: 'topic',
  methodsOverlap: 'methods',
  trajectory: 'trajectory',
  activity: 'activity',
  network: 'network',
  mentorship: 'mentorship',
  careerAlignment: 'careerAlignment',
} as const;

function unique<T>(values: T[]) {
  return [...new Set(values)];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function titleCase(input: string) {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(' ');
}

function normalizeToken(token: string) {
  return token.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokenize(text: string) {
  return unique(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/g)
      .map((token) => token.trim())
      .filter((token) => token.length > 2 && !STOPWORDS.has(token))
  );
}

function buildTextPool(parts: Array<string | undefined>) {
  return parts.filter(Boolean).join(' ');
}

function formatDimensionLabel(key: MatchDimensionKey) {
  switch (key) {
    case 'topic':
      return 'topic fit';
    case 'methods':
      return 'methods fit';
    case 'trajectory':
      return 'research trajectory';
    case 'activity':
      return 'recent activity';
    case 'network':
      return 'network signal';
    case 'mentorship':
      return 'advising evidence';
    case 'careerAlignment':
      return 'career alignment';
    default:
      return key;
  }
}

function overlapScore(left: string[], right: string[]) {
  if (!left.length || !right.length) {
    return 0;
  }

  const rightSet = new Set(right);
  const shared = left.filter((token) => rightSet.has(token)).length;
  return shared / Math.sqrt(left.length * right.length);
}

function inferSourceType(url: URL): ProfessorSourceType {
  if (url.hostname === 'scholar.google.com') {
    return 'Google Scholar';
  }
  if (/^(www\.)?orcid\.org$/.test(url.hostname)) {
    return 'ORCID';
  }
  if (/lab|labs|center|centre|group|institute/.test(url.pathname)) {
    return 'Lab Page';
  }
  if (/faculty|people|person|staff/.test(url.pathname)) {
    return 'Faculty Page';
  }
  return 'Personal Website';
}

function inferName(url: URL, preview?: SourcePreview) {
  const previewTitle = preview?.title
    ?.split(/\s[|•]\s|\s-\s/)
    .map((part) => part.trim().replace(/'s (Profile|Home Page)$/i, '').replace(/\b(Profile|Home Page)$/i, '').trim())
    .find((part) => part.split(/\s+/).length >= 2 && part.split(/\s+/).length <= 4);
  if (previewTitle) {
    return previewTitle;
  }

  return `Unverified profile (${url.hostname})`;
}

function seedFromString(value: string) {
  return Array.from(value).reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 1), 0);
}

function pickTrack(tokens: string[], studentProfile: StudentProfile) {
  const studentTokens = tokenize(buildTextPool([
    studentProfile.field,
    studentProfile.researchInterests,
    studentProfile.interestTags?.join(' '),
    studentProfile.careerGoal,
    studentProfile.methods.join(' '),
  ]));

  return RESEARCH_TRACKS
    .map((track) => ({
      track,
      score: overlapScore(tokens, track.keywords) * 2 + overlapScore(studentTokens, track.keywords),
    }))
    .sort((left, right) => right.score - left.score)[0]?.track ?? RESEARCH_TRACKS[0];
}

function sample<T>(items: T[], start: number, count: number) {
  return Array.from({ length: count }, (_, index) => items[(start + index) % items.length]);
}

function buildPublications(track: ResearchTrack, seed: number): Publication[] {
  const publicationCount = 5 + (seed % 3);
  const start = seed % track.publicationNouns.length;

  return Array.from({ length: publicationCount }, (_, index) => {
    const noun = track.publicationNouns[(start + index) % track.publicationNouns.length];
    const keywords = sample(track.keywords, start + index, 4);
    const methods = unique(sample(track.methods, start + index, Math.min(2, track.methods.length)));
    const coauthors = sample(
      ['A. Rivera', 'L. Thompson', 'M. Patel', 'S. Nguyen', 'J. Kim', 'R. Brooks', 'C. Hassan'],
      seed + index,
      3,
    );

    return {
      id: crypto.randomUUID(),
      title: `${titleCase(noun)} in ${titleCase(track.label)}`,
      abstract: `Explores ${keywords.slice(0, 3).join(', ')} using ${methods.join(' and ')} to produce interpretable evidence for ongoing research questions.`,
      year: CURRENT_YEAR - index,
      venue: track.venues[(start + index) % track.venues.length],
      keywords,
      methods,
      coauthors,
    };
  });
}

function buildHighlights(track: ResearchTrack, preview?: SourcePreview) {
  const highlights = [...track.mentorshipSignals];
  if (preview?.description) {
    highlights.unshift(preview.description);
  } else if (preview?.title) {
    highlights.unshift(`Source metadata suggests a ${track.label.toLowerCase()} profile with public-facing research materials.`);
  }
  return unique(highlights).slice(0, 3);
}

function scoreCareerAlignment(goal: CareerGoal, subscores: MatchResult['subscores']) {
  if (goal === 'Academic') {
    return Math.round(0.4 * subscores.mentorship + 0.35 * subscores.network + 0.25 * subscores.activity);
  }
  if (goal === 'Industry') {
    return Math.round(0.45 * subscores.methods + 0.35 * subscores.network + 0.2 * subscores.topic);
  }
  if (goal === 'Policy') {
    return Math.round(0.45 * subscores.topic + 0.3 * subscores.network + 0.25 * subscores.mentorship);
  }
  return Math.round(0.4 * subscores.topic + 0.35 * subscores.methods + 0.25 * subscores.mentorship);
}

function buildEffectivePreferenceWeights(profile: StudentProfile) {
  const preferenceEntries = Object.entries(profile.preferences) as Array<[keyof StudentProfile['preferences'], number]>;
  const rawWeights = preferenceEntries.map(([key, weight]) => ({
    key,
    subscoreKey: PREFERENCE_TO_SUBSCORE[key],
    rawWeight: Math.max(0, weight),
  }));
  const nonAdvisingWeight = rawWeights
    .filter((entry) => entry.subscoreKey !== 'mentorship')
    .reduce((sum, entry) => sum + entry.rawWeight, 0);

  if (nonAdvisingWeight === 0) {
    return rawWeights.map((entry) => {
      if (entry.subscoreKey === 'topic') {
        return { ...entry, effectiveWeight: 35 };
      }
      if (entry.subscoreKey === 'methods') {
        return { ...entry, effectiveWeight: 35 };
      }
      if (entry.subscoreKey === 'careerAlignment') {
        return { ...entry, effectiveWeight: 30 };
      }

      return { ...entry, effectiveWeight: 0 };
    });
  }

  const maxAdvisingWeight = (nonAdvisingWeight / 0.85) * 0.15;

  return rawWeights.map((entry) => ({
    ...entry,
    effectiveWeight: entry.subscoreKey === 'mentorship'
      ? Math.min(entry.rawWeight, maxAdvisingWeight)
      : entry.rawWeight,
  }));
}

function dimensionFromSubscoreKey(key: MatchDimensionKey): ScoreAuditDimension {
  return key === 'mentorship' ? 'advisingEvidence' : key;
}

function scoreOverall(profile: StudentProfile, subscores: MatchResult['subscores']) {
  const weights = buildEffectivePreferenceWeights(profile);
  const totalWeight = weights.reduce((sum, entry) => sum + entry.effectiveWeight, 0);
  const weighted = weights.reduce((sum, entry) => sum + entry.effectiveWeight * subscores[entry.subscoreKey], 0);

  return Math.round(weighted / Math.max(totalWeight, 1));
}

function buildLimitation(professor: Professor, preview?: SourcePreview) {
  const sourceFetched = preview?.fetched ?? professor.sourceFetched ?? false;

  if (professor.directory) return 'Check the dated university role against the current admissions cycle. A listed role does not confirm recruitment.';
  if (professor.profileOrigin === 'discovery') {
    return sourceFetched
      ? `OpenAlex publication records and public metadata support this profile. ${ADVISING_EVIDENCE_CAVEAT}`
      : 'Publication evidence comes from OpenAlex. Confirm current affiliation and supervision with the university.';
  }

  if (!sourceFetched) {
    return 'The page did not return readable metadata. No publications, methods, activity, network, or advising evidence were inferred from the URL.';
  }

  return 'Only page-level metadata was captured for this manual profile. Publications, methods, activity, network, advising history, and availability remain unverified.';
}

function buildEvidence({
  studentProfile,
  professor,
  overlappingMethods,
  recentPublications,
  matchedKeywords,
  distinctCoauthors,
  distinctVenues,
}: {
  studentProfile: StudentProfile;
  professor: Professor;
  overlappingMethods: string[];
  recentPublications: Publication[];
  matchedKeywords: string[];
  distinctCoauthors: string[];
  distinctVenues: string[];
}) {
  const evidence: string[] = [];

  if (matchedKeywords.length > 0) {
    evidence.push(`Topic overlap is visible in public research keywords such as ${matchedKeywords.join(', ')}.`);
  } else if (professor.bio || professor.publications.length > 0) {
    evidence.push(`Topic fit is inferred from the public bio, department, and publication language in ${professor.fullName}'s profile.`);
  } else {
    evidence.push('No verified topic or publication evidence was available for this manual profile.');
  }

  if (overlappingMethods.length > 0) {
    evidence.push(`Methods fit is supported by overlapping methods: ${overlappingMethods.join(', ')}.`);
  } else if (studentProfile.methods.length > 0) {
    evidence.push('Methods fit is weaker because your preferred methods are not strongly visible in the public publication record.');
  }

  if (recentPublications.length > 0) {
    evidence.push(`Recent activity is backed by ${recentPublications.length} publication${recentPublications.length === 1 ? '' : 's'} since ${CURRENT_YEAR - 2}.`);
  }

  if (distinctCoauthors.length > 0 || distinctVenues.length > 0) {
    evidence.push(`Network signal comes from ${distinctCoauthors.length} visible co-author${distinctCoauthors.length === 1 ? '' : 's'} across ${Math.max(distinctVenues.length, 1)} venue${distinctVenues.length === 1 ? '' : 's'}.`);
  }

  return evidence.slice(0, 4);
}

function buildCaveats({
  professor,
  preview,
  overlappingMethods,
  matchedKeywords,
  recentPublications,
}: {
  professor: Professor;
  preview?: SourcePreview;
  overlappingMethods: string[];
  matchedKeywords: string[];
  recentPublications: Publication[];
}) {
  const caveats: string[] = [];

  if (!professor.sourceFetched && !preview?.fetched) {
    caveats.push('No readable faculty or lab page metadata was available, so part of this profile is inferred from structured public records only.');
  }

  if (overlappingMethods.length === 0) {
    caveats.push('Method fit should be checked manually because the public publication record does not strongly expose your preferred methods.');
  }

  if (matchedKeywords.length === 0) {
    caveats.push('Topic overlap is more indirect here and depends on broader bio and publication language, not a tight keyword match.');
  }

  if (recentPublications.length === 0) {
    caveats.push('Recent activity looks thin in the current public record, so recency may be understated.');
  }

  caveats.push(buildLimitation(professor, preview));

  return unique(caveats).slice(0, 3);
}

function buildDimensionEvidence({
  dimension,
  studentProfile,
  professor,
  overlappingMethods,
  matchedKeywords,
  recentPublications,
  distinctCoauthors,
  distinctVenues,
}: {
  dimension: ScoreAuditDimension;
  studentProfile: StudentProfile;
  professor: Professor;
  overlappingMethods: string[];
  matchedKeywords: string[];
  recentPublications: Publication[];
  distinctCoauthors: string[];
  distinctVenues: string[];
}) {
  switch (dimension) {
    case 'topic':
      return matchedKeywords.length > 0
        ? [`Matched topic keywords: ${matchedKeywords.join(', ')}.`]
        : ['Topic score uses overlap between the student profile and public bio/publication language.'];
    case 'methods':
      return overlappingMethods.length > 0
        ? [`Overlapping methods: ${overlappingMethods.join(', ')}.`]
        : ['No direct method overlap was found in the current publication metadata.'];
    case 'trajectory':
      return recentPublications.length > 0
        ? [`${recentPublications.length} recent publication${recentPublications.length === 1 ? '' : 's'} since ${CURRENT_YEAR - 2}.`]
        : ['No recent publications were visible in the current public record.'];
    case 'activity':
      return [`${professor.publications.length} indexed publication${professor.publications.length === 1 ? '' : 's'} were available for scoring.`];
    case 'network':
      return [`${distinctCoauthors.length} visible co-author${distinctCoauthors.length === 1 ? '' : 's'} across ${distinctVenues.length} venue${distinctVenues.length === 1 ? '' : 's'}.`];
    case 'advisingEvidence':
      return [
        professor.highlights?.length
          ? `Public advising/activity signals include: ${professor.highlights.slice(0, 2).join(' ')}`
          : 'No explicit public advising signal was available; score uses lab visibility and academic activity only.',
        ADVISING_EVIDENCE_CAVEAT,
      ];
    case 'careerAlignment':
      return [`Career goal "${studentProfile.careerGoal}" is scored from topic, methods, activity, network, and public advising/activity signals.`];
    case 'sourceConfidence':
      return [professor.sourceSummary ?? 'Source confidence uses profile origin, public URLs, and metadata fetch status.'];
    case 'identityConfidence':
      return professor.identityResolution?.evidence.length
        ? professor.identityResolution.evidence
        : ['Identity confidence uses available public identifiers, institution context, and publication evidence.'];
    default:
      return [];
  }
}

function buildDimensionCaveats({
  dimension,
  professor,
  overlappingMethods,
  matchedKeywords,
  recentPublications,
}: {
  dimension: ScoreAuditDimension;
  professor: Professor;
  overlappingMethods: string[];
  matchedKeywords: string[];
  recentPublications: Publication[];
}) {
  const caveats: string[] = [];

  if (dimension === 'methods' && overlappingMethods.length === 0) {
    caveats.push('Preferred methods are not strongly visible in public publication metadata.');
  }

  if (dimension === 'topic' && matchedKeywords.length === 0) {
    caveats.push('Topic fit is indirect and should be checked against recent papers manually.');
  }

  if ((dimension === 'trajectory' || dimension === 'activity') && recentPublications.length === 0) {
    caveats.push('Recent activity may be understated if public source coverage is incomplete.');
  }

  if (dimension === 'advisingEvidence') {
    caveats.push(ADVISING_EVIDENCE_CAVEAT);
  }

  if (dimension === 'sourceConfidence' && (professor.sourceConfidence ?? 0) < 0.65) {
    caveats.push('Source confidence is limited by sparse or heuristic metadata.');
  }

  if (dimension === 'identityConfidence') {
    caveats.push(...(professor.identityResolution?.warnings ?? []));
  }

  return unique(caveats);
}

function buildMissingEvidence({
  professor,
  overlappingMethods,
  matchedKeywords,
  recentPublications,
}: {
  professor: Professor;
  overlappingMethods: string[];
  matchedKeywords: string[];
  recentPublications: Publication[];
}) {
  return unique([
    !professor.urls.orcid ? 'No ORCID identifier was linked.' : '',
    !professor.sourceSummary?.toLowerCase().includes('semantic scholar') ? 'No Semantic Scholar confirmation was available.' : '',
    !(professor.urls.faculty || professor.urls.lab) ? 'No faculty or lab page URL was available.' : '',
    overlappingMethods.length === 0 ? 'Preferred methods were not directly visible.' : '',
    matchedKeywords.length === 0 ? 'Direct topic keyword overlap was limited.' : '',
    recentPublications.length === 0 ? 'Recent publications were not visible in the indexed record.' : '',
    professor.identityResolution?.confidence === 'low' ? 'Identity confidence is low.' : '',
  ].filter(Boolean));
}

function buildSourceAgreement(professor: Professor) {
  const sources = professor.identityResolution?.matchedSources ?? [];
  const agreements: string[] = [];

  if (sources.includes('openalex') && sources.includes('orcid')) {
    agreements.push('OpenAlex and ORCID both support this identity.');
  }

  if (sources.includes('openalex') && sources.includes('semantic_scholar')) {
    agreements.push('OpenAlex and Semantic Scholar both support this identity.');
  }

  if (sources.includes('faculty_page')) {
    agreements.push('A public faculty, lab, or personal page is attached to the profile.');
  }

  if (agreements.length === 0 && sources.length > 0) {
    agreements.push(`Available source coverage: ${sources.join(', ')}.`);
  }

  return agreements;
}

function buildManualVerificationSuggestions(professor: Professor, missingEvidence: string[]) {
  const suggestions = [
    'Check the professor or lab website for current students, active projects, and whether applications are open.',
    'Review the last 2-3 publications manually for topic and methods fit.',
    'Verify current affiliation on the institution website before outreach.',
  ];

  if (professor.profileOrigin === 'user') {
    suggestions.unshift('Confirm this manual URL profile against OpenAlex, ORCID, or an official institution page.');
  }

  if (missingEvidence.some((item) => item.includes('ORCID'))) {
    suggestions.push('Search for an ORCID record if identity confirmation matters for this candidate.');
  }

  return unique(suggestions).slice(0, 5);
}

function buildDisplayBand(fitScore: number, evidenceConfidenceScore: number) {
  if (evidenceConfidenceScore < 45) {
    return 'insufficient_evidence' as const;
  }

  if (fitScore < 55) {
    return 'low_fit' as const;
  }

  if (fitScore >= 75 && evidenceConfidenceScore >= 75) {
    return 'high_fit_high_confidence' as const;
  }

  if (fitScore >= 75) {
    return 'high_fit_medium_confidence' as const;
  }

  if (evidenceConfidenceScore >= 75) {
    return 'medium_fit_high_confidence' as const;
  }

  return 'medium_fit_medium_confidence' as const;
}

function buildEvidenceConfidenceScore({
  professor,
  sourceFetched,
  recentPublications,
  overlappingMethods,
}: {
  professor: Professor;
  sourceFetched: boolean;
  recentPublications: Publication[];
  overlappingMethods: string[];
}) {
  const identityScore = identityConfidenceToScore(professor.identityResolution?.confidence ?? 'low');
  const sourceConfidenceScore = Math.round((professor.sourceConfidence ?? 0.5) * 100);
  const sourceCount = professor.identityResolution?.matchedSources.length ?? 0;
  const sourceAgreementScore = clamp(sourceCount * 18, 20, 96);
  const recencyScore = clamp((recentPublications.length / Math.max(professor.publications.length, 1)) * 100, 20, 95);
  const affiliationScore = professor.institution && !/not available|independent research institute/i.test(professor.institution) ? 85 : 45;
  const publicationVolumeScore = clamp(professor.publications.length * 12, 20, 92);
  const manualPenalty = professor.profileOrigin === 'user' ? 12 : 0;
  const duplicatePenalty = professor.identityResolution?.possibleDuplicateIds.length ? 14 : 0;
  const metadataPenalty = sourceFetched ? 0 : 6;
  const methodBoost = overlappingMethods.length > 0 ? 3 : 0;

  return Math.round(clamp(
    sourceConfidenceScore * 0.25
      + identityScore * 0.25
      + sourceAgreementScore * 0.15
      + recencyScore * 0.12
      + affiliationScore * 0.1
      + publicationVolumeScore * 0.08
      + methodBoost
      - manualPenalty
      - duplicatePenalty
      - metadataPenalty,
    25,
    97,
  ));
}

function buildScoreAudit({
  studentProfile,
  professor,
  subscores,
  sourceConfidenceScore,
  identityConfidenceScore,
  overlappingMethods,
  matchedKeywords,
  recentPublications,
  distinctCoauthors,
  distinctVenues,
  fitScore,
}: {
  studentProfile: StudentProfile;
  professor: Professor;
  subscores: MatchResult['subscores'];
  sourceConfidenceScore: number;
  identityConfidenceScore: number;
  overlappingMethods: string[];
  matchedKeywords: string[];
  recentPublications: Publication[];
  distinctCoauthors: string[];
  distinctVenues: string[];
  fitScore: number;
}): ScoreAudit {
  const effectiveWeights = buildEffectivePreferenceWeights(studentProfile);
  const totalWeight = effectiveWeights.reduce((sum, entry) => sum + entry.effectiveWeight, 0);
  const weightedInputs: ScoreAuditInput[] = effectiveWeights.map((entry) => {
    const dimension = dimensionFromSubscoreKey(entry.subscoreKey);
    const weight = Number((entry.effectiveWeight / Math.max(totalWeight, 1)).toFixed(4));
    const rawScore = subscores[entry.subscoreKey];

    return {
      dimension,
      rawScore,
      weight,
      weightedContribution: Number((rawScore * weight).toFixed(2)),
      evidence: buildDimensionEvidence({
        dimension,
        studentProfile,
        professor,
        overlappingMethods,
        matchedKeywords,
        recentPublications,
        distinctCoauthors,
        distinctVenues,
      }),
      caveats: buildDimensionCaveats({
        dimension,
        professor,
        overlappingMethods,
        matchedKeywords,
        recentPublications,
      }),
    };
  });

  weightedInputs.push({
    dimension: 'sourceConfidence',
    rawScore: sourceConfidenceScore,
    weight: 0,
    weightedContribution: 0,
    evidence: buildDimensionEvidence({
      dimension: 'sourceConfidence',
      studentProfile,
      professor,
      overlappingMethods,
      matchedKeywords,
      recentPublications,
      distinctCoauthors,
      distinctVenues,
    }),
    caveats: buildDimensionCaveats({
      dimension: 'sourceConfidence',
      professor,
      overlappingMethods,
      matchedKeywords,
      recentPublications,
    }),
  });

  weightedInputs.push({
    dimension: 'identityConfidence',
    rawScore: identityConfidenceScore,
    weight: 0,
    weightedContribution: 0,
    evidence: buildDimensionEvidence({
      dimension: 'identityConfidence',
      studentProfile,
      professor,
      overlappingMethods,
      matchedKeywords,
      recentPublications,
      distinctCoauthors,
      distinctVenues,
    }),
    caveats: buildDimensionCaveats({
      dimension: 'identityConfidence',
      professor,
      overlappingMethods,
      matchedKeywords,
      recentPublications,
    }),
  });

  const missingEvidence = buildMissingEvidence({
    professor,
    overlappingMethods,
    matchedKeywords,
    recentPublications,
  });

  return {
    scoreVersion: SCORE_VERSION,
    weightedInputs,
    missingEvidence,
    sourceAgreement: buildSourceAgreement(professor),
    sourceConflicts: professor.identityResolution?.warnings ?? [],
    finalReason: `Fit score ${fitScore} is the weighted sum of deterministic fit dimensions. Evidence confidence is reported separately and does not directly claim mentorship quality.`,
    manualVerificationSuggestions: buildManualVerificationSuggestions(professor, missingEvidence),
  };
}

function buildExplanation(professor: Professor, match: MatchResult) {
  const strongest = match.strongestSignals.map((signal) => formatDimensionLabel(signal));
  const strongestClause = strongest.length === 2
    ? `${strongest[0]} and ${strongest[1]}`
    : strongest[0];
  const leadEvidence = match.evidence[0] ?? 'The public profile provides enough structured evidence for a directional fit estimate.';
  const supportEvidence = match.evidence[1] ?? '';
  const caution = match.caveats[0] ?? '';

  return `${professor.fullName} ranks strongest on ${strongestClause} for your current research profile. Fit score: ${match.fitScore}; evidence confidence: ${match.evidenceConfidenceScore}. ${leadEvidence}${supportEvidence ? ` ${supportEvidence}` : ''}${caution ? ` Main caveat: ${caution}` : ''}`;
}

export function buildProfessorProfile(urlInput: string, preview: SourcePreview | undefined, studentProfile: StudentProfile): Professor {
  const url = new URL(urlInput);
  const institution = 'Not verified';
  const sourceType = preview?.sourceType ?? inferSourceType(url);
  const fullName = sourceType === 'ORCID' && preview?.fetched && preview.title ? preview.title : inferName(url, preview);
  const sourceDescription = preview?.description?.trim();
  const sourceHeadings = unique(preview?.headings.map((heading) => heading.trim()).filter(Boolean) ?? []);
  const sourceConfidence = clamp((preview?.sourceReliability ?? 0.32) * (preview?.fetched ? 0.6 : 0.45), 0.2, 0.55);

  const professor: Professor = {
    id: crypto.randomUUID(),
    fullName,
    institution,
    department: 'Not established from this source',
    profileOrigin: 'user',
    retrievedAt: preview?.retrievedAt,
    claims: preview?.fetched && preview.retrievedAt && preview.title ? [{
      label: 'Page title', value: preview.title, source: urlInput, retrievedAt: preview.retrievedAt,
      extraction: 'Public metadata', confidence: 'low', conflict: false,
    }] : [],
    sourceType,
    sourceConfidence,
    sourceSummary: preview?.fetchNote
      ?? `${sourceType} page-level metadata only. No publication, method, advising, or activity record was inferred from the URL.`,
    sourceFetched: preview?.fetched ?? false,
    highlights: sourceHeadings.length > 0
      ? [`Visible page sections: ${sourceHeadings.slice(0, 3).join(', ')}.`]
      : [],
    urls: {
      personal: sourceType === 'Personal Website' ? urlInput : undefined,
      scholar: sourceType === 'Google Scholar' ? urlInput : undefined,
      orcid: sourceType === 'ORCID' ? urlInput : undefined,
      faculty: sourceType === 'Faculty Page' ? urlInput : undefined,
      lab: sourceType === 'Lab Page' ? urlInput : undefined,
    },
    bio: sourceDescription,
    publications: [],
  };

  return {
    ...professor,
    identityResolution: buildIdentityResolution(professor, {
      matchedSources: sourceType === 'ORCID' ? ['orcid', 'manual_url'] : ['manual_url'],
      evidence: [`Manual URL source type detected as ${sourceType}. No external identity or publication record was assumed.`],
      warnings: ['Confirm identity, affiliation, publications, methods, and current advising availability before outreach.'],
    }),
  };
}

// Explicit booleans replay the legacy and Phase 3 models for offline comparisons.

export function computeMatch(studentProfile: StudentProfile, inputProfessor: Professor, preview?: SourcePreview, hybrid?: boolean): MatchResult {
  const professor: Professor = {
    ...inputProfessor,
    identityResolution: buildIdentityResolution(inputProfessor),
  };
  const sourceFetched = preview?.fetched ?? professor.sourceFetched ?? false;
  const studentTokens = tokenize(buildTextPool([
    studentProfile.field,
    studentProfile.researchInterests,
    studentProfile.interestTags?.join(' '),
    studentProfile.careerGoal,
    studentProfile.methods.join(' '),
  ]));
  const professorTokens = tokenize(buildTextPool([
    professor.bio,
    professor.department,
    professor.highlights?.join(' '),
    ...professor.publications.flatMap((publication) => [publication.title, publication.abstract, publication.keywords.join(' ')]),
  ]));

  const studentMethodSet = new Set(studentProfile.methods);
  const professorMethodSet = new Set(professor.publications.flatMap((publication) => publication.methods));
  const overlappingMethods = [...studentMethodSet].filter((method) => professorMethodSet.has(method));
  const methodUnion = new Set([...studentMethodSet, ...professorMethodSet]);

  const recentPublications = professor.publications.filter((publication) => publication.year >= CURRENT_YEAR - 2);
  const distinctCoauthors = unique(professor.publications.flatMap((publication) => publication.coauthors ?? []));
  const distinctVenues = unique(professor.publications.map((publication) => publication.venue).filter(Boolean) as string[]);
  const publicationKeywords = unique(professor.publications.flatMap((publication) => publication.keywords));
  const matchedKeywords = publicationKeywords.filter((keyword) =>
    tokenize(keyword).some((token) => studentTokens.includes(token)),
  ).slice(0, 3);

  const hasPublicationEvidence = professor.publications.length > 0;
  const hasProfileLanguage = professorTokens.length > 0;
  const subscores: MatchResult['subscores'] = {
    topic: hasProfileLanguage ? Math.round(clamp(overlapScore(studentTokens, professorTokens) * 115, 0, 96)) : 0,
    methods: professorMethodSet.size > 0
      ? Math.round(clamp((overlappingMethods.length / Math.max(methodUnion.size, 1)) * 130, 0, 95))
      : 0,
    trajectory: hasPublicationEvidence
      ? Math.round(clamp((recentPublications.length / professor.publications.length) * 100 + overlapScore(studentTokens, tokenize(recentPublications.map((publication) => publication.title).join(' '))) * 30, 0, 94))
      : 0,
    activity: hasPublicationEvidence ? Math.round(clamp((recentPublications.length / 4) * 100, 0, 96)) : 0,
    network: hasPublicationEvidence
      ? Math.round(clamp((distinctCoauthors.length / 8) * 60 + (distinctVenues.length / 5) * 40, 0, 93))
      : 0,
    mentorship: professor.profileOrigin === 'user'
      ? 0
      : Math.round(clamp((professor.highlights?.length ?? 0) * 18 + (professor.sourceType === 'Lab Page' ? 22 : 12) + (recentPublications.length * 4), 0, 91)),
    careerAlignment: 0,
  };

  subscores.careerAlignment = scoreCareerAlignment(studentProfile.careerGoal, subscores);

  const fitScore = scoreOverall(studentProfile, subscores);
  const sourceConfidenceScore = Math.round((professor.sourceConfidence ?? 0.5) * 100);
  const identityConfidenceScore = identityConfidenceToScore(professor.identityResolution?.confidence ?? 'low');
  const evidenceConfidenceScore = buildEvidenceConfidenceScore({
    professor,
    sourceFetched,
    recentPublications,
    overlappingMethods,
  });
  const overallScore = fitScore;
  const confidence = evidenceConfidenceScore / 100;
  const displayBand = buildDisplayBand(fitScore, evidenceConfidenceScore);
  const limitation = buildLimitation(professor, preview);
  const rankedSignals = (Object.entries(subscores) as Array<[MatchDimensionKey, number]>).sort((left, right) => right[1] - left[1]);
  const strongestSignals = rankedSignals.slice(0, 2).map(([key]) => key);
  const weakestSignal = rankedSignals[rankedSignals.length - 1]?.[0] ?? 'topic';
  const evidence = buildEvidence({
    studentProfile,
    professor,
    overlappingMethods,
    recentPublications,
    matchedKeywords,
    distinctCoauthors,
    distinctVenues,
  });
  const caveats = buildCaveats({
    professor,
    preview,
    overlappingMethods,
    matchedKeywords,
    recentPublications,
  });
  const scoreAudit = buildScoreAudit({
    studentProfile,
    professor,
    subscores,
    sourceConfidenceScore,
    identityConfidenceScore,
    overlappingMethods,
    matchedKeywords,
    recentPublications,
    distinctCoauthors,
    distinctVenues,
    fitScore,
  });

  const match: MatchResult = {
    professorId: professor.id,
    overallScore,
    fitScore,
    evidenceConfidenceScore,
    displayBand,
    subscores,
    explanation: '',
    evidence,
    caveats,
    strongestSignals,
    weakestSignal,
    confidence,
    limitation,
    scoreAudit,
  };

  const gated = hybrid === undefined;
  const { weightedInputs, score, recentTopic, ...assessment } = assess(studentProfile, professor, new Date().getFullYear(), gated);
  match.assessment = assessment;
  match.explanation = buildExplanation(professor, match);
  if (hybrid !== false) {
    match.fitScore = match.overallScore = score;
    match.subscores.topic = assessment.topic;
    if (gated) match.subscores.trajectory = recentTopic;
    match.subscores.methods = assessment.methods ?? 0;
    match.displayBand = buildDisplayBand(score, evidenceConfidenceScore);
    match.strongestSignals = weightedInputs.filter(row => row.weightedContribution > 0)
      .sort((a, b) => b.weightedContribution - a.weightedContribution).map(row => row.dimension as MatchDimensionKey);
    match.weakestSignal = assessment.methods !== null && assessment.methods < assessment.topic ? 'methods' : 'topic';
    match.evidence = weightedInputs.flatMap(row => row.evidence);
    match.explanation = assessment.group + ' · ' + (match.evidence[0] ?? 'No matching publication evidence.');
    match.scoreAudit = { ...scoreAudit, scoreVersion: gated ? 'topic-gated-3' : HYBRID_VERSION, weightedInputs: [...weightedInputs,...scoreAudit.weightedInputs.filter(row=>['sourceConfidence','identityConfidence'].includes(row.dimension))],
      finalReason: 'Publication alignment for ' + assessment.year + '. Only topics and recorded methods contribute. ' + match.explanation };
  }
  return match;
}
