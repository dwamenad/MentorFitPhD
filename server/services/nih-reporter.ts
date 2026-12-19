import { readThroughCache } from './cache.js';
import { fetchJsonWithPolicy } from './http.js';

type ReporterInvestigator = {
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  full_name?: string;
};

type ReporterProject = {
  fiscal_year?: number;
  award_amount?: number;
  project_title?: string;
  principal_investigators?: ReporterInvestigator[];
};

type ReporterResponse = {
  meta?: { properties?: { URL?: string } };
  results?: ReporterProject[];
};

export type NihFundingEvidence = {
  activeProjectCount: number;
  mostRecentFiscalYear: number;
  totalAwardAmount?: number;
  projectTitles: string[];
  reporterUrl?: string;
};

type ResearcherTarget = { id: string; fullName: string };

const NIH_REPORTER_URL = 'https://api.reporter.nih.gov/v2/projects/search';
const NIH_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENRICHED_RESEARCHERS = 15;

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((part) => part.length > 1)
    .join(' ')
    .trim();
}

function nameParts(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    first_name: parts[0] ?? fullName,
    last_name: parts.at(-1) ?? fullName,
  };
}

function projectMatchesResearcher(project: ReporterProject, researcher: ResearcherTarget) {
  const target = normalizeName(researcher.fullName);
  const targetParts = target.split(' ');
  const targetFirst = targetParts[0];
  const targetLast = targetParts.at(-1);

  return (project.principal_investigators ?? []).some((investigator) => {
    const investigatorName = normalizeName(
      investigator.full_name
        ?? [investigator.first_name, investigator.middle_name, investigator.last_name].filter(Boolean).join(' '),
    );
    const investigatorParts = investigatorName.split(' ');

    return investigatorName === target
      || (investigatorParts[0] === targetFirst && investigatorParts.at(-1) === targetLast);
  });
}

function buildEvidence(projects: ReporterProject[], reporterUrl?: string): NihFundingEvidence | null {
  if (projects.length === 0) {
    return null;
  }

  const projectTitles = [...new Set(projects.map((project) => project.project_title?.trim()).filter(Boolean) as string[])].slice(0, 3);
  const totalAwardAmount = projects.reduce((sum, project) => sum + (project.award_amount ?? 0), 0);
  const fiscalYears = projects.map((project) => project.fiscal_year).filter((year): year is number => typeof year === 'number');

  return {
    activeProjectCount: projects.length,
    mostRecentFiscalYear: Math.max(...fiscalYears),
    totalAwardAmount: totalAwardAmount > 0 ? totalAwardAmount : undefined,
    projectTitles,
    reporterUrl: reporterUrl?.replace(/^https:\/reporter\.nih\.gov\//, 'https://reporter.nih.gov/'),
  };
}

/**
 * ScienceDex publishes its funding views from NIH RePORTER/ExPORTER. We query the
 * authoritative public NIH endpoint directly and retain ScienceDex as methodology attribution.
 */
export async function fetchNihFundingEvidence(researchers: ResearcherTarget[]) {
  const targets = researchers.slice(0, MAX_ENRICHED_RESEARCHERS);
  if (targets.length === 0) {
    return new Map<string, NihFundingEvidence>();
  }

  return readThroughCache({
    namespace: 'nih-reporter-funding-v2',
    key: targets.map((target) => `${target.id}:${normalizeName(target.fullName)}`).sort().join('|'),
    ttlMs: NIH_CACHE_TTL_MS,
    loader: async () => {
      const response = await fetchJsonWithPolicy<ReporterResponse>(
        NIH_REPORTER_URL,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            criteria: {
              pi_names: targets.map((target) => nameParts(target.fullName)),
              include_active_projects: true,
            },
            include_fields: ['ProjectNum', 'ProjectTitle', 'AwardAmount', 'FiscalYear', 'PrincipalInvestigators'],
            limit: 500,
          }),
        },
        { timeoutMs: 8_000, retries: 1 },
      );

      const projects = response.results ?? [];
      const evidence = new Map<string, NihFundingEvidence>();
      targets.forEach((target) => {
        const result = buildEvidence(projects.filter((project) => projectMatchesResearcher(project, target)), response.meta?.properties?.URL);
        if (result) {
          evidence.set(target.id, result);
        }
      });

      return [...evidence.entries()];
    },
  }).then((entries) => new Map(entries));
}
