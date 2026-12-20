# MentorFit

<p align="center">
  <strong>Discovery-backed advisor matching for PhD applicants.</strong><br />
  MentorFit builds a live pool of researchers from public academic sources, scores them against a student profile, and lets you compare your shortlist side-by-side.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-111827?style=for-the-badge&logo=react&logoColor=61dafb" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-111827?style=for-the-badge&logo=typescript&logoColor=3178c6" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-111827?style=for-the-badge&logo=vite&logoColor=646cff" />
  <img alt="Express" src="https://img.shields.io/badge/Express-4-111827?style=for-the-badge&logo=express&logoColor=ffffff" />
  <img alt="OpenAlex" src="https://img.shields.io/badge/OpenAlex-Live_Discovery-111827?style=for-the-badge" />
  <img alt="ORCID" src="https://img.shields.io/badge/ORCID-Enrichment-111827?style=for-the-badge&logo=orcid&logoColor=a6ce39" />
</p>

<p align="center">
  <a href="#why-it-feels-different">Why It Feels Different</a> •
  <a href="#see-the-app">See The App</a> •
  <a href="#how-it-works">How It Works</a> •
  <a href="#run-it-locally">Run It Locally</a>
</p>

<p align="center">
  <img src="./docs/screenshots/dashboard-ranked-current.png" alt="MentorFit ranked discovery dashboard" width="100%" />
</p>

## Why It Feels Different

MentorFit is not a static faculty directory and it is not a generic chatbot wrapper. It is a local-first decision-support app that helps a student answer a specific question:

**Which researchers fit my interests, methods, priorities, and target geography, and how do my hand-picked professors compare to that pool?**

### Current workflow

1. Build a student profile with field, interests, methods, career goal, weights, and optional country filters.
2. Discover researchers from OpenAlex, ORCID, Semantic Scholar enrichment, public faculty or lab pages, and optional NIH funding evidence.
3. Rank that pool with a deterministic scoring rubric.
4. Paste your own professor URL to score a manual candidate with the same engine.
5. Compare up to four professors side-by-side.

### What is new in this version

- Live academic discovery instead of the old starter dataset
- Country filtering for `US`, `UK`, `France`, and `Canada`
- Discovery status reporting in the UI with per-source success or degraded states
- A visible compare workflow with shortlist selection and side-by-side analysis
- Account workspace sync with local file-backed storage
- Production-ready persistence driver selection: local file mode for development and Postgres mode for deployment
- Google OAuth and Stripe checkout infrastructure with readiness diagnostics
- A Build Status panel that shows configured integrations and remaining launch work
- Split scoring: `fitScore` stays separate from `evidenceConfidenceScore`
- Structured `scoreAudit` output for weighted inputs, evidence, caveats, missing evidence, and verification suggestions
- Identity confidence metadata for OpenAlex/ORCID/Semantic Scholar/faculty/manual URL resolution
- Duplicate detection that merges high-confidence duplicates and warns on ambiguous ones
- Server-side caching and source-specific discovery services
- Persistence-backed API cache records with source, input hash, payload, status, and expiration metadata
- OpenAlex-first institution resolution with ORCID as fallback enrichment
- A larger discovery pool cap of `50` candidate authors per run
- Browser-level Playwright coverage for onboarding, ranking, manual evaluation, shortlist, comparison, report download, and refresh persistence

## See The App

| Ranked discovery pool | Compare shortlisted professors |
|---|---|
| ![Ranked dashboard](./docs/screenshots/dashboard-ranked-current.png) | ![Compare view](./docs/screenshots/dashboard-compare-current.png) |

| Profile editor with country filters |
|---|
| ![Profile editor](./docs/screenshots/profile-editor-current.png) |

## How It Works

```mermaid
flowchart LR
    A["Student Profile"] --> B["OpenAlex query builder"]
    B --> C["Candidate author pool"]
    C --> D["Author enrichment"]
    D --> D1["ORCID"]
    D --> D2["Semantic Scholar (optional)"]
    D --> D3["Faculty / lab pages"]
    D1 --> E["Normalized professor records"]
    D2 --> E
    D3 --> E
    E --> F["Deterministic scoring engine"]
    F --> G["Ranked results"]
    G --> H["Compare view + manual URL ingest"]
```

### Core product surfaces

