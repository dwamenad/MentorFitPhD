# Researcher discovery review, December 29, 2026

[Phase 2 preview](https://mentorfit-2zqzumlds-dwamenads-projects.vercel.app) · Production remains on Phase 1.

## Retrieval results

The same 500 historical targets from waves 7–11 cover 32 US institutions and 13 fields. Scores count strict normalized name and campus matches. Topic searches exclude grants and publication candidates from credited hits. The national searches use only the field and US restriction. Scoped searches require university faculty evidence and use the school as a filter. These are local retrieval checks, not a representative sample or a judgment of relevance.

| Search | Phase 1 | Phase 2 |
|---|---:|---:|
| Unique exact faculty match on first US name page | 148 | 151 |
| University-filtered topic, first 150 | 121 | 131 |
| National topic, first 40 | 2 | 3 |
| National topic, first 150 | 7 | 8 |

No previously credited hit disappeared in these four checks. Gains were concentrated in economics. Separate screening of 54 unused names from university directory captures across eight universities and five fields returned nine exact matches, three scoped matches and zero national hits at either cutoff. This convenience sample has uneven field sizes and does not satisfy the independent release audit.

## Evidence and limits

The department supplement grew from 6,655 to 7,119 records across 97 additional or revisited source pages at 38 universities. Of the 464 additions, 70 already had a matching campus and name on a generic roster. All 464 returned the expected source in local exact and university-filtered field searches. The protected preview returned the correct profile and source for one sampled import per campus. These checks test known listings. They cannot verify current appointments or mentorship availability.

The local author cache expired and the anonymous OpenAlex refresh returned HTTP 429. The fallback now also checks independently dated US bylines for literal topic phrases and spelling variants. Expired rows are excluded. The final preview returned 21 live US publication results for artificial intelligence. A successful query does not prove comprehensive coverage.

## Reproduction and release status

Run with Node 22 from the repository root. The diagnosis files and review artifacts live locally under output/benchmark. Keep the evaluation cohort separate from ingestion.

```sh
node --import tsx tools/evaluation/replay-faculty.ts output/benchmark/phase2/replay.json output/benchmark/wave{7,8,9,10,11}/after/diagnosis.json
```

The final run passed TypeScript, 116 application tests, 15 campus extraction tests and 136 light and dark browser tests. Desktop and phone preview checks passed. The refreshed local registry passed SQLite integrity checks.

The [pre-release audit](researcher-pipeline.md#pre-release-audit) remains blocked. An independent reviewer must assess at least 100 new targets and their timed retrieval. The 200 shuffled faculty cards in output/benchmark/phase2/blind-review.html support a separate relevance review. They cannot measure missed researchers. The most important remaining work is discovering missing department directories and verifying profiles at underrepresented campuses.
