# MentorFit 2.0 implementation status

19 December 2026 · Local feature branch `codex/mentorfit-reliability`

**Phase 0 complete. Phase 1 guest checks passed. Phase 2 guest workspace deployed to a protected preview.** Full Express staging remains deferred by request. Production remains on 2440f57. Phases 3–7 have not started.

## Review map

The [audit](mentorfit-v2-audit.md) distinguishes default branch 63a21ea and production 2440f57. Review the net fixes with `git diff 2440f57 HEAD`. The imported production delta is isolated in 1cef0b9.

| Area | Changes and evidence |
| --- | --- |
| API boundary | server.ts, server/services/guest-api.ts, api/*.ts, vercel.json and src/lib/api.ts. Existing success fields remain top-level. JSON adds ok, requestId and stable failure codes. Unknown Express API paths return JSON. Browser requests handle upstream HTML, malformed JSON, authorization, timeouts, throttling and service outages. Safe reads retry once on gateway failures. Writes have no automatic replay. |
| Manual evaluation | server/services/manual-preview.ts, faculty-page.ts, http.ts, mentor-engine.ts, ManualProfessorDialog.tsx. Both hosts use the same preview logic. ORCID supplies a public name only. New metadata profiles show unverified affiliation and no inferred publications. Failed lookups offer retry and alternate URLs. Duplicate URL checks, cancellation on edit/close and explicit confirmation prevent stale additions. |
| URL handling | Page requests validate DNS answers and connect to the checked address, retaining TLS hostname checks. Every redirect is rechecked. Only HTML/XHTML up to 1 MiB is parsed. Failed previews are excluded from the new cache namespace. Request logs omit raw URLs, addresses and student fields. |
| Workspace | Dashboard, ResearcherDetailPanel, Onboarding, App, PricingDialog, useMentorFitApp and lib/workspace. One Base UI portal opens at the dossier heading, traps focus and restores it on Escape. Four comparison slots are shared by all plans. Independent shortlist caps remain. Existing selections normalize on reload and oversized saves are rejected. Empty views have recovery actions and profile edits can be discarded. |
| Tests | package.json, playwright.config.ts, server/api-test-harness.ts, server/test-runner.ts and tests/. Express serves dist in Playwright. One journey uses real browser-to-server calls with explicit fixture data. Provider credentials are blanked during fixture runs. Production launch rejects API fixture mode. |

## Verification

Standalone Node 22.23.4, npm 8.5.1, locked dependencies. No runtime dependency or framework changes.

| Command | Result |
| --- | --- |
| npm run verify | Passed all component checks below |
| npm run lint | TypeScript clean |
| npm test | 25/25 including guest handlers, award matching, URL policy and ranking fixtures. Node module mocking uses an experimental flag. |
| npm run eval | Three rank and separation pairs passed. No ranking model change or human quality claim. |
| npm run build | Passed. Entry JS 370.74 kB, 110.90 kB gzip |
| npm run test:api | 17/17 including the parent suite |
| npm run test:e2e | 38/38 Chromium (19 journeys per theme). Includes four-way comparison, reload, export, keyboard and candidate switching, partial data, invalid input, proxy failure, retry and empty states. |
| npm run verify:postgres | Passed migration, schema check, smoke and 17/17 API checks on a disposable loopback PostgreSQL 17.12 cluster. Repeated successfully. |

A separate loopback HTTPS proxy served the production-mode build with test-only TLS credentials and PostgreSQL. Readiness returned zero launch blockers and a ready database. Signup, secure HttpOnly session, workspace write, logout, login and readback passed. The reported ORCID returned 200 with a public name and unverified institution. The built-in example returned ten records from 50 candidates with partial coverage. Chromium opened evidence, saved, compared two and restored the selection on reload. A repeat used the cache. The guest handler also returned 200 locally for ORCID and a public HTML page. The proxy, server and database were stopped.

| Chromium fixture | Before on deployed revision rebuilt locally | Phase 1 |
| --- | --- | --- |
| Desktop | [1440](screenshots/v2-production-1440.jpg) | [1440](screenshots/v2-after-1440.jpg) |
| Phone | [375](screenshots/v2-production-375.jpg) | [375](screenshots/v2-after-375.jpg) |

## Deployment and rollback

Use one long-running Node service for the full workspace. Build and start instructions are in the [README](../README.md). Keep HTTPS callbacks, credentialed cookies, raw Stripe webhooks and API under one public origin. This avoids function time limits during multi-source enrichment and reuses the process Postgres pool. Budget pool connections across replicas. Prefer persistent cache and disable PRECOMPUTE_ON_STARTUP on replicas. Existing warmup runs per process and has no durable queue. A restart can interrupt work.

The Vercel guest path preserves separate discovery and awards functions and adds ingest-profile. It has no account, Google callback, billing or full readiness service. Cold starts, provider delays and ephemeral caches can affect results. Configure shared edge rate limiting before public rollout. Per-instance limits reset on cold starts. The current production alias still points to the old revision.

Environment names are in .env.example. Full hosting uses APP_ENV, NODE_ENV, PUBLIC_APP_URL, APP_URL, PORT, optional BIND_HOST, PERSISTENCE_DRIVER, DATABASE_URL, DATABASE_SSL, SESSION_SECRET, COOKIE_SECURE, COOKIE_SAMESITE and CORS_ORIGINS. Optional integrations use OPENALEX_EMAIL, OPENALEX_API_KEY, SEMANTIC_SCHOLAR_API_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and STRIPE_PRICE_ID. Never enable MENTORFIT_API_TEST_MODE outside isolated tests.

No schema migration was added. Storage keys and prior records remain readable. A rollback can restore the prior deployment artifact without deleting data. Preserve the current workspace first because older free clients trim comparisons to two. The old guest deployment lacks manual preview. Only Vercel previews were created. No production settings or credentials changed.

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
2. Check restart and cache behavior, shared rate limits and provider latency under load before public release. No production promotion, schema migration or new paid service was requested or performed.
3. For Phase 3, establish candidate eligibility and retrieval fixtures, review evidence quality and expand ranking evaluations before changing scoring.