| Surface | What it does |
|---|---|
| `Onboarding` | Captures the student profile, weights, and optional country preferences |
| `Ranked Results` | Shows the live discovery pool scored against the student profile |
| `Discovery Sources` | Explains which upstream sources succeeded, degraded, or were skipped |
| `Add URL` | Ingests a professor page, ORCID page, lab page, or Scholar URL manually |
| `Compare View` | Puts up to four professors side-by-side across fit, evidence confidence, identity confidence, source confidence, and verification needs |
| `Build Status` | Shows what is ready, what needs env setup, and what remains before launch |

<details>
<summary><strong>Discovery Stack</strong></summary>

- **OpenAlex**: primary source for author identity, recent works, topics, and institution context
- **ORCID**: public identity enrichment, biography, employment metadata, and external URLs
- **Semantic Scholar**: optional enrichment when `SEMANTIC_SCHOLAR_API_KEY` is configured
- **NIH funding / ScienceDex methodology**: optional US-focused evidence of active NIH projects. MentorFit queries the official NIH RePORTER API, whose public funding model is documented by ScienceDex; this signal is shown separately and never treated as proof of advising availability or mentorship quality.
- **Faculty / lab pages**: metadata previews and public-facing context

Google Scholar remains optional. It is used as a manual input or supporting URL, not as the main dataset backbone.
</details>

<details>
<summary><strong>Scoring Model</strong></summary>

MentorFit uses a deterministic heuristic scorer. It is transparent and adjustable, not an opaque learned ranking model.

The app now separates two trust concepts:

- **Fit score**: topic, methods, trajectory, activity, network, public advising/activity evidence, and career alignment weighted by the student profile.
- **Evidence confidence score**: source confidence, OpenAlex presence, ORCID confirmation, Semantic Scholar confirmation, faculty/lab/manual URL evidence, NIH funding corroboration where available, publication recency, affiliation confidence, and identity ambiguity.

`overallScore` remains for compatibility and currently tracks the deterministic fit score. Evidence confidence is shown separately so a researcher can be a strong topical fit while still requiring manual source verification.

Current subscores:

- Topic overlap
- Methods fit
- Trajectory
- Activity
- Network
- Advising evidence
- Career alignment

The overall score is a weighted average using the student's own preference sliders.

Advising evidence is not a mentorship quality score. It reflects public evidence related to advising activity, lab visibility, and academic activity. It does not measure mentorship quality directly.
</details>

<details>
<summary><strong>Identity Resolution</strong></summary>

Every professor profile can carry `identityResolution` metadata:

- Confidence: `high`, `medium`, or `low`
- Matched sources: OpenAlex, ORCID, Semantic Scholar, faculty page, or manual URL
- Identifiers: OpenAlex ID, ORCID ID, Semantic Scholar ID where available
- Evidence and warnings
- Possible duplicate IDs

High-confidence duplicates are merged when identifiers or strong publication/name/institution evidence agree. Medium/low-confidence duplicates are not silently merged; they stay visible with warnings.
</details>

<details>
<summary><strong>Ranking Evaluation Fixtures</strong></summary>

The repository includes deterministic fixture tests under `tests/fixtures/ranking-evaluation/`.

Covered profiles:

- Cognitive neuroscience
- Behavioral economics
- Public health / health policy
- Education policy
- Political psychology
- Computational social science
- Sociology / social work

The tests verify strong-vs-weak ranking separation, topic/method weight sensitivity, stale activity penalties, lower confidence for manual URL-only profiles, duplicate detection, advising evidence limits, score-audit consistency, and predictable reranking when weights change.
</details>

<details>
<summary><strong>Reliability Notes</strong></summary>

- Discovery is cached server-side for speed and rate-limit safety
- Institution resolution prefers OpenAlex `last_known_institutions`
- Some source signals are intentionally marked as degraded or skipped when enrichment is partial
- Public advising/activity evidence is heuristic and should be validated manually before outreach
</details>

## Project Structure

```text
MentorFit/
├── server/
│   ├── db/
│   │   ├── migrations/
│   │   ├── migrate.ts
│   │   └── schema.ts
│   ├── discovery.ts
│   └── services/
│       ├── cache.ts
│       ├── faculty-page.ts
│       ├── google-oauth.ts
│       ├── http.ts
│       ├── openalex.ts
│       ├── orcid.ts
│       ├── persistence/
│       ├── readiness.ts
│       ├── store.ts
│       └── semantic-scholar.ts
├── src/
│   ├── components/
│   ├── lib/
│   └── types.ts
└── docs/screenshots/
```

## Run It Locally

