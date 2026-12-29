import test from 'node:test';
import assert from 'node:assert/strict';

import { buildProfessorProfile, computeMatch } from '../src/lib/mentor-engine';
import { mergeProfessorPool } from '../src/lib/recommendations';
import { buildRuntimeEnvReport } from '../server/services/env';
import { assertSafeExternalUrl } from '../server/services/http';
import { getPersistenceDriverName } from '../server/services/store';
import type { Professor, StudentProfile } from '../src/types';
import { allFixtureProfessors, RANKING_EVALUATION_FIXTURES } from './fixtures/ranking-evaluation';

function rank(profile: StudentProfile, professors: Professor[], version?:boolean) {
  return professors
    .map((professor) => ({
      professor,
      match: computeMatch(profile, professor, undefined, version),
    }))
    .sort((left, right) => right.match.overallScore - left.match.overallScore);
}

function withPreferences(profile: StudentProfile, preferences: Partial<StudentProfile['preferences']>): StudentProfile {
  return {
    ...profile,
    preferences: {
      ...profile.preferences,
      ...preferences,
    },
  };
}

test('strong matches rank above weak matches across all ranking fixtures', () => {
  for (const fixture of RANKING_EVALUATION_FIXTURES) {
    const rankings = rank(fixture.profile, allFixtureProfessors(fixture));
    const strongRank = rankings.findIndex((entry) => entry.professor.id === fixture.professors.strong.id);
    const weakRank = rankings.findIndex((entry) => entry.professor.id === fixture.professors.weak.id);

    assert.ok(strongRank !== -1, `${fixture.id}: strong match should be present`);
    assert.ok(weakRank !== -1, `${fixture.id}: weak match should be present`);
    assert.ok(strongRank < weakRank, `${fixture.id}: strong match should rank above weak match`);
  }
});

test('method matches affect ranking when method weight is high', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[0];
  const profile = withPreferences(fixture.profile, {
    topicOverlap: 5,
    methodsOverlap: 75,
    trajectory: 5,
    activity: 5,
    network: 5,
    mentorship: 5,
    careerAlignment: 0,
  });
  const methodsFirst = {
    ...fixture.professors.medium,
    id: 'method-heavy-match',
    fullName: 'Dr. Method Heavy',
    bio: 'Uses EEG fMRI computational modeling neuroimaging but studies adjacent perception questions.',
    publications: fixture.professors.medium.publications.map((publication) => ({
      ...publication,
      methods: profile.methods,
      keywords: ['perception', 'attention', 'behavior'],
    })),
  };
  const topicOnly = {
    ...fixture.professors.strong,
    id: 'topic-only-match',
    fullName: 'Dr. Topic Only',
    publications: fixture.professors.strong.publications.map((publication) => ({
      ...publication,
      methods: ['Qualitative Interviews'],
    })),
  };

  const rankings = rank(profile, [methodsFirst, topicOnly]);
  assert.equal(rankings[0].professor.id, topicOnly.id);
  assert.equal(rank(profile,[methodsFirst,topicOnly],false)[0].professor.id,methodsFirst.id);
});

test('topic matches affect ranking when topic weight is high', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[1];
  const profile = withPreferences(fixture.profile, {
    topicOverlap: 75,
    methodsOverlap: 5,
    trajectory: 5,
    activity: 5,
    network: 5,
    mentorship: 5,
    careerAlignment: 0,
  });
  const topicFirst = fixture.professors.strong;
  const methodsOnly = {
    ...fixture.professors.medium,
    id: 'methods-only-match',
    fullName: 'Dr. Methods Only',
    bio: 'Uses the right methods on unrelated institutions and media topics.',
    publications: fixture.professors.medium.publications.map((publication) => ({
      ...publication,
      keywords: ['media', 'institutions', 'discourse'],
      methods: profile.methods,
    })),
  };

  const rankings = rank(profile, [topicFirst, methodsOnly]);
  assert.equal(rankings[0].professor.id, topicFirst.id);
});

test('stale profiles receive lower activity scores than fresh profiles', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[2];
  const fresh = computeMatch(fixture.profile, fixture.professors.strong);
  const stale = computeMatch(fixture.profile, fixture.professors.stale);

  assert.ok(fresh.subscores.activity > stale.subscores.activity);
  assert.ok(fresh.evidenceConfidenceScore > stale.evidenceConfidenceScore);
});

