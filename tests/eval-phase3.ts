// Synthetic labels only. Cross-discipline records are distractors for this controlled test.
import { computeMatch } from '../src/lib/mentor-engine';
import { mergeProfessorPool } from '../src/lib/recommendations';
import { allFixtureProfessors, RANKING_EVALUATION_FIXTURES as cases } from './fixtures/ranking-evaluation';

// The manualOnly fixture carries the strong fixture's exact publications despite
// its URL-only description. Evaluate both the literal and metadata-only variants.
for (const metadataOnly of [false, true]) {
  const pool = cases.flatMap(allFixtureProfessors).map(p =>
    metadataOnly && p.profileOrigin === 'user' ? { ...p, publications: [] } : p);
  const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const dcg = (grades: number[]) => grades.reduce((total, grade, i) => total + (2 ** grade - 1) / Math.log2(i + 2), 0);
  const errors = cases.flatMap(({ professors: p }) => [
    mergeProfessorPool([p.strong], p.duplicate).length !== 1,
    mergeProfessorPool([p.strong], p.ambiguousDuplicate).length !== 2,
  ]);
  console.log({ dataset: 'synthetic-3.2', metadataOnly, queries: cases.length, records: pool.length, identityErrors: errors.filter(Boolean).length, identityPairs: errors.length, externalCalls: 0 });
  for (const hybrid of [false, true]) {
    const rows = cases.map(({ profile, professors: p, id }) => {
      const grade = (key: string) => (key === p.strong.id || (!metadataOnly && key === p.manualOnly.id)) ? 2 : [p.medium.id, p.stale.id].includes(key) ? 1 : 0;
      const rank = () => pool.map(person => ({ person, match: computeMatch(profile, person, undefined, hybrid) }))
        .sort((a, b) => b.match.fitScore - a.match.fitScore || a.person.id.localeCompare(b.person.id)).slice(0, 10);
      const start = performance.now();
      const top = rank();
      const ms = performance.now() - start;
      const repeat = rank();
      const labels = top.map(row => grade(row.person.id));
      const hits = labels.filter(Boolean).length;
      return { id, precision10: hits / 10, ndcg10: dcg(labels) / dcg(metadataOnly ? [2, 1, 1] : [2, 2, 1, 1]), poolRecall10: hits / (metadataOnly ? 3 : 4),
        stability: avg(top.map(({ person }, i) => Number(person.id === repeat[i].person.id))),
        sourceCoverage: avg(top.map(({ person }) => Number(person.sourceFetched))),
        fresh: avg(top.map(({ person }) => Number(person.publications.some(p => p.year >= new Date().getFullYear() - 2)))), ms };
    });
    console.log(hybrid ? 'local-hybrid-1' : 'baseline', Object.fromEntries(Object.keys(rows[0]).slice(1)
      .map(key => [key, avg(rows.map(row => Number(row[key as keyof typeof row]))).toFixed(4)])));
    console.log(rows.map(row => row.id + '=' + row.ndcg10.toFixed(3)).join(' '));
  }
}
