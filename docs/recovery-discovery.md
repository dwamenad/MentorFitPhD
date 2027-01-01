# Department discovery audit

The original 71 exact lookup misses clustered on seven departmental rosters. Six URLs were absent from the prior roster inventory. Those departments accounted for 59 misses across UCSB physics (16), Ohio State chemistry (16), Northwestern history (15), Duke economics (6), Notre Dame sociology (4) and Arizona anthropology (2). Purdue computer science accounted for 12 misses on a roster already captured. The inventory establishes where coverage broke down. It cannot establish the precise parser rejection for each historical record.

The refresh now follows faculty tabs and pagination within campus limits. It reads named professorships and nested role text, distinguishes topic links from neighboring people, and keeps a roster citation when a short profile path cannot establish identity. Multiple department sources can support a search. A department listing alone establishes neither doctoral supervision nor individual research interests. Grant-only duplicates yield to faculty listings.

All seven original department URLs were seeded during remediation. Five original names still have unresolved same-campus variants involving initials or nicknames. The [row comparison](recovery-discovery.csv) records the original miss context, source URLs and both runs. Exact is binary. Other columns give one-based result positions with zero for absent.

| Local search | Original 100 before → after | Fresh 100 before → after |
|---|---:|---:|
| Name and campus | 29 → 95 | 66 → 85 |
| Discipline with university and faculty filters, expanded | 25 → 95 | 50 → 81 |
| National discipline, first 40 | 0 → 2 | 5 → 2 |
| National discipline, first 150 | 0 → 2 | 9 → 7 |

The fresh sample was frozen before changes. It contains 100 distinct first/last name keys from 26 other US universities, screened against earlier cohorts by name and profile URL. These professors were new to evaluation. Their university pages were available in the crawler cache. This measures extraction and retrieval on known sites. It does not measure finding previously unknown university websites.

All previous fresh name and filtered hits survived. Nationally, three fell out of the first 40. Three fell out of the first 150 and one entered. The broader pool and preference for department and research evidence changed ordering. The experiment does not isolate their individual effects. Broad discipline queries cannot establish individual research fit. National recall remains unresolved.

## Local replay

Use the same snapshot and evaluation files for comparisons. Refreshing changes underlying sources. The historical baseline is preserved in the CSV.

```sh
node --import tsx tools/evaluation/replay-faculty.ts output/benchmark/recovery/replay.json tools/evaluation/us-bulk-sources.json tools/evaluation/us-recovery-sources.json
node --import tsx tools/evaluation/research-coverage.ts tools/evaluation/us-recovery-sources.json
.cache/extractenv/bin/python tests/department-evidence.py
npm test
```
