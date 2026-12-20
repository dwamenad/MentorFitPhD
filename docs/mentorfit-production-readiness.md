# MentorFit 2.0 production readiness audit

20 December 2026 UTC · Master implementation plan, Phases 1–7 and Phase 0 prerequisites

**Historical audit.** [Phase 8 follow-up](mentorfit-v2-implementation-status.md#phase-8a--release-preservation) records the subsequent branch publication, account isolation fix and verification. The findings below describe the original Phase 7 checkout.

**Decision — continue the existing guest release. Hold accounts, billing and experimental ranking.** The public guest path passed a fresh smoke test. The full-service release has an account isolation blocker, incomplete hosted integration checks and no demonstrated end-to-end recovery procedure. The seven phase releases document shipped scope. Several master-plan gates remain open.

## Release identity and reproducibility

- [Primary](https://mentorfit-phd.vercel.app) and [secondary](https://mentorfit-inky.vercel.app) resolved to [the same READY production deployment](https://vercel.com/dwamenads-projects/mentorfit/8oaJtnMobcus6jzsjc4bdx5hcPkJ), app commit `0aa21f6e2f7d177b44be57658eae8629d9e1e5f0`. The audited local branch `codex/mentorfit-reliability` at `fc28096` adds only release documentation and screenshots. No runtime or deployment changes were made for this audit.
- The checkout has no Git remote configured. A direct GitHub ref check returned master `63a21ea` and no matching feature branch. A fresh master checkout cannot reproduce this release. The local CI definition is present. No successful hosted run for this revision was established.
- [Phase 0 inventory](mentorfit-v2-audit.md) and [phase history, screenshots and rollback IDs](mentorfit-v2-implementation-status.md) preserve the original baseline. Used Node 22.23.4 because the default shell resolves to 17.6.0. This audit reused the installed dependencies. The earlier clean install is historical evidence.

## Release blocker — browser data can cross account boundaries

**Reproduced locally with synthetic data.** A fresh Playwright context loaded the built SPA with intercepted HTTP responses. Account A received a synthetic profile, signed out through the UI, then the browser reloaded with an empty account B session. The client issued **two workspace PUTs containing A's profile under B's session with zero confirmation prompts**. Both writes were intercepted. No actual account or production database was used. This establishes client behavior only. The public guest API returned 503 GUEST_ONLY for workspace access.

The shared keys in [persistence.ts](../src/lib/persistence.ts) retain workspace data after sign-out. In [useMentorFitApp.ts](../src/hooks/useMentorFitApp.ts#L146), the conflict prompt only covers two nonempty workspaces. Empty remote state triggers automatic upload. The delayed save effect can also write after hydration. [PostgreSQL revision checks](../server/services/persistence/postgres-driver.ts#L214) protect against stale revisions but cannot determine who owned local data.

**Required acceptance test before enabling sign-in**

1. Isolate guest data and each account's browser data. Treat legacy unowned records as private, preserve them and require explicit import. Clear visible account state on logout. Never silently attach a guest or previous user's workspace.
2. Bind queued saves and responses to their originating session. Cancel pending work on session changes. Test delayed saves, cancellation, failed logout, two tabs, conflicting revisions and returning to the original account.
3. Repeat the A → sign-out → empty B scenario against disposable hosted PostgreSQL. Require zero A data in B's UI, network writes, exports and database. Verify A's original workspace survives. Exercise signup, password login and Google callbacks.

## Phase-by-phase findings

| Phase | Evidence of delivery | Remaining gate |
| --- | --- | --- |
| 0 · Baseline | Inventory, original failures, regression history, build and deployment records exist. | Preserve the exact release in version control, pin the supported Node toolchain locally and verify CI from a clean checkout. |
| 1 · Hosting and reliability | Vercel serves the SPA and guest functions. JSON errors, manual ORCID preview, retry, dossier focus, four-way comparison and reload passed. | [Guest readiness](../api/guest-status.ts) describes enabled tools without checking provider health. Hosted Express, real session cookies, OAuth redirects, billing callbacks, restart, pool limits and provider failure under sustained traffic remain unverified. |
| 2 · Product experience | Example and guided inputs, responsive results, evidence, saved applications, filters and keyboard paths work in Chromium. | Role and verified-cycle filtering lack general evidence coverage. Keep unsupported filters hidden. Test whether applicants understand the sampled pool, unknown evidence and where to find applications under Saved. |
| 3 · Discovery and scoring | Versioned baseline, expansion, claim records, identity tests and opt-in experimental scorer exist. | The promotion gate is open. Synthetic labels cannot establish real retrieval recall or applicant relevance. Inspect manual versus discovered evidence parity and proxy weights. Validate Methods First cases with independent judgments. |
| 4 · Researcher intelligence | Linked dossiers, publication links, NIH/NSF provider adapters, attribution safeguards and separate award statuses exist. | [The reviewed directory](../src/lib/opportunities.ts#L19) contains one Caltech record. Lab recruitment, program terms, deadlines and guarantees generally remain unknown. Add reviewed cycle-specific sources and expiry checks before wider claims. |
| 5 · Applications | Save, compare, reading list, drafts, stage tracking, CSV/report/JSON, reload, reset and revision checks exist. | Resolve the isolation blocker above. Prove export/restore and account erasure. Reconcile 40 guest saves with five free-account saves without dropping records. The UI checks the plan while workspace normalization caps at 40. |
| 6 · Quality and safety | Local regression, axe checks, responsive screenshots, performance sample and disposable PostgreSQL passed. | Complete manual assistive technology, physical touch, high zoom, WebKit and Firefox checks. Demonstrate shared traffic limits, source outage alerts, backup restoration, deletion and rollback. Per-instance limits alone cannot demonstrate aggregate capacity. |
| 7 · Analytics and commercial scope | Opt-in browser counts, ratings, expiry, erasure, plan copy and public explanation are live. | Local counts support individual inspection only. Paper saves can start application records, and inactivity approximates returns. Neither establishes completed applications or population retention. Validate value and willingness to pay before pricing experiments. Keep collection local unless separately approved. |

### Evidence consistency and ranking review

- [AdvisorAwards](../src/components/dashboard/AdvisorAwards.tsx#L37) stores on-demand results in `awardRecords`. [Cards](../src/components/ProfessorCard.tsx#L47) and the [NIH filter](../src/components/Dashboard.tsx#L141) check `fundingEvidence.activeProjectCount`. [Comparison](../src/components/ComparisonView.tsx#L69) hardcodes recruiting as unknown. Create a common evidence summary for cards, filters, comparison and exports. Test a confirmed award, expired award, ambiguous PI, unavailable source, no match, closed program and unknown lab separately. Keep project funding distinct from student funding.
- [The baseline](../src/lib/mentor-engine.ts#L905) includes a network score from coauthors and venues. The mentorship dimension uses highlights, source type and recent publication count for discovery but assigns zero to manual records. These signals do not establish teaching or advising quality. Preserve existing scores and version, clarify their limitations and assess bias before any future model change.
- [Synthetic-3.2](../tests/eval-phase3.ts) uses seven queries, 42 records and 14 identity pairs. Zero synthetic identity errors were observed. The literal fixture hybrid raised nDCG@10 from 0.8906 to 0.9448 while precision@10 stayed 0.3286 and pool recall stayed 0.8214. Source-fetched share fell from 82.86% to 32.86% and recent-publication share from 97.14% to 72.86%. The metadata-only variant also lost coverage and freshness. The evaluator makes zero external calls. Pool recall measures reranking within known fixtures.
- Keep `VITE_MENTORFIT_HYBRID` unset. Build a versioned, independently judged set covering hard negatives, sparse and early-career profiles, identity conflicts, interdisciplinary work, geographic constraints and manual/discovered pairs. Agree on per-discipline non-regression thresholds before evaluating. Measure retrieval separately from ranking and record provider calls, latency and cost. Require explicit review before promotion.

## Fresh verification

| Check | Result and boundary |
| --- | --- |
| `npm run verify` | TypeScript, 39 unit tests, ranking separation, build, 18 API checks and 66 Chromium tests passed. Both themes covered. |
| `npm run verify:postgres` | Isolated loopback cluster, migration, 14/14 tables, smoke and 18 API checks passed. Cluster stopped. This reruns the API suite on another backend. |
| `npm run eval:phase3` | Both evaluation variants completed. No promotion decision is enforced by this reporting script. |
| `npm run measure` | 15 local fixture runs. Initial JS 208,275 gzip bytes. p50 / p95 ms for first contentful paint 48 / 52, API 3.6 / 10.2 and example to evidence 100.1 / 109.5. Within documented budgets. Only the byte ceiling is asserted. These timings exclude live provider load. |
| `npm audit` | Zero reported dependency vulnerabilities. No independent security certification. |
| Production guest smoke | Guest health/readiness, accounts disabled, workspace blocked, JSON validation, ORCID preview, NIH matches and NSF no-match observed. Discovery returned 10 of 50 and expansion six different results. Dossier showed `mentorfit-score-v2.0-trust-audit`. Comparison, save, application, reading list, exports, mobile, reload, feedback and local erasure passed in an isolated browser. Only the primary alias received the full journey. |

## Recommended release sequence

1. **Now — preserve the working release.** With authorization, publish the branch for review and protect the exact deployed commit. Run locked clean CI and a protected guest preview from that revision. Verify rollback and identify the canonical public origin. The two aliases have separate local storage. Provide migration guidance before redirecting either.
2. **Before inviting account users — isolate and recover data.** Fix the reproduced issue, enforce plan rules consistently and verify conflict recovery, export/import, deletion and restoration. Agree on acceptable data loss and restore time, then demonstrate both on disposable data.
3. **Before full-service release — stage separately.** Use a nonproduction Express host, disposable PostgreSQL with verified TLS, Google test credentials and Stripe sandbox only. Test session expiry, origin checks, callbacks, webhook signatures, duplicate delivery, entitlement transitions and rollback. Keep paid checkout disabled pending approval.
4. **Before wider guest distribution — verify operations and evidence.** Test cold starts, cache misses, throttling and partial provider failures against the 60/30/15-second discovery/preview/awards function limits. Set traffic budgets and alerts using measured results. Finish the accessibility matrix and reconcile evidence displays. These checks can proceed alongside account work.
5. **Separate decisions — ranking and commercialization.** Preserve the baseline and free guest tools until their independent review gates pass. Full-service readiness does not require promoting the hybrid or launching a paid tier.
