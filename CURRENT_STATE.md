# MentorFit Simplified

Last checked December 25, 2026. The public site and the latest branch have different homepages.

## Live in production

[Open MentorFit](https://mentorfit-phd.vercel.app/) · [Production deployment](https://vercel.com/dwamenads-projects/mentorfit/5t3WffKtCUQqpx6asLi4fGvH8W1Y) · [Release code](https://github.com/dwamenad/MentorFitPhD/commit/de294b27534ecc759bd2949a82e58e454083de5a)

On December 24, Vercel rebuilt the approved Simplified preview as production deployment `dpl_5t3WffKtCUQqpx6asLi4fGvH8W1Y`. On December 25 the production alias still pointed to that deployment. The health endpoint reported guest mode. Account creation, Google sign-in and Stripe were disabled.

- Discover searches by topic, person, institution, department or public profile URL. Preferences are optional. Research relevance, documented doctoral roles and recruiting status are separate judgments.
- Profiles show up to three papers first. Publications, Opportunities and Sources provide the full catalog, verification links, NIH and NSF award checks and evidence details.
- Shortlist stores up to 40 advisors with papers and private notes in this browser. Export the workspace before clearing browser data or moving devices.
- Compare supports four advisors, prioritized criteria and hiding identical rows. Returning to Discover restores the query, filters and scroll position.
- Profile stores optional interests, methods, locations and entry cycle. The public Vercel functions support guest discovery without running the full Express account service.

The [release verification record](docs/simplified-preview.md) includes the production smoke test, 116 browser checks, 75 unit tests, 18 API tests, ranking fixtures, mobile checks and billing simulations.

## On the branch for review

[Hero preview](https://mentorfit-yhzbc313k-dwamenads-projects.vercel.app/) · [GitHub branch](https://github.com/dwamenad/MentorFitPhD/tree/preview/mentorfit-simplified)

On production, **How it works** links to the explanatory section. In the new preview, that button and the landscape illustration open a walkthrough. It can launch a real search for “gambling decision neuroscience”. Closing the guide restores focus and keeps the draft. Topic shortcuts now run searches immediately with the selected country and method. These changes await review and promotion.

## Outstanding work

- Verify with native VoiceOver and Firefox. Virtual screen-reader review and Chromium and WebKit checks covered the main flow. Firefox could not start on the test Mac.
- Check ranking relevance and latency with real applicants across disciplines. Benchmarks used synthetic records. The gambling task distinction is a targeted rule. Expand coverage for other ambiguous terms.
- Refresh university role evidence and add dated program, funding and recruitment sources where missing. A listing or grant alone cannot confirm a student opening.
- If accounts are enabled later, validate hosted Postgres migration and recovery in staging, configure shared rate limits and durable Stripe event deduplication, and verify Google OAuth and Stripe checkout in a test environment. Local signed events and a disposable CI database do not establish hosted readiness.

## Reproduce the checks

Use Node 22.23.4, run `npm ci --include=dev` and install Chromium with `npx playwright install chromium --only-shell`. Run `npm run verify`, `npm run eval:phase3` and `npm run measure`. The browser suite uses ports 4175 and 4176. Run `npm run verify:postgres` only against an isolated test database.
