# US discovery evaluation

Run a separate local guest server with Node 22, then run these commands from the repository root. The benchmark uses a new Playwright context for each topic. It makes no production writes.

```sh
PORT=3311 BIND_HOST=127.0.0.1 APP_URL=http://127.0.0.1:3311 npm run dev
# In another terminal
node tools/evaluation/run-us.mjs output/benchmark/new
node tools/evaluation/score-us.mjs output/benchmark/new
node tools/evaluation/blind-review.mjs output/benchmark/new
```

## Interpretation

The original 100 are a development set. Faculty descriptions were curated from those sources, so their recall is a regression check only. The extra 20 were selected separately and left out of the import. They are a small diagnostic sample across the same ten subjects. Once these results have guided development, draw another untouched sample before making claims.

Score exact US topic queries on rendered cards. Compare initial results and expanded results with additional leads off, then record the optional leads separately. Accept only unique given name and surname matches with compatible middle names and the selected campus. Inspect ambiguous records and differing sources manually. A missing card is a retrieval miss, not proof of directory absence. Grant recipients do not establish a faculty appointment. The original benchmark retains Richard Thaler in the denominator for comparability. Chicago Booth lists him as emeritus at https://www.chicagobooth.edu/faculty/emeriti/richard-h-thaler so the supplemental import excludes him.

## Release checks

Require at least 80% default and 95% expanded recall in untouched evaluation data, no confirmed wrong identities, and independent relevance review. No pass is claimed here. For external review provide only blind-review.html. Reviewers inspect the public source for each shuffled result, without rank or benchmark membership, record their reasoning and export ratings. Separate direct research, adjacent work, unrelated work, identity mistakes and insufficient evidence. Compute direct / returned for each field and report missing slots separately. Adjudicate disagreements before reporting precision. The supplemental corroboration CSV is a search aid only. A link means a second URL on the university domain had name tokens near the start of a search result and the literal field phrase within the first 850 normalized characters. Co-occurrence can be incidental. Missing links do not indicate irrelevance.

## US enrichment and fresh cohort

From the repository root, use Python 3.12 with requests and lxml. The crawler reads the existing .cache/rosters snapshots and writes .cache/profile-refresh. Scope comes from us-schools.json, with no topic filter. These are bounded batches, not an exhaustive census.

```sh
python3 tools/enrich-us.py discover 22
python3 tools/enrich-us.py expand
python3 tools/enrich-us.py compile
# Inspect proposed.json under .cache/profile-refresh before replacing the local snapshot
python3 tools/enrich-us.py release
python3 tests/profile-extract.py
```

The expand phase samples up to eight links per additional campus. Use expand --offline-sitemaps to reuse cached sitemaps (profile requests still run). The release step builds server/faculty/us-profiles.json.gz and a campus coverage.csv under .cache/profile-refresh. Preserve cache modification dates as they supply profile check dates. An extracted interest never establishes a doctoral appointment or an opening.

Restart the local server after changing the snapshot. Keep the frozen university targets out of ingestion and ranking. Use a new output directory per run.

```sh
PORT=3311 node tools/evaluation/run-us.mjs output/benchmark/fresh-run --fresh
node tools/evaluation/score-us.mjs output/benchmark/fresh-run
node tools/evaluation/blind-review.mjs output/benchmark/fresh-run
```

On 2026-12-27 both local runs found 1/100 at each depth. The single match moved from rank 13 to 14. Keep the 182-card relevance review separate from recall scoring. A reviewer must still assess sources and identities. Treat this cohort as seen for subsequent changes.

### Continue a cached crawl

Run each command separately from the project root. The numeric limit is per campus. A queue can include URLs blocked by robots policies, unreachable pages and failed requests. Pending counts are not expected faculty counts.

```sh
python3 tools/enrich-us.py frontier
python3 tools/enrich-us.py resume 2 departments
python3 tools/enrich-us.py frontier
python3 tools/enrich-us.py resume 4 linked queue extra
python3 tools/enrich-us.py compile
# Review the proposed names, sources and descriptions before refreshing local data.
python3 tools/enrich-us.py release review
```

The frontier step follows cached links to same-campus directories and potential faculty pages. Rebuild it after fetching directories. Resume deduplicates URLs per campus, skips complete cache pairs and puts previous attempts after untried pages. The review step creates .cache/profile-refresh/project-review.csv. Name and institution matches are candidates only. Check the award, appointment and specific research focus against the university profile before adding a reviewed link in server/faculty/us-index.ts. An award retains its grant classification and expiration. The supplemental URL requires a current profile, exact campus, full name and award URL.

The search index expands selected spelling variants, technical abbreviations and synonymous phrases within a query. It keeps the surrounding qualifiers. Broader fields and narrower subtopics remain directional. Changes to this vocabulary should be evaluated on unseen queries.

## Diagnose missed US results

Run `node --import tsx tools/evaluation/diagnose-us.ts output/benchmark/local-retrieval-fresh` against a complete fresh browser run with the same code, date and snapshots. The local diagnostic reads the frozen targets only after querying each topic. It writes diagnosis.json alongside the browser scores. The full rank precedes the result cap, faculty reservations and UI reordering. Campus and compatible name checks identify candidates for review. A grant-only candidate is not a verified faculty appointment. Inspect differing names, URLs and sources before making claims about identity.

On December 28 the interim snapshot had 10 faculty candidates, 26 project-only candidates and 64 missing campus/name combinations. Before revisions only six candidates entered the uncapped ranking, including two broad-field leads. After revisions 16 entered, 11 fell outside the selection, three were visible initially and another two appeared from projects after expansion. The original development set moved from 91 to 90 initially and stayed at 98 expanded. The older 20-person holdout returned zero initially and one expanded. These are diagnostic results. This cohort informed vocabulary and ranking changes and is no longer an independent test. Draw an untouched sample for any release decision.