Use standalone Node 22.23.4 as the tested baseline. Browser tests run in light and dark themes and need the matching Chromium build. Run `npx playwright install chromium --only-shell` after installing packages. See the [2.0 audit](docs/mentorfit-v2-audit.md) and [implementation status](docs/mentorfit-v2-implementation-status.md).

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

If port `3000` is already in use:

```bash
PORT=3002 APP_URL=http://localhost:3002 npm run dev
```

### Useful commands

```bash
npm run dev
npm test
npm run test:api
npm run test:e2e
npm run lint
npm run build
npm run eval
npm run db:migrate
npm run db:check
npm run smoke:postgres
npm run verify
npm run verify:local
npm run verify:e2e
npm run verify:postgres
```

`npm run test:api` is self-contained: it starts an isolated local server on an available port, waits for the health check, runs the API integration suite, and shuts the server down.

### Environment

Create a `.env` file if you want richer source coverage or production persistence.

```bash
PORT=3000
APP_URL=http://localhost:3000
PUBLIC_APP_URL=http://localhost:3000
APP_ENV=development
SESSION_SECRET=
COOKIE_SECURE=false
COOKIE_SAMESITE=Lax
CORS_ORIGINS=
PERSISTENCE_DRIVER=file
DATABASE_URL=
DATABASE_SSL=false
PRECOMPUTE_ON_STARTUP=true
OPENALEX_EMAIL=you@example.com
OPENALEX_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
GOOGLE_OAUTH_REQUIRED=false
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_ID=
STRIPE_PRO_PRICE_LABEL=
STRIPE_REQUIRED=false
```

Notes:

- `PERSISTENCE_DRIVER=file` is the default local mode and stores users, sessions, workspaces, and API cache records in `.data/mentorfit/store.json`.
- `PERSISTENCE_DRIVER=postgres` requires `DATABASE_URL`; startup fails clearly if it is missing.
- `npm run db:migrate` applies the Postgres schema for users, sessions, workspaces, profiles, professors, sources, publications, matches, audits, shortlists, comparisons, discovery runs, manual ingests, and API cache.
- `npm run db:check` verifies database connectivity and required tables.
- `npm run smoke:postgres` creates namespaced `mentorfit_smoke_...` records, verifies workspace/identity/score-audit JSON preservation, and cleans them up.
- `PRECOMPUTE_ON_STARTUP=false` disables the background discovery warmup job for tests or constrained environments.
- `APP_ENV=production` enables launch-blocking validation. `NODE_ENV=production` still controls static asset serving, so local production-like API tests can use `NODE_ENV=production APP_ENV=development`.
- `PUBLIC_APP_URL` is the canonical hosted URL for redirects, CORS, and cookie safety. Use HTTPS in production.
- `SESSION_SECRET` should be a 32+ character secret in production.
- `COOKIE_SECURE=true` and `COOKIE_SAMESITE=Lax` are the default production-safe deployment posture for the current same-site Express/Vite topology.
- `CORS_ORIGINS` can add comma-separated hosted frontend origins when frontend/backend are split.
- `OPENALEX_EMAIL` is recommended so OpenAlex requests identify your client cleanly.
- `OPENALEX_API_KEY` is optional and only needed if your OpenAlex setup requires one.
- `SEMANTIC_SCHOLAR_API_KEY` is optional. Without it, Semantic Scholar is skipped gracefully.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` enable Google sign-in. Missing credentials produce readiness warnings without crashing local development. Set `GOOGLE_OAUTH_REQUIRED=true` only when Google sign-in is a launch requirement.
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET` enable paid checkout and plan updates. Set `STRIPE_REQUIRED=true` only when billing is a launch requirement.
- `/api/readiness` and the in-app Build Status panel show which integrations are configured.
- Google Scholar is intentionally not a primary dataset source. It remains optional/manual input because OpenAlex, ORCID, Semantic Scholar, and faculty/lab pages provide a more auditable data backbone.

### Persistence modes

Local development:

```bash
PERSISTENCE_DRIVER=file npm run dev
```

Production or staging:

```bash
PERSISTENCE_DRIVER=postgres DATABASE_URL=postgres://... npm run db:migrate
PERSISTENCE_DRIVER=postgres DATABASE_URL=postgres://... npm run db:check
PERSISTENCE_DRIVER=postgres DATABASE_URL=postgres://... npm run smoke:postgres
PERSISTENCE_DRIVER=postgres DATABASE_URL=postgres://... npm run dev
```

