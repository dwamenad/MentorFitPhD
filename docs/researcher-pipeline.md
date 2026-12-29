# Local campus and researcher pipeline

Use the same Python 3.12 environment with requests and lxml as the existing crawler. Run commands from the repository root. The crawl artifacts, registry, and exports remain local. No evaluation fixture is a source for any ingestion command.

## Campus discovery

Run `python tools/campus-map.py --fetch` after the seed and directory passes. It follows links under unique registered campus hosts to academic catalogs, schools, departments, directories and numeric pagination. Three bounded passes select at most three new URLs per campus per pass. The crawler retains its campus scope, robots rules and pause on 429. The map records the first observed parent, link label, type, fetch status and saved time. It is a partial crawl graph, not a census of departments.

The manifests under `.cache/profile-refresh/campus-wave-map-*.json` are reused on restart. Review fetch-outcomes.jsonl for interrupted downloads. Existing manifests are replayed without requesting them again. Archive manifests before creating a new campaign. Run without --fetch to regenerate campus-map.json offline from existing manifests. Run `python tools/department-candidates.py` for the review CSV. Use --snapshot for the local compressed catalog after review. Keep the previous file for rollback.

## Author ingestion

Run `python tools/institution-authors.py` to read unexpired local OpenAlex cache entries. It records US education institutions, ROR IDs when present, OpenAlex authors, ORCIDs, work IDs, titles, publication years and evidence dates. A byline affiliation can be historical. A unique normalized school name is a provisional crosswalk only. Historical evidence cannot confer a faculty appointment.

With available API budget, --discover 10 searches up to ten missing institutions per invocation, checking the name and campus website. Use --live 10 for up to ten institution pages per invocation. Set OPENALEX_API_KEY through the environment when available. Run bounded batches until progress.cursor is null for each mapped institution. Each successful page and its next cursor commit together. Errors retain the prior cursor. Pause on a rate limit. A null cursor records completion of a particular import, not perpetual freshness. Completed imports become eligible again after 25 days. Author pages are not full publication histories. Run `python tools/institution-authors.py --works 1` separately for the publication stream. It pages recent works first, keeps only authors whose own byline names the target institution and maintains an independent work_progress cursor. Rebuild the registry after each batch. Rate limits stop the batch. On this checkout use `.cache/extractenv/bin/python`.

## Identity verification

Run `python tools/researcher-registry.py` after either input changes. The SQLite database at .data/mentorfit/researchers.sqlite stores source-specific identities. IDs are stable while the campus, source URL and normalized name stay fixed. Multiple plausible sources, multiple authors or shared ORCIDs block automatic linking. The registry keeps name-only matches and ORCID employment hints in review. Only consistent ORCIDs independently found on a campus profile or documented in tools/campus-orcid.csv qualify for linked_publications. The original review list in us-index.ts governs awards. No new doctoral, funding or recruiting claims are inferred.

Inspect output/identity/coverage.csv, author-queue.csv and review.csv. These are internal audit files. The application reads the local department snapshot. The registry is staged separately and does not expose pending matches through search. Run tests/researcher-ingestion.py, tests/campus-discovery.py and tests/profile-extract.py with Python before evaluating the application.

## December 28 local execution

The three passes issued 2,886 requests across 537 campuses and saved 2,602 pages. The department snapshot grew from 2,086 to 2,582 appointments across 154 campuses. All 496 added campus/name pairs came from 95 directory pages, with no loss of existing pairs. One added name at each of the 46 affected campuses was retrievable with the expected evidence URL.

