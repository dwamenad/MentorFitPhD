# MentorFit Current State

Updated: 2026-08-11

## Repository

- Branch: `master`
- HEAD: `66a42cc4513a648fb76ef2b65d860c8bb77accbd` (`feat: sync account workspace with shortlist ui flows`)
- Working tree: dirty. The product, discovery, persistence, source enrichment, and UI refinements are present locally and not yet committed.

## Live Local Surface

- App: use the port printed by `npm run dev` (defaults to `http://localhost:3000/`).
- Health: `GET /api/health` returns `{ "status": "ok" }`.
- Runtime: development mode with file-backed persistence and API cache.
- Readiness: `20 ready`, `6 attention`, `1 todo`; no local launch blockers.

## Implemented Product Surface

- Onboarding captures discipline, research interests, methods, career direction, countries, and scoring preferences.
- Discovery uses OpenAlex as the identity anchor, enriches with ORCID, optionally enriches with Semantic Scholar, previews faculty/lab pages, and can surface NIH funding evidence sourced from NIH RePORTER.
- Results separate research fit from evidence confidence, show provenance, identity/completeness signals, score audits, caveats, sorting, filtering, and a dedicated evidence dossier.
- Manual public-URL evaluation previews source type and confidence before merging a researcher into the same ranked pool.
- Manual URL evaluation now treats page metadata as page metadata: it no longer invents publications, methods, coauthors, advising evidence, or affiliation details that were not present in the fetched source.
- Shortlist, downloadable researcher reports, and side-by-side comparison are supported.
- Comparison is now explicit: opening a researcher card only changes the evidence dossier; the Compare action builds a visible selection tray with selected names, remove controls, a clear action, and a readiness state before entering comparison.
- Discovery enrichment is capped at four concurrent researcher builds to reduce OpenAlex rate-limit bursts from the 50-candidate pool.
- The mobile workspace now provides profile, refresh, status, account, pricing, and reset actions; researcher dossiers and report downloads are reachable below the desktop breakpoint.
- Reset requires confirmation, mobile filters and research context are collapsible, onboarding controls have keyboard semantics, and onboarding steps restore focus/scroll context.
- The landing page uses a clearer evidence-workspace narrative and does not render unverified sample testimonials.

## Verification

| Check | Result | Notes |
| --- | --- | --- |
| `npm run lint` | PASS | TypeScript emits no errors. |
| `npm test` | PASS | 12 ranking, trust, persistence-selection, evidence-integrity, and SSRF regression tests pass. |
| `npm run build` | PASS | Vite production build completes. |
| `npm run test:e2e` | PASS | Playwright covers onboarding, score audit, manual evaluation, shortlist, explicit comparison, report download, and persistence. |
| `npm run test:api` | PASS | Self-starting, isolated API suite covers 15 auth, workspace, discovery, manual-ingest, billing, and readiness cases. |
| `npm run eval` | PASS | Ranking-quality suite succeeds at 100%; MRR is 1.000. |
| Browser interaction check | PASS | Landing and dashboard checked at 390px and 1440px in dark/light themes; mobile menu, reset confirmation, dossier, and report action are reachable with no console errors or warnings. |

## Production Follow-Up

1. Replace the current frontend-only Vercel configuration with a Node/Express-capable deployment or a supported serverless adapter. The current `vercel.json` does not provide `/api/*` handlers.
2. Configure Postgres before production: `DATABASE_URL`, `PERSISTENCE_DRIVER=postgres`, then run `npm run db:migrate`, `npm run db:check`, and `npm run verify:postgres` against the target database.
3. Configure production security: a 32+ character `SESSION_SECRET`, canonical `PUBLIC_APP_URL`, HTTPS, and secure cookies.
4. Configure optional services only when enabled: Google OAuth callback/credentials, Stripe secret/webhook/price values, `OPENALEX_EMAIL`, and `SEMANTIC_SCHOLAR_API_KEY`.
5. Move Stripe webhook-event deduplication to durable storage before relying on billing across restarts or multiple instances; the current guard is process-local.
6. Validate discovery relevance and latency with real users, especially for narrow interdisciplinary profiles; OpenAlex candidate quality still needs empirical review after public launch.

## Constraints

- Google Scholar is optional manual input or enrichment, not the primary discovery dataset.
- NIH funding evidence is a public research-capacity signal, not evidence of mentorship quality or student availability.
- The local app is feature-complete for development but is not production-ready until its deployment environment and Postgres persistence are configured.
- The checked-in `vercel.json` is a static frontend configuration only; it cannot serve the Express API used by the product.
- Stripe webhook duplicate-event tracking is in-process only and is not durable across restarts or concurrent instances.