Workspace state preserves `studentProfile`, `professors`, `matches`, `discoveryMeta`, `shortlistIds`, `comparisonIds`, and `updatedAt`. The file driver remains a local fallback; the Postgres driver is the production path.

### Deployment checklist

> **Hosting boundary**
> The checked-in Vercel build serves the guest SPA, OpenAlex discovery, NIH/NSF awards and manual previews. Health and readiness describe guest capabilities only. Account and billing routes return a structured guest-only response. Use a single Node service for the complete workspace. Install with `npm ci --include=dev`, build with `npm run build`, then run `npm start`. Keep tsx available at runtime. Route the whole HTTPS origin to Express, including /api and /auth/google. Configure shared rate limits before wider public access.

- Set `PERSISTENCE_DRIVER=postgres` and `DATABASE_URL`.
- Use an isolated staging database for migration and smoke verification. Keep production changes in a separately approved release.
- Set `APP_ENV=production`, `PUBLIC_APP_URL`, and `APP_URL` to the HTTPS production URL.
- Set `SESSION_SECRET` to a 32+ character value and `COOKIE_SECURE=true`.
- Set `CORS_ORIGINS` if the frontend and backend are on different origins.
- Configure Google OAuth values if account sign-in should support Google. The Google Cloud callback URL must exactly match `GOOGLE_CALLBACK_URL`, ending in `/auth/google/callback`.
- Configure Stripe values if paid plans should be available. Stripe webhook endpoint should point to `/api/billing/webhook`, with the signing secret in `STRIPE_WEBHOOK_SECRET`.
- Add `OPENALEX_EMAIL` and optional enrichment keys.
- Run `npm run verify` before launch; it includes typechecking, ranking/security regression tests, evaluation, production build, isolated API integration tests, and Playwright.
- Run `npm run verify:postgres` only with a disposable database. It runs migrations and writes test accounts.

### CI command groups

```bash
npm run verify:local     # lint + ranking tests + eval + build + isolated API suite
npm run verify:e2e       # Playwright browser flow
npm run verify           # local verification plus Playwright
npm run verify:postgres  # db check + migrate + smoke + API tests with postgres driver
```

`verify:postgres` requires a real `DATABASE_URL` and should run against a disposable staging database or a production-safe migration window.

### Rollback notes

- Keep `PERSISTENCE_DRIVER=file` available for local recovery only; do not switch production traffic back to file mode except for emergency read-only inspection.
- Before rolling back a deployed release, keep the database snapshot and activity logs for the failed build.
- SQL migrations are additive in this pass. If rollback is needed, deploy the previous app version against the same schema rather than dropping tables.
- Disable `PRECOMPUTE_ON_STARTUP` if warmup traffic is causing external API pressure during an incident.

## What This Build Optimizes For

- A fast MVP loop
- Transparent ranking logic
- Local-first browser persistence
- Honest source confidence
- Better discovery before outreach

## Limitations

- This is still an MVP and not a definitive advisor recommender
- Rankings are heuristic, not predictive or benchmarked
- Advising evidence is a public activity signal, not a measurement of mentorship quality
- Some faculty and lab pages are sparse or inconsistent
- Discovery depth and latency increase with larger candidate pools
- Local file-backed account storage is for development only; real multi-user production traffic should run with the Postgres driver
- Postgres stores the MVP workspace as JSONB intentionally; the normalized tables exist for production spine expansion without forcing early over-normalization
- Live Postgres production readiness cannot be claimed until `npm run db:migrate`, `npm run db:check`, `npm run smoke:postgres`, and API tests run with a real hosted `DATABASE_URL`

## Related Notes

- Product and architecture prompt: [docs/codex-build-prompt.md](./docs/codex-build-prompt.md)

### Optional usage statistics

Open **Privacy and usage statistics** on the homepage or in the workspace menu. Statistics are off by default. Opting in stores aggregate action counts and timings in this browser under `mentorfit.usage.v1`. They are separate from workspace exports and account sync. No analytics service receives them. Normal searches still contact the discovery service and public sources.

Turning statistics off or resetting the workspace erases the counters. Consent and counts expire together 30 days after opt-in. An expired record is removed the next time MentorFit reads it. See [implementation status](docs/mentorfit-v2-implementation-status.md) for metric definitions.

The Vercel guest deployment has no paid upgrades. For an account-enabled deployment, only set `STRIPE_PRO_PRICE_LABEL` to a verified description of the configured Stripe price. The display label does not set the charge.