The live author request returned HTTP 429 before the first page. Cache processing yielded 3,933 OpenAlex authors at 314 US education institutions. 197 institutions had unique provisional campus matches. The local registry kept 54 reviewed award links. Two identity links were corroborated using explicit ORCID evidence on the [University of Florida CV](https://geog.ufl.edu/wp-content/uploads/sites/60/southworth-CV-2025-October.pdf) and [Illinois Experts profile](https://experts.illinois.edu/en/persons/flavia-cristina-drumond-andrade/). They linked 15 publications. The remaining 116 proposed identity links require review. These are snapshot counts and expiry rules apply on subsequent runs.

## Local discovery audit

Run `python tools/researcher-registry.py` to regenerate the following files under output/identity.

- campus-pages.csv preserves the observed parent and separates the last saved page time from the most recent indexed listing date. An absent listing is not proof an extractor ran. department-paths.csv shows direct school parents and paths through catalogs and directories up to six links deep. These are candidate relationships. Navigation links may point to other units. Use coverage.csv for campuses with no discovered pages.
- researchers.csv joins durable OpenAlex-based UUIDs to active institution evidence and corroborated campus records. A UUID represents a source identity. It can persist without live evidence. Join author to evidence for papers and person to awards for reviewed grants. Consult author-queue.csv for unmapped affiliations. Duplicate author IDs across sources still require adjudication.
- appointments.csv lists campus source identities. After independently reviewing an official listing, append to the local .data/mentorfit/appointment-reviews.csv with header `person,source,checked,decision,reviewer,lab`. Copy person and the exact source or profile URL. Use ISO date, current/former/unclear, reviewer identifier and optional HTTPS lab URL. A positive review expires after 180 days. The latest review controls. An appointment does not establish supervision, funding or an opening. Keep local review data out of deployments.

The December 28 works probe returned 429. The offline rebuild yielded 1,188 department URLs, 63 with a directory path, and 3,933 author IDs. No new appointments were adjudicated. ROR identifiers come from OpenAlex. Independent ROR reconciliation, Wikidata, expanded grant ingestion and production search integration remain open.

## Pre-release audit

Run `python tools/discovery-release.py <holdout.csv>` before promotion. This is a local check, not a deployment hook. Use the following columns.

```
person,institution,stratum,evidence,reviewer,unseen,identity,exact,expanded,current,audited,incorrect,exact_ms,expanded_ms
```

Use one row per independently selected professor, with a stable person key, sampling stratum, evidence reference and reviewer. Select at least 100 new people across a representative mix of institutions and disciplines. Keep prior cohorts out. The reviewer must check representativeness, novelty, source dates and correct retrieval against the frozen build. The script only checks supplied judgments. Record binary 1/0 flags. Audit each proposed identity, including incorrect matches. Mark missing candidates zero for identity, audited and incorrect. Score exact and expanded retrieval against the correct person and campus. Record both end-to-end times including misses. Coverage and retrieval use the full cohort. Error rate uses audited matches. Require 95% identity and exact retrieval, 80% expanded, 90% verified current, under 2% incorrect and every measured response below 2 seconds. Missing evidence blocks release.

## December 28 follow-up

Run `python tools/map-department-links.py --fetch` for up to five pending pages per campus, then `python tools/map-department-links.py --directories` for up to four directory targets per campus. Without flags the script only parses cached pages. Run the registry afterward. The separate department-links.json manifest retains multiple incoming links per directory. Only same-host links under the department path with faculty or people labels qualify for this pass. Existing navigation paths remain candidates. The rebuild found 327 departments with candidate paths and 305 with a saved target, out of 1,188 department URLs.

The OpenAlex importer stores the Retry-After deadline in SQLite across works, author and institution calls. Anonymous and keyed budgets are separate. Use `python tools/institution-authors.py --wait --works 10` to wait for a recorded deadline. A further 429 stops the run and saves a new deadline. No credentials are stored. The shared anonymous budget was exhausted during this pass. The local retry depends on the Mac and process remaining available.

Five official profiles in tools/reviewed-profiles.csv were checked against their institution and research area. The registry requires an unambiguous campus match, the same ORCID with open employment, and at least two distinct exact publication titles exceeding 30 characters on ORCID and OpenAlex. See output/identity/verified-profiles.csv for the 17 supporting title matches, source URLs, role at review and expiration. These reviews are separate from the stricter campus-published ORCID links in linked_publications. Refresh the exports before use. Recheck Peng Wei's role against the engineering profile because the older directory says associate professor. These targeted checks are development data and cannot count toward an unseen holdout.

## Recovering missing departments

The Temple case failed before ranking. A school link used a descriptive prefix, a department linked to a different faculty URL structure, and names were headings with profile paths on the enclosing cards. The previous import also ignored directories found only through the department map. The updated pipeline follows these patterns across campuses.

1. Run `python tools/academic-paths.py` offline to revisit cached academic roots. Add `--fetch --units 216339 --limit 3` for a bounded campus pass. Omit the units option for all eligible campuses. The limit is per campus per level. The existing fetcher checks robots rules and host scope. Inspect .cache/profile-refresh/academic-paths.json for unresolved links. Parent relationships are navigation evidence.
2. Run `python tools/department-candidates.py`. Check department-candidates.csv and department-conflicts.csv in the refresh cache. The extractor accepts explicit CMS positions and structured Person markup. It checks the campus host and surname, keeps departments and roles on the same card, and requires independent heading evidence for a work location. Duplicate profile options are withheld unless the original listing can still be extracted.
3. Save a copy of server/faculty/us-departments.json.gz before running the candidate script with `--snapshot`. For generic role labels run `python tools/department-subjects.py --fetch`, review profile evidence, then rerun with `--snapshot`. Only an exact name and role plus an explicit research heading can supply the field. This step does not confer doctoral eligibility.
4. Run `python tools/researcher-registry.py` and inspect output/identity/coverage-gaps.csv. This queue tracks candidate URLs, including duplicates and incomplete paths. Do not treat it as a count of distinct academic departments. Start a fresh local server after updating the snapshot because the indexes are cached in memory.
5. Run `node --import tsx tools/audit-department-import.ts <previous-snapshot.gz>` with Node 22. It checks the first US name page and the expanded institution plus listed-field query against the original evidence URL. The 277 additions from 13 campuses passed both checks. These are development regressions using known records, excluded from the release benchmark.

## Department gap pass and Wave 6

See output/benchmark/wave6/README.md for the local results and release hold. Freeze coverage-gaps.csv, department-paths.csv and us-departments.json.gz under before/ first. With the corresponding local snapshot installed, run each benchmark once, using Node 22 and the extraction virtual environment. Use a separate output folder for subsequent waves to preserve this evidence.

```sh
wave=output/benchmark/wave6
sh tools/evaluation/run-wave6-local.sh before 4371
python tools/resolve-department-gaps.py "$wave/before" --fetch
python tools/department-candidates.py --mapped-only
# Review staged CSV, conflicts and mapped-extraction.csv before replacing the local supplement.
python tools/department-candidates.py --mapped-only --snapshot
python tools/researcher-registry.py
mkdir -p "$wave/after"
cp output/identity/coverage-gaps.csv output/identity/department-paths.csv server/faculty/us-departments.json.gz "$wave/after/"
sh tools/evaluation/run-wave6-local.sh after 4372
python tools/evaluation/compare-wave5.py "$wave/before" "$wave/after" tools/evaluation/us-wave6.json
python tools/evaluation/audit-gap-wave.py "$wave"
```

Omit --fetch to reuse the existing cache. The audit needs the matching local SQLite registry and gap manifests. Keep after/next-queue.csv for follow-up so ambiguous field matches stay visible.

## Wave 7

Use the previous next-queue.csv as the new before/coverage-gaps.csv. Include the previous author-queue.csv and department-paths.csv in before/. Keep benchmark rosters isolated from discovery. The script tools/evaluation/run-wave6-local.sh accepts wave7 as its third argument. It checks fixture hashes and the installed snapshot.

Run tools/institution-authors.py with --live 197, then --works 197 for one cursor page of each type per mapped campus. Subsequent invocations resume from stored cursors. Check cooldown and completion in the local SQLite progress and work_progress tables. A non-null cursor means more pages remain. Rebuild tools/researcher-registry.py after import. Archive the new author-queue.csv with the other after/ exports. Use tools/evaluation/audit-openalex-wave.py output/benchmark/wave7 after both runs to measure exact name and campus overlap separately. Author candidates never count as verified appointments or search hits.

Use tools/evaluation/compare-wave5.py with tools/evaluation/us-wave7.json as its third argument, then tools/evaluation/audit-gap-wave.py output/benchmark/wave7. The mapped extraction rechecks earlier directories too. Report new individuals separately from gaps resolved.

## Local candidate search and Wave 8

Run python3 tools/export-openalex-candidates.py after institution ingestion. The public-only snapshot server/faculty/us-candidates.json.gz contains name, source ID, institution, campus ID where known, titles, work IDs, years and evidence timestamps. Expired or future evidence is excluded at query time. Restart the local service after rebuilding. Only titles on the same author and reported institution can supply topic hits. Filter by OpenAlex candidates or university listings before pagination. The doctoral filter excludes publication candidates. Keep candidate IDs separate from roster IDs.

The browser run needs npm run build first. Run tools/evaluation/run-us.mjs with --wave8 --second-page against the local app, then score-us.mjs, diagnose-us.ts and lookup-us.ts for each output directory. Use tools/evaluation/compare-wave5.py with tools/evaluation/us-wave8.json and tools/evaluation/report-candidate-wave.py with output/benchmark/wave8. Preserve the frozen before and after files. The benchmark and imported data are independent.

## Wave 9 | Research article samples and vector retrieval

Run tools/ingest-research-articles.py for a bounded cited-article sample with separate progress from the chronological works cursor. Use tools/institution-authors.py --works 197 with OPENALEX_API_KEY configured to continue saved pages. Regenerate tools/export-openalex-candidates.py and tools/build-publication-vectors.py using Python with scikit-learn, numpy and threadpoolctl, refresh tools/researcher-registry.py and restart the local server. Rebuild vectors as evidence expires. Never use benchmark rosters for training.

The mixed search has separate directory and publication budgets (40 and 10 by default, 150 and 40 expanded). Candidate-only results use the full budget. Use resultPages from the API for pagination. To evaluate, build the frontend first, run the browser harness with --wave9 --second-page, run the scoring, diagnosis and exact lookup scripts, then compare-wave5.py with us-wave9.json. Run section-budget.py and report-candidate-wave.py against the wave folder. See output/benchmark/wave9/README.md.

### Recovering directories outside the department queue

Use the populated campus map and roster caches. Run from the repository root with the extraction environment active. The two fetch passes use the existing public-page access checks and per-campus limits. Omit `--fetch` for offline map assembly.

```sh
python tools/expand-campus-map.py --scan --expand --fetch
python tools/campus-subsites.py
python tools/expand-campus-map.py --expand --new-hosts --fetch
python tools/roster-headings.py
python tools/department-candidates.py --mapped-only
```

Review mapped-extraction.csv, department-conflicts.csv and department-candidates.csv in .cache/profile-refresh. Back up the local snapshot before running `python tools/department-candidates.py --mapped-only --snapshot`, then run `python tools/researcher-registry.py`. A directory heading needs one unambiguous discipline. A department host is only a discovery hint. Keep the person's role, profile link and listing date separate from supervision and recruiting evidence.

Freeze the miss trace before changing the registry with `python tools/evaluation/trace-misses.py output/benchmark/wave9` (substitute the baseline wave). Never refresh historical traces against a later registry. After importing, run `python tools/evaluation/trace-recovery.py output/benchmark/wave9/after output/benchmark/wave10/after` and evaluate an unseen cohort separately. The discovery scripts take no evaluation inputs.

### Automated local refresh

From a populated local cache, use the extraction environment to run

```sh
python tools/refresh-departments.py --fetch --rounds 2 --snapshot
```

This rechecks campus subdomain links, advances the existing academic link inventory, follows eligible directories, extracts academic headings, applies additive roster changes and rebuilds the local registry. Use `--rescan` to regenerate the link inventory from all saved pages. The default runs one round offline and stages a CSV. Fetching and replacing the local snapshot are independent options. No deployment or recurring job is configured. Each round selects at most three new academic URLs and four linked directories per campus, plus redirects. Robots denials and network failures without an attempt marker cool down for one day. Existing attempt markers remain excluded.

### Topic evaluation

Freeze names and reference URLs before importing records. For wave 11 use `run-us.mjs <folder> --wave11 --second-page` against an isolated local guest server. Use the same snapshot for the baseline and ranking-only runs, then import and repeat. For each folder run score-us.mjs, diagnose-us.ts, lookup-us.ts and scoped-topic.ts with Node 22 and the tsx loader. Run `python tools/evaluation/topic-report.py output/benchmark/wave11` to compare all three. Scoped search requires the reference university and faculty evidence. National searches do not receive university, name or URL hints. Confirm that an alias of a broad discipline never substitutes for a specific subfield query.
