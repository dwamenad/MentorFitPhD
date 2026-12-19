# MentorFit 2.0 audit • 19 December 2026

The local master was unborn with no files, upstream or remote. Fetched dwamenad/MentorFitPhD master 63a21ea into codex/mentorfit-reliability. No tracked AGENTS.md or CI workflow. README, package scripts, lockfile, vercel.json, Express routes, Drizzle schema, SQL migration 0001, app state and both test harnesses reviewed. The older Prisma prompt is obsolete.

## Baseline

npm ci --no-audit --no-fund installed 508 packages using npm 8.5.1. Default Node 17.6 is too old. ChatGPT's bundled Node 24.24 failed macOS native Rollup library validation. With standalone Node 22.23.4, npm run verify passed lint, 12/12 npm test, all three npm run eval rank/separation pairs, npm run build (entry JS 363.73 kB, 106.21 gzip) and 15/15 npm run test:api including parent. Browser launch failed because Chromium shell 1228 was absent. After playwright install chromium --only-shell, npm run test:e2e passed 1/1. The original Playwright server was Vite preview with API mocks. No disposable Postgres was supplied.

## Public host and revision

HTTPS probes of mentorfit-inky.vercel.app returned Vercel HTML 200 at / and text/plain 404 NOT_FOUND at GET /api/health, /api/readiness, /api/auth/me and POST /api/ingest-profile with an empty JSON object. The public index-BcdnAsUG.js posts to that same relative path. Local index-WOXgKGnS.js differs and the live wording differs too. No public commit marker or working Express origin identified. These results establish a missing route on this hostname only. They cannot explain the earlier NIH results or prove revision parity. vercel.json produces dist and excludes API paths from its SPA rewrite without forwarding them. Express also allowed unknown API GETs through to the HTML fallback. The client parsed every response as JSON.

## Workflow and risks

- App → Onboarding → useMentorFitApp saves a local profile and calls discover-researchers. OpenAlex retrieval has a 50-author budget, with the server limiting free responses to ten. ORCID, Semantic Scholar, public pages and NIH enrich records. Optional failures may yield partial evidence. Dashboard filtering applies to loaded records. A saved profile without a pool could cancel its own bootstrap when loading flags changed.
- ManualProfessorDialog → ingest-profile → faculty-page metadata and mentor-engine → explicit add. Changing the URL left a stale confirmation active. Failed metadata could be cached. Manual evidence is unverified. No separate public awards API exists in this checkout. ResearcherDetailPanel displays funding evidence and caveats, score audit and report download via lib/report.
- Dashboard always opened a portal while xl:hidden hid its popup and a second desktop panel remained mounted. The hook and dashboard separately capped free comparison at two despite pricing and workspace normalization supporting four. Shortlist limits are independent. Edit lacked cancel and empty states lacked direct recovery.
- mentorfit.* local storage is normalized on hydration. Session bootstrap and PUT /api/workspace sync accounts. Remote nonempty state can supersede local edits, requiring conflict handling in Phase 5. File persistence and Postgres share the store interface. Migration 0001 covers identities, sessions, workspace, profiles, sources, publications, matches, audits, lists, ingestion, runs and cache. No schema change needed.
- PricingDialog uses auth configuration, checkout creation/status and signed raw webhook. Google redirects use /auth/google/*. Health is liveness. Readiness reports configuration and database diagnostics, not provider uptime. See .env.example for variable names.
- Browser fixtures cover loading, empty and no-match recovery, partial faculty coverage, failed preview and reload. Stale publication scoring is unit tested. No distinct stale-cache UI was found. Screenshots in screenshots/v2-before-* show fixture dossiers in clean Chromium contexts at 375 and 1440.
