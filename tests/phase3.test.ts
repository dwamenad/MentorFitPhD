import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDiscoveryQueries, diversify } from '../server/services/openalex';
import { getCurrentEmployment } from '../server/services/orcid';
import { mergeProfessorPool } from '../src/lib/recommendations';
import { computeMatch } from '../src/lib/mentor-engine';
import { RANKING_EVALUATION_FIXTURES as fixtures } from './fixtures/ranking-evaluation';

const { profile, professors: { strong, weak } } = fixtures[0];

test('bounded expansion uses topic facets, redacts email and diversifies institutions', () => {
  const input = { ...profile, researchInterests: 'neuroeconomics trust decision making social learning person@example.com', interestTags: [] };
  const first = buildDiscoveryQueries(input);
  const more = buildDiscoveryQueries(input, true);
  assert.ok(first.length <= 3 && more.length > first.length && more.length <= 5);
  assert.ok(!more.join(' ').includes('person'));
  assert.match(more.join(' '), /value based/);
  const authors = diversify(Array.from({ length: 265 }, (_, i) => ({
    authorId: String(i), institutionHints: [i === 64 ? 'B' : 'A'], countryHints: [],
    displayName: 'Test Author', score: 265 - i, matchedWorks: [],
  })));
  assert.equal(authors.length, 250);
  assert.equal(authors[2].authorId, '64');
});

test('names and papers cannot override conflicting author IDs, even with shared ORCID', () => {
  for (const urls of [{}, strong.urls]) {
    const people = mergeProfessorPool([strong], { ...strong, urls, id: 'openalex-A123' });
    assert.equal(people.length, 2);
    assert.ok(people.every(p => p.identityResolution?.possibleDuplicateIds.length));
  }
  assert.equal(getCurrentEmployment({ 'activities-summary': { employments: {
    'affiliation-group': [{ summaries: [{ 'employment-summary': { 'end-date': {year: 2015} } }] }],
  } } }), undefined);
});

test('manual and discovered sparse papers get identical experimental fit without invented methods', () => {
  const record = { ...strong, publications: [{ ...strong.publications[0], methods: [] }] };
  const match = computeMatch(profile, record, undefined, true);
  const manual = computeMatch(profile, { ...record, profileOrigin: 'user' }, undefined, true);
  assert.equal(match.fitScore, manual.fitScore);
  assert.equal(match.assessment?.methods, null);
  assert.equal(match.fitScore, match.subscores.topic);
  assert.ok(match.fitScore > 0);
  assert.equal(match.assessment?.role, 'Role unknown');
  assert.match(match.assessment!.opportunity, /unverified/);
  assert.deepEqual(match.scoreAudit, computeMatch(profile, record, undefined, true).scoreAudit);
  assert.notEqual(match.scoreAudit.scoreVersion, computeMatch(profile, record).scoreAudit.scoreVersion);
});

test('method-only overlap is explicit and network or activity cannot create experimental relevance', () => {
  const input = { ...profile, interestTags: [], researchInterests: 'neuroeconomics', methods: ['EEG'] };
  const paper = { ...weak.publications[0], title: 'Soil erosion', abstract: '', keywords: [], methods: ['EEG'] };
  const record = { ...weak, publications: [paper] };
  const score = (topicOverlap: number, methodsOverlap: number) => computeMatch({
    ...input, preferences: { ...profile.preferences, topicOverlap, methodsOverlap },
  }, record, undefined, true);
  assert.equal(score(20, 35).assessment?.group, 'Methods match');
  assert.ok(score(20, 35).fitScore > score(35, 20).fitScore);
  assert.equal(computeMatch(input, { ...record, publications: Array(20).fill({ ...paper, methods: ['Survey'] }) }, undefined, true).fitScore, 0);
  const interdisciplinary = computeMatch(input, { ...record, publications: [{ ...paper, title: 'Value based decision making' }] }, undefined, true);
  assert.ok(interdisciplinary.subscores.topic > 0);
});

test('experimental fit respects recency and strong versus hard negative separation in every discipline', () => {
  for (const fixture of fixtures) {
    const { strong, falsePositiveTrap } = fixture.professors;
    const score = (p: typeof strong) => computeMatch(fixture.profile, p, undefined, true).fitScore;
    assert.ok(score(strong) > score(falsePositiveTrap), fixture.id);
    assert.ok(score(strong) > score({ ...strong, publications: strong.publications.map(p => ({ ...p, year: 2000 })) }));
  }
});

test('generic publication words cannot establish specialized research methods', async () => {
  const { inferMethods } = await import('../server/discovery');
  assert.deepEqual(inferMethods('A network model of a monetary incentive delay task during a trial'), []);
  assert.deepEqual(inferMethods('fMRI, computational modeling, randomized controlled trials and social network analysis'),
    ['fMRI', 'Computational Modeling', 'RCTs', 'Social Network Analysis']);
});
