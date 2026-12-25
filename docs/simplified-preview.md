# MentorFit Simplified release verification

On December 24, 2026, Vercel promoted the [reviewed preview](https://mentorfit-gyluk0gq9-dwamenads-projects.vercel.app) to [production](https://mentorfit-phd.vercel.app/). See [current status](../CURRENT_STATE.md) for subsequent work.

## Discovery

Search by topic, public profile URL, person, school or department. The directory contributes opt-in leads when publication evidence is missing. Only documented doctoral roles pass the doctoral filter. Methods influence retrieval and ranking. They are preferences, so missing method metadata does not automatically exclude a researcher. Department, source and award filters narrow the returned pool. The public search covers five selectable countries. Other country codes in results use English region names.

The gambling focus options use query expansion and term matching. The scoring check discounts mentions of the Iowa or Cambridge Gambling Task without substantive gambling evidence. It does not classify all possible uses of experimental tasks. Identical normalized titles are grouped within a researcher, with alternate source links retained. Conflicting identifiers remain subject to review.

## QA on December 24, 2026

Vercel built production deployment `dpl_5t3WffKtCUQqpx6asLi4fGvH8W1Y` from preview `dpl_HQYn8pi1AbzwBRpepFLpgt9gwV5J`. The preceding production deployment was `dpl_63sFMYM5fiZYMeHLjVwXe2sqaQTo`.

The post-promotion browser check on the public domain returned eight matches for “gambling decision neuroscience”. The doctoral filter showed Luke Clark and Sridevi V. Sarma. Comparison preserved the query and filter on return at 375 pixels. Results may change as sources and review dates change.

- Type checking, build, 75 unit tests, 18 API tests, ranking separation checks and all 116 Playwright tests passed. Reproduce with `npm run verify:local` and `npm run test:e2e`. Each theme has a separate local server and data store so a full run does not exhaust the other theme’s session limits.
- The synthetic evaluation covered 7 disciplines and 42 records with zero identity errors across 14 pairs. This does not establish real-world accuracy.
- The separate 15-run local performance sample measured 211,227 compressed initial JavaScript bytes and 82 ms median discovery with fixture data. Live academic services have additional latency.
- Chromium and WebKit touch checks at 320 CSS pixels covered the homepage, discovery, overview, publications, four-way comparison and return to the fourth column. The focus target returned within the visible table. The installed Firefox process failed to start in both headless and windowed modes on this Mac.
- Keyboard checks and axe scans covered both themes. Manual review of Guidepup virtual screen reader output covered search, researcher headings, profile navigation and comparison controls. Native VoiceOver was not verified. This is not a compliance certification.
- Local signed Stripe fixtures covered pending payment, delayed payment success, paid access, the larger result pool, save limits, renewal status changes, unrelated cancellation and downgrade without losing saved records. No live payments or hosted Stripe checkout were exercised.
- On the preview at 375 CSS pixels, searching for gambling decision neuroscience returned eight visible researchers. Doctoral advisors narrowed the list to Luke Clark and Sridevi V. Sarma. Opening Publications from the comparison table and returning preserved Recruiting as the priority, the original query and the doctoral filter. The page fit the viewport.
