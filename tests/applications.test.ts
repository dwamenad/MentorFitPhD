import test from 'node:test';
import assert from 'node:assert/strict';
import { application, addPaper, draft, exportText } from '../src/lib/applications';
import { mergeDiscoveredProfessors } from '../src/lib/recommendations';
import { normalizeWorkspaceState, getShortlistLimit, MAX_COMPARISON_SIZE } from '../src/lib/workspace';
import { RANKING_EVALUATION_FIXTURES } from './fixtures/ranking-evaluation';

const { profile, professors: { strong } } = RANKING_EVALUATION_FIXTURES[0];

test('legacy saved ids survive normalization and refresh preserves notes and archived citations', () => {
  const saved = normalizeWorkspaceState({ professors: [strong], studentProfile: profile, shortlistIds: [strong.id, 'gone'],
    discoveryMeta: null, updatedAt: '', comparisonIds: [], matches: [] });
  assert.deepEqual(saved.shortlistIds, [strong.id]);
  assert.equal(application(saved.professors[0]).stage, 'Exploring');
  const paper = { ...strong.publications[0], id: 'https://openalex.org/W123' };
  const p = { ...strong, application: { ...addPaper(strong, paper, 'Methods'), notes: 'Meet Monday' } };
  const [fresh] = mergeDiscoveredProfessors([p], [{ ...strong, publications: [] }], [p.id]);
  assert.equal(fresh.application?.notes, 'Meet Monday');
  assert.equal(fresh.application?.papers[0].title, paper.title);
  assert.equal(addPaper(fresh, paper, 'Test').papers.length, 1);
  assert.ok(getShortlistLimit(null) > MAX_COMPARISON_SIZE);
  assert.equal(MAX_COMPARISON_SIZE, 4);
});

test('CSV protects formulas and quotes multiline notes, reports retain exact sources', () => {
  const p = { ...strong, application: { ...application(strong), tags: '=1+2', notes: 'Line "one",\nline two' } };
  const csv = exportText([p], true);
  assert.ok(csv.includes("'=1+2"));
  assert.ok(csv.includes('"Line ""one"",\nline two"'));
  assert.ok(exportText([p], false).includes(strong.urls.faculty!));
  assert.equal(draft({ ...p, publications: [] }, profile), '');
});
