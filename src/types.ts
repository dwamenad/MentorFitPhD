import type { SupportedCountryCode } from './lib/countries.js';

export type CareerGoal = 'Academic' | 'Industry' | 'Policy' | 'Other';
export type ProfessorSourceType = 'Google Scholar' | 'ORCID' | 'Faculty Page' | 'Lab Page' | 'Personal Website';
export type DiscoverySourceStatus = 'success' | 'degraded' | 'skipped';
export type UserPlan = 'free' | 'pro';
export type SubscriptionStatus = 'inactive' | 'checkout_pending' | 'active' | 'trialing' | 'past_due' | 'canceled';
export type PreferencePresetId = 'balanced' | 'topic-first' | 'methods-first' | 'advisor-fit' | 'career-focused' | 'custom';
export type MatchDimensionKey = 'topic' | 'methods' | 'trajectory' | 'activity' | 'network' | 'mentorship' | 'careerAlignment';
export type ReadinessItemStatus = 'ready' | 'attention' | 'todo';
export type IdentitySource = 'openalex' | 'orcid' | 'semantic_scholar' | 'faculty_page' | 'nih_reporter' | 'manual_url';
export type IdentityConfidence = 'high' | 'medium' | 'low';
export type DisplayBand =
  | 'high_fit_high_confidence'
  | 'high_fit_medium_confidence'
  | 'medium_fit_high_confidence'
  | 'medium_fit_medium_confidence'
  | 'low_fit'
  | 'insufficient_evidence';
export type ScoreAuditDimension =
  | 'topic'
  | 'methods'
  | 'trajectory'
  | 'activity'
  | 'network'
  | 'advisingEvidence'
  | 'careerAlignment'
  | 'sourceConfidence'
  | 'identityConfidence';

export interface StudentProfile {
  directoryIds?: string[];
  indexFilters?: import('./lib/index-filters').IndexFilters;
  directoryQuery?: string;
  directoryMore?: boolean;
  directoryOffset?: number;
  browseOnly?: boolean;
  doctoralOnly?: boolean;
  primaryTopic?: string;
  entryTerm?: string;
  entryYear?: number;
  degree?: 'PhD';
  id: string;
  name: string;
  field: string;
  researchInterests: string;
  methods: string[];
  interestTags?: string[];
  preferencePreset?: PreferencePresetId;
  preferredCountries: SupportedCountryCode[];
  careerGoal: CareerGoal;
  preferences: {
    topicOverlap: number;
    methodsOverlap: number;
    trajectory: number;
    activity: number;
    network: number;
    mentorship: number;
    careerAlignment: number;
  };
}

export interface EvidenceClaim {
  label: string;
  value: string;
  source: string;
  retrievedAt: string;
  extraction: string;
  confidence: 'low' | 'medium' | 'high';
  conflict: boolean;
}

export interface Professor {
  candidateEvidence?: 'author'|'publication'|'topic'|'related'|'semantic';
  directory?: import('./lib/faculty-index').Supervisor & { expiry?: string };
  application?: import('./lib/applications').Application;
  awardRecords?: import('./lib/award-records').AwardResult[];
  claims?: EvidenceClaim[];
  aliases?: string[];
  institutionId?: string;
  affiliationHistory?: { institution: string; years: number[] }[];
  reportedRole?: string;
  retrievedAt?: string;
  retainedFromPreviousSearch?: boolean;
  id: string;
  fullName: string;
  institution: string;
  department: string;
  country?: string;
  countryCode?: string;
  profileOrigin?: 'discovery' | 'user';
  sourceType?: ProfessorSourceType;
  sourceConfidence?: number;
  sourceSummary?: string;
  sourceFetched?: boolean;
  highlights?: string[];
  urls: {
    personal?: string;
    scholar?: string;
    orcid?: string;
    faculty?: string;
    lab?: string;
  };
  bio?: string;
  publications: Publication[];
  fundingEvidence?: FundingEvidence;
  identityResolution?: IdentityResolution;
}

export interface FundingEvidence {
  source: 'nihReporter';
  attribution: 'ScienceDex methodology';
  activeProjectCount: number;
  mostRecentFiscalYear: number;
  totalAwardAmount?: number;
  projectTitles: string[];
  reporterUrl?: string;
  caveat: string;
}