test('manual URL-only profiles have lower evidence confidence than OpenAlex-backed profiles', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[3];
  const discovered = computeMatch(fixture.profile, fixture.professors.strong);
  const manualOnly = computeMatch(fixture.profile, fixture.professors.manualOnly);

  assert.ok(discovered.evidenceConfidenceScore > manualOnly.evidenceConfidenceScore);
  assert.equal(manualOnly.displayBand, manualOnly.evidenceConfidenceScore < 45 ? 'insufficient_evidence' : manualOnly.displayBand);
});

test('manual URL evaluation never invents publications or advising evidence', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[0];
  const professor = buildProfessorProfile(
    'https://example.edu/faculty/ada-researcher',
    {
      title: 'Ada Researcher | Example University',
      description: 'Public page metadata describes work on learning and attention.',
      headings: ['Research', 'Selected publications'],
      fetched: true,
      sourceType: 'Faculty Page',
      sourceReliability: 0.78,
    },
    fixture.profile,
  );
  const match = computeMatch(fixture.profile, professor);

  assert.equal(professor.publications.length, 0);
  assert.equal(professor.bio, 'Public page metadata describes work on learning and attention.');
  assert.equal(match.subscores.methods, 0);
  assert.equal(match.subscores.activity, 0);
  assert.equal(match.subscores.network, 0);
  assert.equal(match.subscores.mentorship, 0);
  assert.equal(match.displayBand, 'insufficient_evidence');
  assert.match(match.limitation ?? '', /Only page-level metadata was captured/i);
});

test('production persistence reporting matches the runtime driver and requires an explicit choice', () => {
  const previous = {
    APP_ENV: process.env.APP_ENV,
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    PERSISTENCE_DRIVER: process.env.PERSISTENCE_DRIVER,
  };

  try {
    process.env.APP_ENV = 'production';
    process.env.NODE_ENV = 'development';
    process.env.DATABASE_URL = 'postgres://mentorfit.invalid/test';
    delete process.env.PERSISTENCE_DRIVER;

    const report = buildRuntimeEnvReport();
    const driverItem = report.variables.find((entry) => entry.name === 'PERSISTENCE_DRIVER');

    assert.equal(getPersistenceDriverName(), 'postgres');
    assert.equal(driverItem?.status, 'missing');
    assert.ok(report.launchBlockers.some((blocker) => blocker.includes('PERSISTENCE_DRIVER')));

    process.env.PERSISTENCE_DRIVER = 'postgres';
    const explicitReport = buildRuntimeEnvReport();
    const explicitDriverItem = explicitReport.variables.find((entry) => entry.name === 'PERSISTENCE_DRIVER');

    assert.equal(explicitDriverItem?.status, 'present');
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});

test('duplicate profiles are merged or warned based on confidence', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[4];
  const highConfidenceMerge = mergeProfessorPool([fixture.professors.strong], fixture.professors.duplicate);
  assert.equal(highConfidenceMerge.length, 1);
  assert.ok(highConfidenceMerge[0].identityResolution?.evidence.some((entry) => entry.includes('Merged duplicate profile')));

  const ambiguous = mergeProfessorPool([fixture.professors.strong], fixture.professors.ambiguousDuplicate);
  assert.equal(ambiguous.length, 2);
  assert.ok(ambiguous.every((professor) => professor.identityResolution?.possibleDuplicateIds.length));
  assert.ok(ambiguous.every((professor) => professor.identityResolution?.warnings.some((warning) => warning.includes('duplicate'))));
});

test('advising evidence does not dominate the score by itself', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[5];
  const profile = withPreferences(fixture.profile, {
    topicOverlap: 10,
    methodsOverlap: 10,
    trajectory: 0,
    activity: 0,
    network: 0,
    mentorship: 80,
    careerAlignment: 0,
  });

  const rankings = rank(profile, [fixture.professors.strong, fixture.professors.falsePositiveTrap]);
  assert.equal(rankings[0].professor.id, fixture.professors.strong.id);
});

