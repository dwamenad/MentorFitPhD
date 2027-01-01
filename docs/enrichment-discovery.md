# Campus research and discovery evaluation

[Individual results and source URLs](enrichment-discovery.csv) · [Frozen cohort](../tools/evaluation/us-enrichment-sources.json)

The original 87,426 listings were enumerated across five countries. This pass used US campus pages. It added 186 department profiles and 58 directory-only listings. Three existing Alaska Anchorage psychology records were retained after checking the department's alternate directory URLs. Recheck these if regenerating the supplement. A lookup smoke test on one new departmental listing per affected campus passed 13 of 13. This measures retrieval, not appointment accuracy.

Of 87,670 final listings, 4,962 have a campus research record. 4,907 carry interests and 497 have publications, with overlap. 746 profiles have 1,593 interest entries beyond the previously indexed fields and independent profile text, counted by string comparison. These are not necessarily distinct scientific concepts. 1,825 author-paper links cover 1,812 distinct DOIs. Links require a campus profile, a DOI on the page and a matching Crossref given name and surname with compatible middle initials when available. Errors remain possible. These are partial publication lists capped at eight DOI candidates per person. The remaining profiles have not been comprehensively enriched. A research match does not confer supervision, funding or intake status.

## Retrieval

The sample uses 100 previously untested names from seven cached official US rosters. Exclusions covered prior US benchmark names (first and last), URLs and local audit sets. Each field comes from one campus. The names are new to the evaluation, but campuses can recur and the results cannot estimate national recall. These broad discipline queries measure directory retrieval. They do not test detailed publication relevance. No evaluation file feeds the enrichment or expansion pipeline.

| Local stage | Exact name | Campus + topic | US first 40 | US first 150 |
|---|---:|---:|---:|---:|
| Initial checkout | 27 | 25 | 1 | 2 |
| Concurrent directory merge 5cf88f6 | 33 | 31 | 1 | 3 |
| Research enrichment | 33 | 31 | 1 | 3 |
| Enrichment and expansion | 33 | 31 | 1 | 3 |

Exact lookup checks the first name page and requires a unique normalized name and institution hit. Campus queries use expanded faculty-only results. National queries exclude grant matches when scoring. Zero in a rank column means absent. Only 33 names matched the faculty index at their target campus, and three had research records. Further work should prioritize missing campus departments and measure subfield retrieval separately. Do not attribute the concurrent change to enrichment.

## Reproduction

Use Node 22 and Python with requests and lxml. Preserve the existing campus cache. Run the first two commands to reproduce the local evaluation. The remaining commands refresh the snapshot with live requests and can change the numbers.

```sh
node --import tsx tools/evaluation/replay-faculty.ts /tmp/discovery-results.json tools/evaluation/us-enrichment-sources.json
node --import tsx tools/evaluation/research-coverage.ts tools/evaluation/us-enrichment-sources.json

mkdir -p .cache
node --import tsx tools/export-research-roster.ts
python3 tools/refresh-research.py 4
python3 tools/enrich-us.py compile
python3 tools/campus-research.py --scan
python3 tools/resolve-campus-dois.py 2500
python3 tools/campus-research.py
npm run lint && npm test && npm run build
```

Frozen cohort SHA-256 is `44b7abd6769ba46be76b5bf0f1a804e69fa1af053dcadd74f359ed090f2ffb5a`.