export interface Publication {
  versions?: string[];
  id: string;
  title: string;
  abstract?: string;
  year: number;
  venue?: string;
  keywords: string[];
  methods: string[];
  coauthors?: string[];
}

export interface MatchResult {
  assessment?: Pick<ReturnType<typeof import('./lib/alignment').assess>, 'group' | 'role' | 'geography' | 'opportunity' | 'year' | 'methods' | 'topic' | 'sustained' | 'recentDirect' | 'directCount' | 'unassessed'>;
  professorId: string;
  overallScore: number;
  fitScore: number;
  evidenceConfidenceScore: number;
  displayBand: DisplayBand;
  subscores: Record<MatchDimensionKey, number>;
  explanation: string;
  evidence: string[];
  caveats: string[];
  strongestSignals: MatchDimensionKey[];
  weakestSignal: MatchDimensionKey;
  confidence: number;
  limitation?: string;
  scoreAudit: ScoreAudit;
}

export interface IdentityResolution {
  confidence: IdentityConfidence;
  matchedSources: IdentitySource[];
  identifiers: {
    openAlexId?: string;
    orcidId?: string;
    semanticScholarId?: string;
  };
  evidence: string[];
  warnings: string[];
  possibleDuplicateIds: string[];
}

export interface ScoreAuditInput {
  dimension: ScoreAuditDimension;
  rawScore: number;
  weight: number;
  weightedContribution: number;
  evidence: string[];
  caveats: string[];
}

export interface ScoreAudit {
  scoreVersion: string;
  weightedInputs: ScoreAuditInput[];
  missingEvidence: string[];
  sourceAgreement: string[];
  sourceConflicts: string[];
  finalReason: string;
  manualVerificationSuggestions: string[];
}

export interface WorkspaceState {
  studentProfile: StudentProfile | null;
  professors: Professor[];
  matches: MatchResult[];
  discoveryMeta: DiscoveryMeta | null;
  shortlistIds: string[];
  comparisonIds: string[];
  updatedAt: string;
}

export interface DiscoverySourceMeta {
  source: 'openAlex' | 'orcid' | 'semanticScholar' | 'facultyPages' | 'nihFunding';
  status: DiscoverySourceStatus;
  detail: string;
}

export interface DiscoveryMeta {
  expanded?: boolean;
  queryCount?: number;
  poolSize?: number;
  directoryPage?: number;
  resultPages?:number;
  publicationCount?:number;
  directoryCount?:number;
  generatedAt: string;
  candidateCount: number;
  resultCount: number;
  sources: DiscoverySourceMeta[];
}

export interface SuccessStory {
  id: string;
  author: string;
  field: string;
  story: string;
  outcome: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  provider: 'password' | 'google' | 'hybrid';
  plan: UserPlan;
  subscriptionStatus: SubscriptionStatus;
  shortlistCount: number;
  comparisonCount: number;
}

export interface AuthConfig {
  facultyIndex?: boolean;
  brazilIndex?: boolean;
  accountsEnabled?: boolean;
  googleOAuthEnabled: boolean;
  stripeBillingEnabled: boolean;
  proPriceLabel: string;
}

export interface ReadinessItem {
  id: string;
  label: string;
  status: ReadinessItemStatus;
  detail: string;
  action?: string;
}

export interface ReadinessCategory {
  id: string;
  label: string;
  items: ReadinessItem[];
}

export interface ReadinessReport {
  generatedAt: string;
  app?: {
    version: string;
    buildTimestamp: string | null;
  };
  environment: {
    appEnv?: string;
    nodeEnv: string;
    appUrl: string;
    publicAppUrl?: string;
    port: string;
    dataStore: string;
    persistenceDriver?: 'file' | 'postgres';
  };
  diagnostics?: {
    database?: {
      connected: boolean;
      migrationStatus: string;
      detail: string;
      missingTables: string[];
    };
    session?: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: string;
      ttlSeconds: number;
    };
    cache?: {
      driver: string;
      status: string;
    };
    externalApis?: Record<string, string>;
  };
  launchBlockers?: string[];
  warnings?: string[];
  summary: {
    ready: number;
    attention: number;
    todo: number;
  };
  categories: ReadinessCategory[];
}