test('scoreAudit weighted contributions sum consistently with fit score', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[0];
  const match = computeMatch(fixture.profile, fixture.professors.strong);
  const contributionSum = match.scoreAudit.weightedInputs.reduce((sum, input) => sum + input.weightedContribution, 0);

  assert.ok(Math.abs(contributionSum - match.fitScore) <= 1);
  assert.ok(match.scoreAudit.weightedInputs.some((input) => input.dimension === 'sourceConfidence' && input.weight === 0));
  assert.ok(match.scoreAudit.weightedInputs.some((input) => input.dimension === 'identityConfidence' && input.weight === 0));
});

test('changing scoring weights changes rankings predictably', () => {
  const fixture = RANKING_EVALUATION_FIXTURES[0];
  const topicProfile = withPreferences(fixture.profile, {
    topicOverlap: 75,
    methodsOverlap: 5,
    trajectory: 5,
    activity: 5,
    network: 5,
    mentorship: 5,
    careerAlignment: 0,
  });
  const methodProfile = withPreferences(fixture.profile, {
    topicOverlap: 5,
    methodsOverlap: 75,
    trajectory: 5,
    activity: 5,
    network: 5,
    mentorship: 5,
    careerAlignment: 0,
  });
  const topicCandidate = {
    ...fixture.professors.strong,
    id: 'weight-topic-candidate',
    publications: fixture.professors.strong.publications.map((publication) => ({
      ...publication,
      methods: ['Qualitative Interviews'],
    })),
  };
  const methodCandidate = {
    ...fixture.professors.medium,
    id: 'weight-method-candidate',
    publications: fixture.professors.medium.publications.map((publication) => ({
      ...publication,
      methods: fixture.profile.methods,
      keywords: ['adjacent', 'general', 'behavior'],
    })),
  };

  assert.equal(rank(topicProfile, [topicCandidate, methodCandidate])[0].professor.id, topicCandidate.id);
  assert.equal(rank(methodProfile, [topicCandidate, methodCandidate])[0].professor.id, topicCandidate.id);
  assert.equal(rank(methodProfile, [topicCandidate, methodCandidate],false)[0].professor.id, methodCandidate.id);
});

test('manual profile ingestion rejects local and private network URLs', async () => {
  await assert.rejects(() => assertSafeExternalUrl('http://127.0.0.1/profile'));
  await assert.rejects(() => assertSafeExternalUrl('http://[::1]/profile'));
  await assert.rejects(() => assertSafeExternalUrl('http://10.42.0.9/profile'));
  await assert.rejects(() => assertSafeExternalUrl('https://localhost/profile'));
  await assert.rejects(() => assertSafeExternalUrl('https://example.com:8443/profile'));
});

test('manual ingestion rejects reserved networks and credentialed URLs', async () => {
  for (const url of ['https://192.0.2.1', 'https://[2001:db8::1]', 'https://user:pass@8.8.8.8']) {
    await assert.rejects(assertSafeExternalUrl(url));
  }
});

test('manual metadata does not invent an institution based on a domain', () => {
  const professor = buildProfessorProfile('https://example.edu/people/123', undefined, RANKING_EVALUATION_FIXTURES[0].profile);
  assert.equal(professor.institution, 'Not verified');
});

test('priority weights normalize predictably and preserve balanced fallback', async () => {
  const { normalizeWeights, getPreferencePreset } = await import('../src/lib/profile-config');
  const balanced = getPreferencePreset('balanced').weights;
  const weights = { ...balanced, topicOverlap: 44 };
  const normalized = normalizeWeights(weights);
  assert.equal(Object.values(normalized).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(normalizeWeights(normalized), normalized);
  assert.deepEqual(normalizeWeights(Object.fromEntries(Object.keys(weights).map(k => [k, 0])) as typeof weights), balanced);
});

test('conflicting persistent identifiers defeat a reused workspace key',()=>{
  const person=RANKING_EVALUATION_FIXTURES[4].professors.strong;
  const first={...person,urls:{...person.urls,orcid:'https://orcid.org/0000-0002-1825-0097'}};
  const second={...person,fullName:'Other researcher',urls:{...person.urls,orcid:'https://orcid.org/0000-0001-5109-3700'}};
  const pool=mergeProfessorPool([first],second);
  assert.equal(pool.length,1);
  assert.equal(pool[0].fullName,first.fullName);
  assert.equal(pool[0].urls.orcid,first.urls.orcid);
  assert.ok(pool[0].identityResolution?.warnings.some(w=>w.includes('duplicate')));
});
