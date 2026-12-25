# MentorFit 2.0 implementation status

> Historical guide. For the current interface, production deployment and pending checks, see [MentorFit Simplified status](../CURRENT_STATE.md).

## Primary production domain · 21 December 2026 UTC

[mentorfit-phd.vercel.app](https://mentorfit-phd.vercel.app/) is the primary production URL. The Vercel project’s Domains settings now redirect `mentorfit-inky.vercel.app` to it with HTTP 308. The deployment remains `dpl_GKxtjkQHvSq6TkVGAFjAMR3Rhx74`, with the same baseline ranking model.

Live checks confirmed a single redirect for the homepage, a nested path with an encoded query, and API routes. The destination preserved paths and query strings. Health reported guest mode, accounts, Google OAuth and Stripe were disabled, and the workspace API returned HTTP 503 with `GUEST_ONLY`. Browser storage remains separate by origin.

## Production release · 21 December 2026 UTC

[Production](https://mentorfit-phd.vercel.app) runs the merged [master commit e6aa7dd](https://github.com/dwamenad/MentorFitPhD/commit/e6aa7dd). [GitHub verification](https://github.com/dwamenad/MentorFitPhD/actions/runs/50728301476) passed before the [Vercel deployment](https://vercel.com/dwamenads-projects/mentorfit/GKxtjkQHvSq6TkVGAFjAMR3Rhx74). Previous deployment ID for rollback is `dpl_8oaJtnMobcus6jzsjc4bdx5hcPkJ`.

- **Guest only.** Live health and readiness reported guest mode. Accounts, Google OAuth and Stripe were disabled. Workspace, Google sign-in and checkout returned HTTP 503 with `GUEST_ONLY`. Phases 8A and 8B are merged. Express account isolation still needs separate staging.
- **Ranking.** The production scoring engine is unchanged from `0aa21f6`. The Phase 3 evaluation ran locally and the experimental scorer remains offline. Admissions evidence still covers a limited pilot.
- **Directory.** The [four-country index](faculty-index.md) contains 17,118 listings, including 6,239 with explicit doctoral role evidence. The live US search returned 9,064 listings and 3,999 with the doctoral filter. The 891 US institutions include schools without reviewed profiles. Roles do not confirm current openings. The historical Brazil database remains local.
- **Live browser verification.** Chromium at 1440 × 940 and 375 × 845 (touch emulation) loaded results for all four countries. Both passed the doctoral filter, institution search, Colorado School of Mines drill-down, return with the search preserved, clear filters and Escape focus restoration. Screenshot review and width checks found no horizontal overflow.

The sections below record earlier milestones. Branch and deployment references there describe the state at the time of each check.

## Review map

The [audit](mentorfit-v2-audit.md) distinguishes default branch 63a21ea and prior production 2440f57. Review the net fixes with `git diff 2440f57 HEAD`. The imported production delta is isolated in 1cef0b9.

| Area | Changes and evidence |
| --- | --- |
| API boundary | server.ts, server/services/guest-api.ts, api/*.ts, vercel.json and src/lib/api.ts. Existing success fields remain top-level. JSON adds ok, requestId and stable failure codes. Unknown Express API paths return JSON. Browser requests handle upstream HTML, malformed JSON, authorization, timeouts, throttling and service outages. Safe reads retry once on gateway failures. Writes have no automatic replay. |
| Manual evaluation | server/services/manual-preview.ts, faculty-page.ts, http.ts, mentor-engine.ts, ManualProfessorDialog.tsx. Both hosts use the same preview logic. ORCID supplies a public name only. New metadata profiles show unverified affiliation and no inferred publications. Failed lookups offer retry and alternate URLs. Duplicate URL checks, cancellation on edit/close and explicit confirmation prevent stale additions. |
| URL handling | Page requests validate DNS answers and connect to the checked address, retaining TLS hostname checks. Every redirect is rechecked. Only HTML/XHTML up to 1 MiB is parsed. Failed previews are excluded from the new cache namespace. Request logs omit raw URLs, addresses and student fields. |
| Workspace | Dashboard, ResearcherDetailPanel, Onboarding, App, PricingDialog, useMentorFitApp and lib/workspace. One Base UI portal opens at the dossier heading, traps focus and restores it on Escape. Four comparison slots are shared by all plans. Independent shortlist caps remain. Existing selections normalize on reload and oversized saves are rejected. Empty views have recovery actions and profile edits can be discarded. |
| Tests | package.json, playwright.config.ts, server/api-test-harness.ts, server/test-runner.ts and tests/. Express serves dist in Playwright. One journey uses real browser-to-server calls with explicit fixture data. Provider credentials are blanked during fixture runs. Production launch rejects API fixture mode. |

## Verification

Standalone Node 22.23.4, npm 8.5.1, locked dependencies. Phase 6 refreshed dependencies within the existing stack.

| Command | Result |
| --- | --- |
| npm run verify | Passed all component checks below |
| npm run lint | TypeScript clean |
| npm test | 39/39 including guest handlers, award matching, URL policy and ranking fixtures. Node module mocking uses an experimental flag. |
| npm run eval | Three rank and separation pairs passed. No ranking model change or human quality claim. |
| npm run build | Passed. Entry JS 287.87 kB, 91.47 kB gzip. See Phase 7 for all initial scripts |
| npm run test:api | 18/18 including the parent suite |
| npm run test:e2e | 66/66 Chromium (33 cases per theme). Includes four-way comparison, reload, export, keyboard and candidate switching, partial data, invalid input, proxy failure, retry and empty states. |
| npm run verify:postgres | Phase 7 passed migration, 14/14 tables, JSON smoke and 18/18 API checks on disposable loopback PostgreSQL 17.12. The cluster was stopped after testing. |

A separate loopback HTTPS proxy served the production-mode build with test-only TLS credentials and PostgreSQL. Readiness returned zero launch blockers and a ready database. Signup, secure HttpOnly session, workspace write, logout, login and readback passed. The reported ORCID returned 200 with a public name and unverified institution. The built-in example returned ten records from 50 candidates with partial coverage. Chromium opened evidence, saved, compared two and restored the selection on reload. A repeat used the cache. The guest handler also returned 200 locally for ORCID and a public HTML page. The proxy, server and database were stopped.

| Chromium fixture | Before on deployed revision rebuilt locally | Phase 1 |
| --- | --- | --- |
| Desktop | [1440](screenshots/v2-production-1440.jpg) | [1440](screenshots/v2-after-1440.jpg) |
| Phone | [375](screenshots/v2-production-375.jpg) | [375](screenshots/v2-after-375.jpg) |

## Deployment and rollback

Use one long-running Node service for the full workspace. Build and start instructions are in the [README](../README.md). Keep HTTPS callbacks, credentialed cookies, raw Stripe webhooks and API under one public origin. This avoids function time limits during multi-source enrichment and reuses the process Postgres pool. Budget pool connections across replicas. Prefer persistent cache and disable PRECOMPUTE_ON_STARTUP on replicas. Existing warmup runs per process and has no durable queue. A restart can interrupt work.

The Vercel guest path preserves separate discovery and awards functions and adds ingest-profile. It has no account, Google callback, billing or full readiness service. Cold starts, provider delays and ephemeral caches can affect results. Shared edge rate limiting remains unverified. Per-instance limits reset on cold starts.

Environment names are in .env.example. Full hosting uses APP_ENV, NODE_ENV, PUBLIC_APP_URL, APP_URL, PORT, optional BIND_HOST, PERSISTENCE_DRIVER, DATABASE_URL, DATABASE_SSL, SESSION_SECRET, COOKIE_SECURE, COOKIE_SAMESITE and CORS_ORIGINS. Optional integrations use OPENALEX_EMAIL, OPENALEX_API_KEY, SEMANTIC_SCHOLAR_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and STRIPE_PRICE_ID. Never enable MENTORFIT_API_TEST_MODE outside isolated tests.

No schema migration was added. Storage keys and prior records remain readable. A rollback can restore the prior deployment artifact without deleting data. Preserve the current workspace first because older free clients trim comparisons to two. The old guest deployment lacks manual preview. Phases 4 and 5 included production releases. No production settings or credentials changed.

## Phase 1 guest acceptance

The first hosted build returned plain text for missing API routes. In f99f26f, vercel.json routes these to api/guest-status.ts. Tests in tests/guest-status.test.ts cover guest capabilities and errors. The SPA hides unavailable sign-in controls. The [corrected Phase 1 preview](https://mentorfit-5dxr0lprw-dwamenads-projects.vercel.app) passed before the Phase 2 work began.

Repeated on the [Phase 2 preview](https://mentorfit-gdrkfqpae-dwamenads-projects.vercel.app), revision 0eb9209. Both deployments used clean Git archives and Vercel Preview without production credentials. Vercel protection remains enabled. Production deployment dpl_7hoCzsR6gzV4f8gaPwN1TPEfxiRo was unchanged after testing.

- HTTPS home, health, readiness and anonymous session returned 200. Workspace returned 503 GUEST_ONLY. Unknown API returned JSON 404. All three research endpoints rejected empty input with JSON 400 and request IDs.
- Live example discovery returned ten records without a partial flag. ORCID preview and manual addition succeeded. The Martin A. Lindquist lookup at Johns Hopkins returned three NIH matches and an NSF no-match. Provider results can change.
- Browser smoke passed evidence inspection, report download, saving, four-way comparison, reload and mobile detail with zero horizontal overflow. These checks used real guest services. The local browser matrix uses deterministic fixtures.

## Phase 2 guest workspace

- Landing, QuickAdvisorSearch, ResearchLandscape, theme-provider and index.css introduce search-first navigation, local typography and a light default that respects stored choices.
- Onboarding, profile-config and types support optional identity, entry date, methods, editable topics, normalized priorities and tab-scoped draft recovery. Entry dates record intent only. Existing profiles remain readable.
- Dashboard, ResultsToolbar, ProfessorCard, DecisionBrief and ResearcherDetailPanel separate filtering from discovery and evidence from fit. The workspace retains saved and compared records across refresh. Manual preview and discovery attach retrieval dates where available. Recruiting remains unverified when evidence is absent.
- Run `CAPTURE_PHASE2=1 npm run verify` to refresh the [24 fixture screenshots](screenshots/phase2). Search, results, evidence and comparison passed overflow checks at each width. Keyboard tests cover dossier focus and return. Manual screen reader, high zoom and physical device checks remain outstanding.

| Results | Light | Dark |
| --- | --- | --- |
| Phone | [375](screenshots/phase2/discover-light-375.jpg) | [375](screenshots/phase2/discover-dark-375.jpg) |
| Tablet | [768](screenshots/phase2/discover-light-768.jpg) | [768](screenshots/phase2/discover-dark-768.jpg) |
| Desktop | [1440](screenshots/phase2/discover-light-1440.jpg) | [1440](screenshots/phase2/discover-dark-1440.jpg) |

## Remaining gates

1. Before any full-service rollout, validate hosted Express with disposable PostgreSQL, certificate verification, account sync, Google test callbacks, Stripe sandbox checkout and signed webhooks. Guest readiness cannot establish these.
2. Check restart and cache behavior, shared rate limits and provider latency under load before wider distribution.
3. Keep the baseline active until reviewers agree on relevance and source-quality criteria. Complete the Phase 3 review before any scoring change.

## Phase 3 guest preview

[Protected preview](https://mentorfit-67p1s67xa-dwamenads-projects.vercel.app) · application revision `4e1b3d8` · Vercel deployment `dpl_3eRtbAU3WPDCG7728ykzfYdeXXrQ`. Clean archive deployed with `vercel deploy --environment=preview`. Vercel reported READY and the expected Git SHA. No Preview variables were configured. The production alias still resolved to deployment `dpl_7hoCzsR6gzV4f8gaPwN1TPEfxiRo` at `2440f57`. No branch push, production promotion, new provider, migration or paid plan change.

[Before, fixture desktop](screenshots/phase2/discover-light-1440.jpg) · [After, live desktop](screenshots/phase3/phase3-desktop.jpg) · [Before, fixture phone](screenshots/phase2/discover-light-375.jpg) · [After, live expanded sample with retained selections](screenshots/phase3/phase3-phone.jpg)

### Review map and operating limits

- `903ba2b` changed server/discovery.ts, server/services/openalex.ts, the guest and Express endpoints, identity resolution and the refresh flow. Search uses normalized topical, discipline and method terms. Country hints prioritize retrieval. Known out-of-region affiliations are filtered and unknown locations remain eligible for review. Up to three matching papers supplement six recent works, with author-ID checks. Institution diversity is applied before the 50-author cap. Citation counts no longer boost retrieval.
- Initial guest search uses at most three work queries and twelve author/works pairs. Expansion uses at most five queries and twenty pairs. These are 27 and 45 logical upstream calls before caching, with up to two retries per request. Actual provider request counts were not instrumented. The ten-result guest limit remains. Expansion replaces the initial sample with the last ten usable records in the expanded batch. Samples may overlap. Saved, compared and manual records can increase the displayed count. Refresh returns to the initial sample.
- Positive work searches and complete discovery results cache for 24 hours. Recent works cache for 48 hours and author metadata for 72 hours. Empty searches, failed requests and partial discovery responses are not cached as successes. Vercel caches are instance-local. The existing OpenAlex integration receives search terms, disclosed in the forms. The experimental scorer runs locally using tokens and a small synonym dictionary. No external embedding service receives student prose.
- `71c75e0` and `4e1b3d8` added src/lib/alignment.ts, research-intent.ts, score audit changes, alignment filters, source records and dated method evidence. OpenAlex last-known affiliations, institution IDs, history and aliases are shown where provided. Conflicting identifiers block automatic merges. ORCID employment with an end date is excluded. A Semantic Scholar name hit alone cannot establish identity. Guest discovery uses OpenAlex only. Role and supervision remain unconfirmed without independent evidence. Directory verification and comprehensive claim provenance for older records remain outstanding.
- `0e96745` and `4e1b3d8` added regression and evaluation coverage. The final `npm run verify` passed the checks listed above. The Canada browser fixture previously returned only US records. It now includes both countries and asserts exclusion of the US record. The new phone test switches samples and checks source conflicts in both themes.

### Live acceptance

Protected browser checks repeated the Phase 1 HTTP and guest flows, including request IDs, 503 GUEST_ONLY for workspace, ORCID preview and addition, three NIH matches, NSF no-match, report download, source records, save and four-way comparison across reload. The example returned ten records from a capped pool of 50, then ten with six new IDs on expansion. Neither response was partial. Four selections remained. Mobile detail and page overflow measured zero pixels.

For the Methods First case, the baseline assigns 15% to topic, 35% to methods and 50% to other dimensions. With the audit's observed subscores, trajectory, activity and network contribute 23.65 points compared with 1.05 for topic alone. Long feature lists dilute baseline overlap. Previously, the matched paper could be dropped in favor of recent publications, and generic words such as “model” could trigger a method. The preview retains matched papers and requires more specific method evidence. No person-specific rules were added.

A synthetic Economics query using “neuroeconomics reward decision making”, fMRI and Computational Modeling returned Antonio Rangel in the initial sample and neither named researcher in the expanded sample. Both returned ten records from capped pools of 50 in 2.79 s and 1.96 s respectively, measured once from the test client. The original profile snapshot, exact source corpus and independent judgments were unavailable. The original 67/29 comparison cannot be reproduced or adjudicated from this run.

### Experimental ranking gate

The active scorer is `mentorfit-score-v2.0-trust-audit`. Leave `VITE_MENTORFIT_HYBRID` unset. For isolated review only, setting it to `true` at build and server runtime enables `local-hybrid-1`. The experiment normalizes topic and method preferences, redistributes unknown methods to topic, and scores paper coverage, recency and support across papers. It excludes activity, network, career and prestige from fit. Both origins use the same rubric. The baseline still includes secondary dimensions. Restoring the Phase 2 archive or unsetting the experiment flag and rebuilding requires no data deletion.

Run `npm run eval:phase3` for synthetic-3.2 in tests/eval-phase3.ts. Seven existing discipline queries rank 42 records each. Strong matches receive grade 2, related and stale matches grade 1, and other records grade 0. The fixture named manualOnly contains the same papers as the strong record, so the literal case gives both grade 2. The sensitivity case removes manual papers and grades the metadata-only record 0. These are synthetic assumptions. Cross-domain distractors can be relevant in practice.

| Case and model | P@10 | nDCG@10 | Pool recall@10 | Source fetched@10 | Recent@10 | Mean ms/query |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Literal baseline | .3286 | .8906 | .8214 | .8286 | .9714 | 2.64 |
| Literal hybrid | .3286 | .9448 | .8214 | .3286 | .7286 | 1.49 |
| Metadata baseline | .2429 | .8811 | .8095 | .9571 | .9571 | 1.39 |
| Metadata hybrid | .2857 | .9564 | .9524 | .5714 | .5714 | 1.26 |

Repeated rankings matched exactly. Identity checks found zero errors among 14 synthetic pairs. Recent means at least one paper since the current year minus two. Source coverage uses the fixture sourceFetched flag. Latency is one local run with zero external calls. Pool recall measures labeled records in the fixed pool, not real-world retrieval recall.

**Experimental model promotion remains on hold.** Mean nDCG improved, but source coverage and freshness fell, and cognitive neuroscience nDCG declined slightly. The first exploratory run treated the paper-bearing manual record as irrelevant, producing .8516 baseline versus .6057 hybrid nDCG. That inconsistency prompted the two explicit variants above. No expert labels or acceptance thresholds were supplied. Next, collect independent discipline judgments including hard negatives and interdisciplinary candidates, freeze source snapshots and assess retrieval misses. Agree on source coverage, freshness, latency and relevance thresholds before any model change. Full hosted account, billing and database checks remain outside guest scope.

## Phase 4 production release · 20 December 2026 UTC

[Production](https://mentorfit-phd.vercel.app) · [Second alias](https://mentorfit-inky.vercel.app) · [Protected preview](https://mentorfit-n9amv4re6-dwamenads-projects.vercel.app) · [Vercel release](https://vercel.com/dwamenads-projects/mentorfit/3ECxy5dE6vX7xEnBQWuaPLjfwt3A)

The user confirmed a guest-only production deployment of the full branch including Phase 4. Both builds used clean archives of `95b2053ee0fb1bb03d2db4526d5893bb7393592c`. Both public aliases resolved to READY production deployment `dpl_3ECxy5dE6vX7xEnBQWuaPLjfwt3A`. No Git push, merge, migration, credential change or paid provider was needed. No production environment variables were configured. Keep VITE_MENTORFIT_HYBRID unset. For rollback restore the previous production deployment `dpl_7hoCzsR6gzV4f8gaPwN1TPEfxiRo` (2440f57) through Vercel and verify both aliases. Older clients can trim comparison selections.

[Earlier dossier](screenshots/phase2/evidence-light-1440.jpg) · [New overview](screenshots/phase4/overview4.jpg) · [Recent publications](screenshots/phase4/papers4.jpg)

### Changes

- `9a5ecaa` updated server/services/award-records.ts, both award routes, client types, API and AdvisorAwards. NIH and NSF adapters validate identity and project periods, keep annual awards separate from project totals and link to provider records. Conflicting identities block lookup. Provider timestamps, partial-page flags and manual refresh distinguish missing and unavailable results. Cache lifetimes are six hours for matches, fifteen minutes for partial or negative responses and ten seconds for outages. Refresh coalesces requests for ten seconds. Amounts and budget dates depend on provider availability. No grant implies a student opening.
- `95b2053` updated Dashboard, ResearcherDetailPanel, ResearchSections and decision-brief. Workspace fragments resolve against existing browser records only. Closing the profile retains results and filters. Sections cover overview, citations ordered by relevance or date, projects, lab information, admissions and score methodology. Profile links need the same local workspace. No public profile database was introduced.
- src/lib/opportunities.ts contains one reviewed directory entry with a matching identifier, name and institution. See the [Caltech directory](https://www.hss.caltech.edu/people/antonio-rangel), [lab](https://www.rnl.caltech.edu/), [program roster](https://www.hss.caltech.edu/graduate-studies/social-and-decision-neuroscience-phd-program/faculty) and [admissions notice](https://www.hss.caltech.edu/graduate-studies/social-and-decision-neuroscience-phd-program/admissions). The notice applies only to the named academic year. No PI opening is inferred. Other programs, individual recruitment, current student rosters, guaranteed stipends and deadlines remain unknown without reviewed evidence. No automated private collection or new award provider was added.

### Verification and remaining work

Final `npm run verify` passed TypeScript, 34 unit tests, three ranking comparisons, build, 17 API checks and 42 Chromium tests. Policy tests include expired and mismatched cycles, conflicting affiliations, wrong-person awards, invalid dates, duplicate fiscal years and missing records. Browser checks include link restoration, return to filtered results and funding caveats. `npm run eval:phase3` reproduced both prior nDCG comparisons.

Preview and production smoke runs verified guest health, readiness, disabled accounts, workspace 503 GUEST_ONLY, the active mentorfit-score-v2.0-trust-audit version, live publication links, manual ORCID addition, three attributed NIH projects and NSF no-match. Both returned ten initial records and six new IDs on expansion. Saving, four selections across reload, download and mobile overflow checks passed. The second alias also returned guest health. No production account or payment operations were attempted.

Next priorities are wider reviewed program and lab coverage, independent ranking judgments, shared rate-limit and load checks, and Phase 5 shortlist migration and entitlement tests (now covered below). No wider coverage or experimental-model approval is implied by this release.

## Phase 5 · Saved advisors and applications

[Protected preview](https://mentorfit-qzpuo25pd-dwamenads-projects.vercel.app) · application revision `a63096a95e37f31b91396550f35d00911c1a2a3f`. No new provider, paid service, environment variable, dependency or schema change. No account credentials were deployed.

### Workflow and persistence

- Open Saved and expand an advisor’s Application section. The nine stages distinguish declined and withdrawn. Changes are explicit. Tags, notes, next action, personal deadline, program URL, document checklist and reading records are stored on the existing professor record. The checklist tracks completion only. It does not upload documents. Older saved IDs start at Exploring with blank fields.
- Publications can be saved from the dossier. The reading entry retains its original title, source identifier, year, rationale and read flag even if discovery later returns other papers. Drafts use the profile and a linked paper. Review and copy only. Draft edits disappear when leaving the view. No messages are sent.
- Guest save capacity increased from 5 to 40 for local longlists. Signed-in Free and Pro creation limits remain 5 and 40. Comparison stays at four. Existing IDs above a plan’s creation limit are retained up to the workspace maximum. Comparison aligns topic and method overlap, evidence, cycle, grant records, program, location, user deadline and pending checks. Differences are highlighted without selecting a winner.
- CSV and text reports include all saved records regardless of the current filter. JSON downloads the local workspace including unsaved researchers and selections, without account credentials or derived scores. Keep exports private. There is no one-click JSON importer. Removing tracked advisors asks before deleting their records. Delete application data clears the tracker while retaining the saved candidate.
- `1fefe92` added workspace and application helpers plus version checks on the Express file and PostgreSQL paths. `39196a7` updated Dashboard, Applications, ComparisonView, ResearchSections, AdvisorAwards and useMentorFitApp. Saved selections and application data survive discovery replacement. Another browser tab changing core workspace keys pauses writes in the stale tab. Export then reload to resolve conflicts. Account saves use a serialized queue and the server checks updatedAt atomically. A stale revision returns 409. There is no automatic cross-session merge.
- Guest storage is browser- and origin-specific. Use the same production hostname and browser for continuity. Hosted OAuth, billing, cross-device account synchronization and provider load tests remain deferred. Large records can still hit browser storage or Express payload limits.

### Verification

`CAPTURE_PHASE5=1 npm run verify`, `npm run eval:phase3` and `npm run verify:postgres` passed. See the verification table above. The initial browser run failed two old five-save counter expectations. The final tests in `a63096a` verify six saved researchers, four comparison slots, stale-tab protection, citation retention, formula-safe CSV, exports, reload, editing and deletion. Ranking evaluation results were unchanged.

[Before, discovery](screenshots/phase3/phase3-desktop.jpg) · [Desktop light](screenshots/phase5/saved-light-1440.jpg) · [Desktop dark](screenshots/phase5/saved-dark-1440.jpg) · [Phone light](screenshots/phase5/saved-light-375.jpg) · [Phone dark](screenshots/phase5/saved-dark-375.jpg)

### Production release · 20 December 2026 UTC

[Production](https://mentorfit-phd.vercel.app) and [second alias](https://mentorfit-inky.vercel.app) both resolve to READY deployment [dpl_7b6NDABpVJcAYsmLQSUyAs44Rw3n](https://vercel.com/dwamenads-projects/mentorfit/7b6NDABpVJcAYsmLQSUyAs44Rw3n). Preview and production used clean archives of a63096a. The release was made directly from the local branch without pushing or merging.

Both preview and production passed live checks for guest health, readiness, disabled accounts, blocked remote workspace, active mentorfit-score-v2.0-trust-audit, publications, funding lookup, manual preview, saving a paper, marking it read, four-way comparison, draft generation, application editing and deletion. CSV, text and JSON downloads contained the test note, reading rationale and OpenAlex citation. Reload and expansion preserved those edits. The example returned ten results and expansion introduced six new IDs. Mobile overflow was zero. The second alias independently returned guest health.

Rollback target is Phase 4 deployment dpl_3ECxy5dE6vX7xEnBQWuaPLjfwt3A (95b2053). Export first when possible. The earlier client can trim guest saves to five and discard application metadata during discovery refresh. No schema rollback is needed. Phase 6 priorities are accessibility testing, large-list performance, storage bounds and shared service limits.

## Phase 6 · Guest release verification · 20 December 2026 UTC

### Implementation and scope

- `292f1f9` refreshes the existing stack, pins resolved packages in the lockfile and adds a Playwright performance sample. Clean `npm ci --include=dev` passed. `npm audit` fell from 27 findings (3 critical, 12 high, 10 moderate, 2 low) to zero at verification time.
- `a215734` adds browser cross-site checks and one-minute per-instance ceilings in the Vercel functions (30 previews, 120 discovery and 120 award requests each), retry guidance, no-referrer, framing and browser permission headers, broader structured log redaction and restricted HTML report links. Exported text is escaped and reports restrict active content. Shared edge limits remain a follow-up.
- `83bfccd` splits views and charts in App and vite.config, adds a React error boundary, and uses Base UI for account, plan and service dialogs. Dashboard and dossier changes cover focus, text alternatives and motion. The app hook cancels superseded searches on reset and workspace changes, preserves previous results on failure, clears current-tab profile drafts on reset and reports storage failures. No scoring changes.
- The new read-only GitHub Actions workflow runs install, verification, evaluation, browser measurement, dependency audit and an isolated PostgreSQL job. Local commands passed. Hosted CI awaits a push. No new production environment variables, schema migrations or account enablement.

### Acceptance matrix

| Check | Result |
| --- | --- |
| `npm run verify` | TypeScript, 38 unit tests, ranking evaluation, production build, 18 Express API tests and 62 Chromium cases passed. |
| `npm run eval:phase3` | Completed the comparison. The independent review gate remains in force. |
| `npm run verify:postgres` | Disposable loopback PostgreSQL migration, schema check, persistence smoke and 18 API tests passed. Instance stopped. |
| Accessibility | axe WCAG A/AA tags on landing, results and open dossier with score details in both themes passed. Keyboard checks cover skip link, focus containment, Escape and return. Motion preference emulated. Chart scores available as text. Main, muted and accent text against page backgrounds measure 13.44, 5.92, 5.67 to 1 in light mode and 14.87, 9.58, 10.55 to 1 in dark mode. |
| Responsive and resilience | 375, 768 and 1440 CSS pixels in both themes, including 125% root text, long names and affiliations, 50 records and 40 saves. Reviewed wraps and controls. Empty, partial, offline after loading, 429 retry and reset during search exercised. |
| Limits | WCAG 2.2 AA is the target. Manual screen-reader and physical touch testing, higher zoom and additional browser engines remain open. Cold offline startup requires a connection. |

[Earlier saved view](screenshots/phase5/saved-light-375.jpg) · Reviewed stress captures in [light 375](screenshots/phase6/light375.jpg), [768](screenshots/phase6/light768.jpg), [1440](screenshots/phase6/light1440.jpg), [dark 375](screenshots/phase6/dark375.jpg), [768](screenshots/phase6/dark768.jpg) and [1440](screenshots/phase6/dark1440.jpg).

### Performance

`npm run measure` uses 15 fresh Chromium contexts against the built app and deterministic local Express fixtures. Times are p50 / p95 in milliseconds. With 15 observations p95 is the maximum. Use the byte ceiling in CI and review timing against the local baseline with allowance for run-to-run variance.

| Metric | Phase 5 | Phase 6 | Budget |
| --- | ---: | ---: | ---: |
| Entry and preloaded JS, gzip bytes | 318389 | 206591 | ≤318389 |
| First contentful paint | 104 / 116 | 48 / 48 | p95 ≤145 |
| Discovery request start to response end | 2.4 / 7.4 | 3.4 / 10.3 | p95 ≤15 |
| Example click to first visible evidence action | 840.9 / 861.1 | 92.7 / 104.6 | p95 ≤1077 |

The fixture API was slower in this sample. Repeat under controlled load before drawing conclusions about provider performance. Existing provider caches and incremental expansion remain in place. No speculative provider fetches were added.

### Privacy and recovery

Production stays guest-only. Express loads and saves workspaces by authenticated user ID. Review covered HttpOnly and secure cookie configuration, SameSite, allowed-origin CORS and production mutation checks. Hosted OAuth, billing callbacks and cross-origin account testing remain deferred. Public lookup integrations are read-only. The public page fetcher checks redirects and pins validated DNS addresses. External providers can receive search terms or public identifiers.

Reset clears local workspace data and current-tab drafts. It cannot erase downloads, other tabs’ session storage, logs, provider records, backups or a hosted account. Full account erasure and backup retention need a verified process before enabling accounts. Guest JSON export provides a local copy. No managed guest backup or tested full restore is promised.

### Deployment

[Protected preview](https://mentorfit-n9l1kqsd6-dwamenads-projects.vercel.app) · `dpl_7vGMrMcJ6EnfzZF672ydsTEq37EH` · app commit `83bfccd124b0a6866091e93d3dbac4429dca5852`. The clean archive was built remotely without project environment variables. Guest access controls, headers, ORCID, NIH and NSF status, baseline scoring, research profiles, publications, four-way comparison, saving and reading, draft generation, export, reload, mobile layout, expanded search and application deletion passed.

[Production](https://mentorfit-phd.vercel.app) and [secondary alias](https://mentorfit-inky.vercel.app) resolved to [READY production deployment](https://vercel.com/dwamenads-projects/mentorfit/BUX9dF2LKHJ4rfxeAvHdCA5a1SdW) from the same app commit. The primary alias passed the same live checks without preview credentials. Discovery returned 10 of 50 with six different researchers after expansion. The dossier showed `mentorfit-score-v2.0-trust-audit`. Accounts remained disabled and the remote workspace returned GUEST_ONLY.

Rollback by restoring Phase 5 deployment `dpl_7b6NDABpVJcAYsmLQSUyAs44Rw3n`, then confirm guest status, ranking and reload. Preserve browser data. No database reversal is needed. This would also revert dependency and privacy fixes.

### Phase 7 priorities

1. Define minimal, privacy-reviewed events and explicit optional feedback. Exclude identity, research text, notes and URLs.
2. Reconcile pricing copy with actual guest features. Keep checkout and pricing changes gated on product approval.
3. Validate homepage promises, source limitations and guest value with users before commercial experiments.

## Phase 7 · Guest analytics and plans · 20 December 2026 UTC

### Changes and decisions

- `4660b2e` aligns PricingDialog, auth defaults, the environment template and manual limit copy with shipped features. Guests can save 40 advisors, compare four, review evidence, track applications and export for free. The signed-in free limit remains five. No new price, charge, checkout change or price experiment. The optional Express display label must match the Stripe price before account rollout.
- `0aa21f6` updates Landing and QuickAdvisorSearch for PhD applicants. The example uses a sample profile with live results. The page explains OpenAlex sampling, matching inputs, award limitations and browser privacy. Existing ranking and discovery algorithms are unchanged.
- UsageControls is accessible from the landing footer and workspace menu. Statistics are off by default. The local usage module stores only counters, timing totals, timestamps and recovery state. No event stream, researcher IDs, personal text, raw links, analytics endpoint, external SDK or account sync. Existing discovery and provider requests are separate.
- Turning statistics off or resetting the workspace removes the record. The fixed 30-day window starts at opt-in. The next read after expiry removes the record and requires renewed opt-in. The browser cannot purge it while the site is closed. Storage is per origin. Simultaneous tabs can lose increments.

### Measurement definitions

| Question | Local measure |
| --- | --- |
| Is setup working? | Quick and example submissions count as setup starts, as does opening the full editor. Accepted profiles count as finishes. |
| Are searches reliable? | Starts, completed, partial (including a degraded source), failures and full recoveries after degradation or failure. Failure rate and mean browser search duration use finished requests. Canceled searches have no outcome. Coverage counts successful versus attempted source reports, excluding skipped sources. |
| Are results useful? | Dossier views, optional yes/no ratings and saves. First save or useful rating defines activation. First useful rating is also timed separately from opt-in. Feedback never adjusts scores. |
| Do users progress? | Comparison with at least two advisors, funding section and lookup actions, first application record creation (including a saved paper), and transitions to Submitted. Counts reflect actions, not unique people or verified submissions. |
| Do users return? | A new visit or action after at least 30 minutes of inactivity. This is a browser-level proxy. No cross-user cohort or willingness-to-pay conclusions are available. |

### Verification

- `npm run verify` passed TypeScript, 39 unit tests, ranking evaluation, production build, 18 API checks and 66 light/dark Chromium cases. The new tests cover guest pricing, matching feedback, source counts, application progress, consent, expiry and erasure.
- `npm run verify:postgres` passed migrations, 14/14 required tables, persistence smoke and 18 API checks against a temporary local database. No production database was involved.
- `npm run eval:phase3` completed. Review of the candidate model remains deferred. `npm audit --audit-level=high` reported zero vulnerabilities.
- `npm run measure` recorded 208275 initial compressed JS bytes. Local fixture p50 / p95 milliseconds were 48 / 56 for first contentful paint, 3.5 / 11.3 for API and 99.5 / 106.8 for discovery. All within Phase 6 budgets.

### Release and rollback

[Protected preview](https://mentorfit-re6x0fy9m-dwamenads-projects.vercel.app) · `dpl_EbXi4XDG48AWyzHegUm3Ls5Agx8k` · app SHA `0aa21f6e2f7d177b44be57658eae8629d9e1e5f0`. Guest restrictions, optional statistics, match feedback, erasure and the existing live workflow checks passed. Neither environment has project variables configured.

[Production](https://mentorfit-phd.vercel.app) and [secondary alias](https://mentorfit-inky.vercel.app) both resolve to [READY deployment dpl_8oaJtnMobcus6jzsjc4bdx5hcPkJ](https://vercel.com/dwamenads-projects/mentorfit/8oaJtnMobcus6jzsjc4bdx5hcPkJ) from the previewed commit. Primary production checks confirmed guest-only APIs, disabled accounts, free plan limits, opt-in and deletion, live discovery and expansion, baseline `mentorfit-score-v2.0-trust-audit`, ORCID, funding source responses, feedback, comparison, applications, reading list, exports, reload and mobile layout.

Reviewed homepage screenshots · [Phone before](screenshots/phase7/before375.jpg) · [Phone after](screenshots/phase7/after375.jpg) · [Desktop before](screenshots/phase7/before1440.jpg) · [Desktop after](screenshots/phase7/after1440.jpg).

Rollback target is Phase 6 deployment `dpl_BUX9dF2LKHJ4rfxeAvHdCA5a1SdW`. No schema change. Phase 6 ignores the new usage key and cannot expire it. Disable usage before reverting where possible or ship targeted cleanup for that key if rolling back permanently. Preserve workspace storage.

### Remaining decisions

1. Validate usefulness and willingness to pay with consenting applicants before considering seasonal or recurring pricing. No pricing experiment or institutional pilot was run.
2. Review privacy and consent before any cross-user reporting. Local metrics cannot support population-level retention analysis.
3. Keep hosted Express, account deletion, OAuth and Stripe sandbox gates separate from guest readiness. Keep the candidate ranking model deferred pending independent review.

## Phase 8A · Release preservation

- [GitHub feature branch](https://github.com/dwamenad/MentorFitPhD/tree/codex/mentorfit-reliability) now tracks the release history including the guest deployment `0aa21f6`, the Phase 7 record and the [pre-fix readiness audit](mentorfit-production-readiness.md). The baseline on master remains `63a21ea`. No merge or promotion.
- Added `.nvmrc` matching the hosted workflow's Node 22.23.4. [Initial GitHub Actions run](https://github.com/dwamenad/MentorFitPhD/actions/runs/50591470730) passed the regression and disposable PostgreSQL jobs for `9ddd2b8`.
- Production stays on guest-only Phase 7, deployment `dpl_8oaJtnMobcus6jzsjc4bdx5hcPkJ`. The ranking baseline is `mentorfit-score-v2.0-trust-audit`. No ranking, production environment or routing changes.

## Phase 8B · Account isolation on the feature branch

The audit reproduced two automatic uploads from A into empty B. Both new browser tests failed before the fix. The release branch now separates guest state from session-owned account state.

- `c93f846` changes useMentorFitApp, App, Landing, Onboarding, the browser API and Express. Initial session resolution precedes workspace rendering and discovery. Guest records stay in browser storage. Account edits use server persistence with owner-scoped pending changes in session storage. Signing out returns to the guest workspace. Account drafts are scoped by user. The empty account landing screen also offers sign-out.
- Signing into an empty account interactively can copy the guest workspace only after confirmation. Cancel leaves the guest copy intact. Lists exceeding the account limit stay local. Passive session restoration never imports guest data. Older account-marked snapshots stay separate from guest keys, with recovery offered to the matching empty account for review and export. Records lacking an old owner marker cannot be reliably attributed. Keep guest storage private on shared devices.
- A session change invalidates queued work, cancels discovery and notifies other tabs. When sign-out fails the current account remains visible with a warning. After a revision conflict, export unsynced changes before leaving. Pending edits are browser-tab recovery data, not a durable backup.
- Express requires `ownerId` with the expected workspace revision. The authenticated cookie determines the authorized user. Missing or mismatched owners receive HTTP 409 for otherwise valid writes. Deploy matching frontend and API revisions together in staging. Older clients need a reload. No database migration or new environment variables.
- `0c68451` covers A → sign-out → empty B → A, legacy browser records, explicit guest import, passive restoration, delayed saves and failed sign-out. API tests include mismatched and missing owners with a valid session. An initial full run had a fixture setup race (75/76). The fixture now seeds once before initial render.
- `npm run verify:postgres` passed migrations, 14/14 tables, smoke and 18 API checks. An additional Playwright run of the real-session journey passed light and dark against a separate local Express port and disposable PostgreSQL. Both used synthetic users and deterministic discovery fixtures. The database was stopped.

### Verification on the isolation revision

- Final local `npm run verify` passed TypeScript, 39 unit tests, ranking separation, production build, 18 API tests and 76 Chromium cases. [GitHub Actions for the isolation revision](https://github.com/dwamenad/MentorFitPhD/actions/runs/50591914124) tracks the same revision on Ubuntu.
- `npm run eval:phase3` reproduced the Phase 7 fixture scores. `npm run measure` showed 209044 initial gzip bytes. Local p50 / p95 milliseconds were 32 / 52 for first paint, 3.3 / 10.8 for API and 79.1 / 96.2 for example to evidence. `npm audit` reported zero vulnerabilities.

### Remaining release gates

Keep authentication and billing off in production. The next gate is a separate HTTPS staging environment with disposable PostgreSQL, Google test callbacks and Stripe sandbox credentials. Verify cross-device recovery, account erasure, export/import and backup restoration before enabling accounts. Preserve the guest deployment as the fallback. If a staged upgrade fails, disable account writes and restore a compatible client/server pair. Do not revert to automatic cross-account imports.

## Faculty directory · Local build

20 December 2026 UTC · [Source attribution, counting rules, refresh process and limits](faculty-index.md)

**Reached 103,139 distinct source-listed identities across 2019–2024. The target of 100,000 currently verified faculty remains open.** I chose Brazil's CAPES releases for their institutional coverage, program roles, stable person identifiers and explicit attribution license. This initial collection is country-specific. It cannot establish current positions, individual supervisory eligibility, recruitment or funds.

- `1a1026e` adds a checksum-pinned import and read-only search index. Six releases yielded 656,598 appointment rows. The build excluded 286 conflicting identities and five incomplete rows. It kept 128,691 latest-year appointments for 103,139 people, including 86,384 from 2024. Of those 2024 profiles, 58,823 had a doctoral program appointment. The builder keeps no source person IDs in the final artifact. Temporary source downloads were removed.
- `31ace21` adds the guest API, Express route and optional landing and Discover controls. Search by name, field, program or institution. Results are alphabetical, ten people per page, with a doctoral filter and explicit historical option. Existing OpenAlex retrieval, the baseline scorer, accounts, billing and application data are unchanged. SQLite FTS5 is an independent local search file using the built-in Node module, not a replacement for the existing persistence stack.
- The artifact is local and excluded from Git and the SPA. Production remains on guest-only Phase 7. No push, release, hosted database operation or ranking change was made for this work.

### Verification

- Repeated `npm run faculty:build` on the six pinned inputs, including after upgrading the CSV parser to 7.0.3. SQLite integrity check passed. No synthetic profiles in the built directory.
- `npm run verify` passed typecheck, 42 unit tests, baseline evaluation, production build, 18 API checks and 80 Chromium cases across both themes. The first UI run caught a missing submit type. Visual inspection caught unrelated appointments in doctoral-only results. Both are fixed and covered. Reran four directory cases with the artifact disabled.
- `npm run verify:postgres` passed 14/14 required tables, smoke and 18 API checks on disposable PostgreSQL, then the server stopped. `npm audit` reported zero vulnerabilities.
- `npm run eval:phase3` reproduced the earlier nDCG scores. `npm run measure` measured 211,377 gzip bytes and local p50 / p95 of 32 / 44 ms first paint, 2.8 / 9.6 ms fixture API and 89.7 / 108 ms example to evidence. These are existing discovery benchmarks. Public directory load testing remains open.
- Local guest handlers confirmed accounts disabled and HTTP 503 GUEST_ONLY for workspace access. A real search for psicologia and USP with the doctoral filter returned ten records and a second page with no horizontal overflow at 375 and 1440 pixels. [Previous homepage](screenshots/phase7/after1440.jpg) · [Mobile directory](screenshots/faculty/faculty375.jpg) · [Desktop directory](screenshots/faculty/faculty1440.jpg).

### Next gates

1. Obtain newer institutional sources, verify current roles and measure coverage by year, discipline and country. Require distinct evidence before claiming doctoral supervision or openings.
2. Validate the artifact delivery path on an isolated guest preview, including read-only access, privacy, traffic and cold-start budgets. Disable with `FACULTY_INDEX_ENABLED=false` and restart if necessary. Restore the previous artifact for data rollback. No workspace migration is required.
3. Review corrections and cross-source matching before linking people to ranked profiles. Do not merge on name alone.

## Supervisor pilot

20 December 2026 UTC · Local feature branch only · [Source links, scope and refresh procedure](faculty-index.md)

- `50c8695` adds 175 university-listed people at four institutions. The strongest evidence covers 59 named primary PhD project supervisors in Australia and 21 eligible program mentors in the US. Cambridge lists 23 UK staff willing to consider supervision. Ottawa lists 72 potential supervisors in Canada. No availability, funding or nationwide coverage claim follows from these listings.
- `5fac0b8` adds country selection, searchable fields, role descriptions, review dates and university links. The US opens first. Brazil remains available with the CAPES file. Missing, future or expired evidence cannot produce supervisor results. The active ranking model and guest-only production configuration are unchanged.
- Local verification passed type checking, 43 unit tests, baseline evaluation, build and 18 API checks. Phase 3 evaluation ran separately. Disposable PostgreSQL passed 14/14 table checks, smoke and 18 API checks. Dependency audit reported zero vulnerabilities.
- After fixing the country selector in the test, all 80 Chromium cases passed across light and dark themes. The performance test and four additional cases with the directory disabled passed.
- Guest handlers tested without the CAPES artifact returned all four country counts, 503 for Brazil, 400 for an invalid country and 503 for account workspace access. Manual Chromium checks at 375 px showed ten results per country including Brazil without horizontal overflow. Production auth status still reported accounts, Google sign-in and billing disabled.
- The 100,000 currently verified faculty goal remains open. Expand institutions and disciplines, verify current appointments separately, review reuse permissions and corrections, and refresh the rosters before the 180-day cutoff. Prioritize named primary supervisors and explicit mentoring eligibility. Keep the original CAPES population separate until cross-source identity review.

## Multi-university supervisor expansion

20 December 2026 UTC · Local only · [Evidence and rebuild guide](faculty-index.md#multi-university-expansion--20-december-2026)

| Country | Universities | Profiles | Named PhD supervisor or explicit mentoring eligibility | Other leads |
| --- | ---: | ---: | ---: | ---: |
| US | 3 | 2,918 | 2,918 | 0 |
| Canada | 2 | 2,095 | 2,023 | 72 |
| UK | 4 | 1,926 | 158 | 1,768 |
| Australia | 3 | 4,033 | 59 | 3,974 |
| Total | 12 | 10,972 | 5,158 | 5,814 |

- `8b7f281` adds 10,797 listings from Duke (1,308), Maryland (1,589), UBC (2,023), Sheffield (1,702), Bournemouth (158), Exeter (43), ANU (39) and UQ (3,935). The original 175 listings remain. The offline importer reproduced a byte-identical snapshot from 400 pinned HTML pages. UBC covered 102 PhD program pages plus pagination, with 514 people represented across multiple programs. Only tables stating full supervisory privileges qualified.
- `eda2032` adds evidence-first browsing, an optional doctoral role filter and matching program links. Directory order is independent of the existing baseline ranking model. The 103,139 historical CAPES profiles remain separate. No deployment or GitHub push. Production auth reported accounts, Google OAuth and billing disabled.
- The 100,000 target remains open. The strict count measures institution-level records, without cross-university identity resolution or confirmation of recruitment. For the next expansion prioritize explicit doctoral authorization in the UK and Australia, then repeat the university-wide roster approach at additional US and Canadian institutions. Review reuse, refresh and removal processes and load-test indexed search at the target size before release.

### Expansion checks

- The local guest handler returned the reported totals with and without the strict filter in every country. Workspace access returned 503. At 375 px Chromium returned ten results per page for Duke, UBC, Sheffield and Queensland with no horizontal overflow.
- Type checks, 43 unit tests, baseline ranking separation, production build and 18 API checks passed. Disposable PostgreSQL passed 14/14 table checks, smoke and 18 API checks.
- All 80 light and dark browser cases passed. The Phase 3 evaluation, performance check and four directory-disabled browser cases completed successfully. npm audit found no vulnerabilities.

## US institution coverage

21 December 2026 UTC · Local feature branch · [Sources, evidence rules and refresh instructions](faculty-index.md#us-doctoral-institutions)

All 891 IPEDS research or scholarship doctorate institutions are searchable. Faculty acquisition is partial. Seven institutions have 4,311 named faculty records. Six account for 3,843 with explicit doctoral role evidence. The remaining 884 schools need individual rosters. There are 10,071 school and field combinations at 764 schools and historical faculty headcounts at 814. Neither is counted as named profiles.

- `2eb9c5b` imports 298 full graduate faculty at Mines, 205 at Coastal Carolina, 422 at Memphis and 468 at Middle Tennessee State. The latter need additional approval and stay outside the strict filter. Both JSON snapshots rebuilt byte-for-byte.
- `c937f15` adds institution browsing, program and location search, scope by UNITID, evidence filtering and expiry dates. `3637fff` returns an empty page for an unreviewed school. All 891 IDs reconciled to the source CSV and faculty counts.
- The full run passed 82 Chromium cases across both themes. After the empty-result fix, type checking, 45 unit tests, baseline evaluation, build, 18 API tests and six directory browser cases passed. Disabled mode passed four cases and skipped two enabled-only cases. Disposable PostgreSQL passed 14 table checks, smoke and 18 API cases. Phase 3 evaluation and the performance check completed. npm audit reported zero vulnerabilities.
- No changes to ranking or deployment. Production auth still reported accounts, Google sign-in and billing disabled. The guest handler denied workspace access. No push or deployment.
- Next prioritize institutions with doctoral awards and no reviewed roster. Require source-specific eligibility and review dates before increasing the strict count. The four-country goal of 100,000 verified supervisors remains open.

## US individual faculty acquisition

21 December 2026 UTC · Partial local coverage · [Source criteria](faculty-index.md#us-faculty-acquisition--21-december-2026) · [Institution tracker](us-doctoral-institutions-2024.csv)

- `9943c7e` adds 4,753 university-sourced profiles across 102 of the 884 previously unrepresented institutions. Of those, 156 have explicit PhD role evidence. US totals are 9,064 faculty listings at 109 institutions, including 3,999 with doctoral role evidence at nine institutions. Current employment and open places have not been independently verified.
- `e87c371` adds a reproducible coverage report. The 2,393 optional NSF leads span 194 institutions, including nine already represented in the faculty count. Among the remaining 782 institutions, 185 have award leads only and 597 have no matched records. No blanket coverage claim follows from an IPEDS entry, external search link or award.
- Regression checks passed type checking, 46 unit tests, baseline ranking separation, build, 18 API cases and 84 browser cases in both themes. After adding 63 Saint Mary records, local verification and all eight directory browser cases passed again. With the feature disabled four cases passed and four enabled-only cases skipped. Phase 3 evaluation and performance checks passed. Disposable PostgreSQL passed 14 table checks, smoke and 18 API cases. The dependency audit reported zero vulnerabilities. The CSV reproduced byte-for-byte.
- Existing scoring remains active. No push or deployment. Production reported accounts, Google OAuth and billing disabled.
- Next review the grant-only campuses against official program rosters, obtain source feeds for the remaining institutions, review errors in automated extraction and check reuse permissions before distribution. The 100,000 verified supervisor goal remains open.
