import type { Professor, ScoreAuditInput, StudentProfile } from '../types.js';
import { intent, terms } from './research-intent.js';

export const HYBRID_VERSION = 'local-hybrid-1';

export function assess(profile: StudentProfile, professor: Professor, year: number) {
  const { topics, related } = intent(profile);
  const aliases = related.map(phrase => terms(phrase));
  const requested = [...new Set(profile.methods.map(method => method.toLowerCase()))];
  const hits = new Set<string>();
  const paperScores = professor.publications.map(paper => {
    const words = new Set(terms([paper.title, ...paper.keywords, paper.abstract].join(' ')));
    const direct = topics.filter(term => words.has(term));
    const indirect = aliases.filter(phrase => phrase.every(term => words.has(term)))
      .map(phrase => phrase.join(' '));
    const methods = paper.methods.filter(method => requested.includes(method.toLowerCase()));
    methods.forEach(method => hits.add(method.toLowerCase()));
    const coverage = (direct.length + 0.5 * indirect.length) / Math.max(1, topics.length);
    const freshness = paper.year > 0 && year - paper.year > 3 ? 0.8 : 1;
    return { paper, direct, indirect, methods, score: Math.min(1, coverage) * freshness };
  }).sort((a, b) => b.score - a.score);
  const supporting = paperScores.filter(item => item.score > 0).slice(0, 3);
  const topic = Math.round(100 * (supporting[0]?.score ?? 0) +
    (100 - 100 * (supporting[0]?.score ?? 0)) * supporting.slice(1).reduce((sum, p) => sum + 0.1 * p.score, 0));
  const knownMethods = requested.length > 0 && paperScores.some(item => item.paper.methods.length);
  const methods = knownMethods ? Math.round(100 * hits.size / requested.length) : null;
  const { topicOverlap, methodsOverlap } = profile.preferences;
  const total = Math.max(0, topicOverlap) + Math.max(0, methodsOverlap);
  const methodWeight = methods === null || !total ? 0 : Math.max(0, methodsOverlap) / total;
  const weightedInputs: ScoreAuditInput[] = [
    { dimension: 'topic', rawScore: topic, weight: 1 - methodWeight, weightedContribution: topic * (1 - methodWeight),
      evidence: supporting.map(({ paper, direct, indirect, score }) =>
        paper.title + ' (' + (paper.year || 'date unknown') + ') · ' + [...direct, ...indirect.map(word => word + ' (related)')].join(', ') + ' · ' + score.toFixed(3)),
      caveats: ['Best paper plus support from up to two more. Related terms count half. Papers older than three years count 80%.'] },
    { dimension: 'methods', rawScore: methods ?? 0, weight: methodWeight, weightedContribution: (methods ?? 0) * methodWeight,
      evidence: paperScores.filter(p => p.methods.length).map(p => p.paper.title + ' · ' + p.methods.join(', ')),
      caveats: knownMethods ? ['Coverage of requested methods.'] : ['No preference or no recorded methods. Weight redistributed to topic.'] },
  ];
  const group = topic > 0 ? 'Topic match' : hits.size ? 'Methods match' : 'Exploratory';
  const countries = profile.preferredCountries ?? [];
  const geography = !countries.length ? 'Unrestricted' : !professor.countryCode ? 'Location unknown'
    : countries.some(code => code === professor.countryCode) ? 'Within region' : 'Outside selected region';
  const role = professor.reportedRole || 'Role unknown';
  return {
    group, geography, role, year, topic, methods, weightedInputs,
    score: Math.round(weightedInputs.reduce((sum, row) => sum + row.weightedContribution, 0)),
    opportunity: [
      'Recruiting ' + [profile.entryTerm, profile.entryYear].filter(Boolean).join(' ') + ' unverified',
      professor.fundingEvidence?.activeProjectCount ? 'NIH project recorded' : 'Funding unknown',
      'Program, lab openings and career outcomes unverified',
    ].join(' · '),
  };
}