## Independent cohort, December 28, 2026

Run the local guest server, then run `node tools/evaluation/run-us.mjs output/benchmark/new-independent --independent`. Run score-us.mjs and diagnose-us.ts on that directory as above. The frozen input is us-independent.json, with role and directory provenance in us-independent-sources.json. Its SHA-256 is 7f9632fd0d8a48b61e0757713a076a7b746ec600b9b49e4ecdbacf722bcd95ea.

The sample uses 17 public university directories at 12 US institutions. Selection used listed professor roles and a deterministic ordering of profile URLs by SHA-256 with prefix independent-v3:. Each field contributed ten people, split evenly where two directories were used. The runner rejects repeat first/last name pairs and profile URLs across the 100 development, 20 holdout and 100 earlier fresh targets. The sample was frozen before scoring and stayed outside the import. Seven subjects carry over. Anthropology, economics and sociology replace computational psychiatry, behavioral economics and environmental psychology. This clustered sample measures retrieval of department or area members and cannot estimate national coverage or confirm doctoral supervision.

The baseline returned zero in all modes. The December 28 local snapshot returned 1 initially and 3 expanded or inclusive. All three URLs matched the reference profiles at Western Michigan University. None of those three URLs came from the recovered batch. The rebuilt snapshot also included pages from the concurrent older queue. Of 100 targets, 87 lacked a compatible campus/name candidate, 6 had no eligible topic match, and 4 matched below the cutoff. Do not use these targets to tune ingestion or ranking and then claim an independent evaluation.

### Additional local diagnostics

Pass `--second-page` to run-us.mjs to capture the next page with additional leads where available. score-us.mjs reports its page-relative rank separately. Count the union by target across columns, never the sum of page counts. Existing diagnosis stages refer to the first expanded page. After running diagnose-us.ts, run `python3 tools/evaluation/audit-coverage.py output/benchmark/next-independent` against the matching crawl cache to check exact URL discovery. The audit reads the evaluation output and writes crawl-audit.json alongside it. Never feed these URLs back into the crawler.

### Fourth cohort, December 28

Use `node tools/evaluation/run-us.mjs output/benchmark/expanded-wave4 --wave4 --second-page` with the local guest server. Run score-us.mjs, diagnose-us.ts and lookup-us.ts in that order on the same folder and snapshot, using Node with `--import tsx` for TypeScript. The independent label in scores.csv denotes a held-out run. The output directory and sample distinguish this cohort from the previous independent cohort.

Frozen us-wave4.json SHA-256 is 514b147ecb06dcf4af69a98abb442de59664684fc8f709b2b203f29a40d922e1. The sources file records each name, campus domain, profile, listed role and directory. We used ten official directories with enough eligible linked names to take ten each, ordered by SHA-256 of "wave4:" plus absolute profile URL. Excluded earlier first/last pairs and profile URLs, lecturers, emeriti, visiting and adjunct titles. Distribution is Stanford 50, MIT 20, Princeton 20, Yale 10. This convenience sample spans ten disciplines at four research universities and is unsuitable for a national estimate. A listed appointment does not establish advising availability. The discovery process never reads these fixtures. Do not use this cohort for training, seed URLs or future claims of unseen performance.

### Campus discovery

Use a Python environment with requests and lxml and the local .cache/rosters and .cache/profile-refresh stores. Run `python tools/discover-departments.py --fetch` for two bounded waves. Each wave collects at most six new links per eligible campus, obeying the existing robots and rate-limit handling. Archive wave manifests before a new campaign, preserving previously downloaded pages. Use `python tools/index-campus-pages.py` to index cached pages with multiple professor titles. Preview using `python tools/department-candidates.py`, review department-candidates.csv and run with --snapshot for a local snapshot. Review losses from ambiguous evidence as well as additions. Run `python tests/campus-discovery.py` and `python tests/profile-extract.py` offline.

Use `python tools/seed-campuses.py` for campuses without cached pages. It skips shared domains and uses the same crawl rules for the homepages and two more levels of academic links. This is a bounded discovery pass. Some institutions require more levels, have department hosts outside the registered campus hostname, or prevent automated access. An institutional homepage is insufficient evidence for a professor listing.

Run `python tools/evaluation/wave4-evidence.py` on the frozen cache to count the source hosts and URL paths reached. Compare imported records separately with `node --import tsx tools/evaluation/check-department-import.ts path/to/prior.gz path/to/import-check.json`. This smoke test selects one added name per campus and checks for the same source through the directory search. Never treat it as a test of unseen professors.

### Fifth cohort

Run run-us.mjs with a new output directory, --wave5 and --second-page. Use score-us.mjs, diagnose-us.ts and lookup-us.ts on that output with the matching local snapshot. The runner checks all 420 earlier targets for duplicate normalized first and last names or profile links. The SHA-256 of us-wave5.json is b6464cac969b208298fa4d72de3bb2d4595a5889aca9d41c7374decd40df81ff.

The ten official directory URLs, listed titles and individual profiles are in us-wave5-sources.json. Eligible linked names with professor titles were ordered within directory by SHA-256 of "wave5:" plus the full profile URL. Exclusions include lecturers, emeriti, visiting, adjunct, retired, former, courtesy and an unrelated landscape architecture appointment. The cohort includes professors of practice. Directory membership is a proxy for broad subject relevance and does not establish graduate supervision. It covers Duke (40), Yale (30), Ohio State (20) and Wisconsin–Madison (10). This is a convenience sample across four research universities. Baseline and mapped runs reuse the frozen sample. No names in these files are input to the map or identity pipeline.
