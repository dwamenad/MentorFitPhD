# MentorFit Simplified

## Live in production

[Open MentorFit](https://mentorfit-phd.vercel.app/) · [December 28 evening deployment](https://vercel.com/dwamenads-projects/mentorfit/9wDyaFEtiERDVETYZppgiEKJLwXF)

Published by explicit request while research coverage remains below target. Previous deployment dpl_G2iSarFaKbjQ5CQkTqQeFp3XhJF7. Verified guest mode, a new Temple profile and its listing, 40 Temple Psychology leads, project filters and 20 US publication results for artificial intelligence on the public alias. Local tests passed (105 application tests, typecheck and build). The latest 100-person independent cohort still returned 7 exact names, 13 additional project-only records and 5 expanded topic hits. See output/benchmark/wave6/review/comparison.json locally.

The homepage walkthrough launches a search and topic shortcuts submit the selected preferences.

- Discover searches by topic, person, institution, department or public profile URL. Preferences are optional. Research relevance, documented doctoral roles and recruiting status are separate judgments.
- Profiles show up to three papers first. Publications, Opportunities and Sources provide the full catalog, verification links, NIH and NSF award checks and evidence details.
- Shortlist stores up to 40 advisors with papers and private notes in this browser. Export the workspace before clearing browser data or moving devices.
- Compare supports four advisors, prioritized criteria and hiding identical rows. Returning to Discover restores the query, filters and scroll position.
- Profile stores optional interests, methods, locations and entry cycle. The public Vercel functions support guest discovery without running the full Express account service.

## Outstanding work

- Continue the 986-row department queue. Prioritize 532 missing directories and 329 extraction reviews. Keep the independent cohort out of ingestion.
- Regenerate the public publication fallback from fresh public records with node --import tsx tools/build-paper-index.ts --public-snapshot before release. The 223-author snapshot expires by December 29, 2026 at 10:26 Eastern. Live OpenAlex success does not confirm institution-wide backfill.
- Require stable investigator IDs or corroborating evidence before consolidating grant leads across campuses. Reconcile the account and guest shortlist limits before enabling accounts.

- Verify with native VoiceOver and Firefox. Virtual screen-reader review and Chromium and WebKit checks covered the main flow. Firefox could not start on the test Mac.
- Check ranking relevance and latency with real applicants across disciplines. The independent benchmark used real faculty rosters. The gambling task distinction is a targeted rule. Expand coverage for other ambiguous terms.
- Refresh university role evidence and add dated program, funding and recruitment sources where missing. A listing or grant alone cannot confirm a student opening.
- If accounts are enabled later, validate hosted Postgres migration and recovery in staging, configure shared rate limits and durable Stripe event deduplication, and verify Google OAuth and Stripe checkout in a test environment. Local signed events and a disposable CI database do not establish hosted readiness.

## Reproduce the checks

Use Node 22.23.4, run `npm ci --include=dev` and install Chromium with `npx playwright install chromium --only-shell`. Run `npm run verify`, `npm run eval:phase3` and `npm run measure`. The browser suite uses ports 4175 and 4176. Run `npm run verify:postgres` only against an isolated test database.
