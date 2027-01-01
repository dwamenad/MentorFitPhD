# Bulk faculty enrichment and discovery comparison

[Paired results and source links](bulk-discovery.csv) · [Frozen sample](../tools/evaluation/us-bulk-sources.json)

## What changed locally

| Measure | Before | After |
|---|---:|---:|
| Faculty listings | 87,670 | 91,386 |
| US listings | 79,563 | 83,279 |
| Profiles with individual research evidence | 4,962 | 5,654 |
| Profiles with extracted interests | 4,907 | 5,291 |
| Profiles with attached publications | 497 | 889 |
| Author–paper links | 1,825 | 4,896 |
| Distinct publication identifiers | 1,812 | 4,814 |
| Searchable OpenAlex author leads | 65,718 | 95,961 |

The university crawl and cached profile scan added 3,696 named pages and 20 roster entries across 116 US campuses. One sampled profile lookup per campus passed. Oregon Health & Science University accounts for 1,919 additions. These checks do not independently validate every appointment. Directory totals count listings. Author leads can overlap the faculty directory and do not establish supervision or recruiting.

The OpenAlex sampler fetched the first 100 works and 100 authors for each of 197 institutions before deduplication. The author pool comparison replays the previous snapshot and new snapshot at evaluation time, so expiry affects the totals. Anonymous cursor continuation returned HTTP 401. Basic institution and ORCID queries succeeded. A subsequent HTTP 429 interrupted the second ORCID pass after 12 new identifiers, leaving 236 without a dedicated batch. Cached work and institution records can still provide evidence for those people.

Of 617 campus or Crossref identity candidates, 249 passed the ORCID ownership, name, campus and publication checks across 71 campuses. Another 221 had missing or conflicting author IDs, 140 lacked a matching campus byline, five lacked a matching publication and two lacked an eligible profile. The 249 are automated matches. The separate registry's stricter university-only comparison reported 15 corroborated links and is not additive. After removing duplicate titles and IDs, OpenAlex contributed 1,773 additional paper links. OpenAlex evidence ages out after 30 days. Campus profile evidence expires after 180 days.

## What the benchmark measures

The sample contains 100 distinct professors from seven official US department rosters. First and last name keys and profile URLs were checked against prior evaluation sets. The same universities appeared in earlier testing. Each discipline is represented by one university, so campus and field effects cannot be separated. The sample was frozen before the import and its SHA-256 was verified before replay.

| Hits out of 100 | Before | After |
|---|---:|---:|
| Exact name and campus on first faculty name page | 29 | 29 |
| Expanded faculty topic with campus filter | 25 | 25 |
| US topic, first 40 faculty results | 0 | 0 |
| US topic, first 150 faculty results | 0 | 0 |
| Separate author pool, matching name and campus | 2 | 3 |

All four faculty searches had zero gains and zero losses. Only three targets had individual research evidence in either run. Seventy-one were missing at the expected campus under their normalized name. A broad national discipline search is a demanding known-person test and does not measure the relevance of everyone returned. Hybrid discovery including separate publication leads also produced zero national hits.

The author pool initially gained Andrea Young and lost David Stuart because the system affiliation displaced the campus. An unscoped tie-break now prefers a mapped campus for identical author IDs and names when neither record has papers. It restored the lost lead. This change was informed by the evaluation. The final three author matches require independent verification and do not count as faculty hits.

## Resume and reproduce

Use Node 22 and Python with lxml and requests. Keep the existing local SQLite database, campus pages, batch manifest and API caches. The OpenAlex script respects stored cooldowns. Resume only after the provider allows requests. It skips completed ORCID groups.

```sh
python3 tools/bulk-openalex.py
python3 tools/link-openalex.py
python3 tools/export-openalex-candidates.py
python3 tools/researcher-registry.py
npm run lint && npm test && npm run build
```

To refresh institution samples, run `python3 tools/bulk-openalex.py campuses`. For campus expansion use `tools/refresh-departments.py --fetch --rounds 2`, review the candidate diff before applying it, then run `tools/profile-sections.py` and preview `node --import tsx tools/expand-named-profiles.ts` before adding `--apply`. Re-export the roster, scan campus research, resolve campus DOIs, rebuild campus research and run `tools/resolve-researchers.py` before the next ORCID batch.

The local baseline and job logs are under `output/benchmark/bulk`. The sample SHA-256 is `7b63d046b076ddab4797a93f8e42fc039526586c30712a753fc7eaec63f496ea`.

```sh
d=output/benchmark/bulk
f=tools/evaluation/us-bulk-sources.json
node --import tsx tools/evaluation/replay-faculty.ts "$d/after.json" "$f"
node --import tsx tools/evaluation/bulk-comparison.ts "$f" "$d/hybrid-after.json"
node --import tsx tools/evaluation/research-coverage.ts "$f"
python3 tools/evaluation/compare-bulk.py
```
