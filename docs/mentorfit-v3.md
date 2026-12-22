# MentorFit 3.0 · Guest release

Earlier [Discovery](screenshots/v3-discovery.png) and [researcher profile](screenshots/v3-profile.png) use illustrative data from a local browser session. The examples make no claims about real people.

## Discovery quality

OpenAlex supplies candidate authors and publications. The US, UK, Australian and Canadian indexes influence which authors enter the sample. The final role check requires a unique normalized name and last-known institution in the same country. A university role expires after 180 days or at an earlier recorded cutoff. Shared names, conflicting affiliations and ambiguous records need review. An award or a historical CAPES listing cannot establish eligibility.

Recommended researchers need a direct topic match (at least 55) and current institutional evidence. Potential matches include direct leads awaiting verification and explicitly added profiles. Discover hides weak publication matches and unconfirmed affiliations last seen before the previous calendar year. Use **Include weak matches and older affiliations** to inspect them. Shortlist remains independent. Affiliation dates come from the author’s institution-specific publication history and cannot establish employment. The default order prioritizes current results and documented doctoral roles within groups. Use **Doctoral faculty only** to exclude leads. A documented role says nothing about the availability of places.

The local scorer uses words, contiguous phrases and a curated set of equivalent or related concepts. It can recognize sports betting for gambling, for example. The optional primary topic requires that phrase or a recognized variant. Review the matched terms because words can have different meanings across fields. No external embedding service receives applicant profiles.

The strongest paper carries most of the score. Papers more than five years old receive 75% credit. Papers more than ten years old and undated records receive 45%. Up to two supporting papers can add credit once a paper clears 55. At 75 topic points, recorded methods on relevant papers can contribute up to one quarter of fit, scaled by the applicant’s relative method preference. Activity, network, career, grants and advising indicators do not increase fit. The internal current direction indicator records the best topic score from this year and the preceding two calendar years.

## Status labels

The three labels summarize research alignment, evidence quality and recruiting. Verified refers to current institutional evidence. Doctoral supervision requires its own evidence. Recruiting is Open only for a current positive record with a matching cycle and a standard application deadline that has not passed. Closed requires explicit negative recruiting evidence. A past program deadline alone leaves lab availability Unknown. The Sources section explains the method, and the application retains diagnostics for evaluation.

## Evidence and applications

- On the start page or in Discover, open **Find by name, university or department** to evaluate, save or compare a current university listing. A first selection without an existing profile uses the listing’s field as an editable search topic. The server checks the selected row against the index. If a unique OpenAlex identity cannot be resolved, the directory evidence stays visible without attributed papers.
- Public ORCID previews use the public name and matching identifier. A faculty page with one linked ORCID can use the same path if its extracted name matches. Other pages retain metadata only. Imported identifiers are distinguished from retrieved records.
- Each researcher has a workspace-local route under `#researcher/`. Reloading works where the record is saved. Sharing the URL does not transfer private records.
- Overview, Research, Opportunities and Sources expose paper records, lab information, NIH and NSF lookups, dated admissions records and evidence. Help & sources contains four dated Fall 2027 examples. An institutional listing can predate a passed deadline.
- Refreshing or expanding the same search preserves earlier results. Changing research profiles can replace unsaved results. **Research profiles** stores reusable search settings on this device. Profiles share one shortlist. Reset clears saved settings for the current workspace.
- Compare up to four researchers, move a criterion to the top, inspect differences and remove individual people. Rows with no known values are hidden in the application table.
- Saved advisors have stages, contact history, follow-up dates, deadlines, private notes, a reading list and separate document and personal verification checklists. CSV and text exports include personal records. Outreach drafts require a topical paper with a supported link. Draft edits are temporary and no messages are sent.

## Release checks

Run `npm run verify` on Node 22.23.4. This includes the six-field regression suite in `tests/relevance.test.ts`, API tests, ranking evaluation, build and browser tests. The regression cases use synthetic data, including distractors with matching methods. They cover decision neuroscience, computational psychiatry, molecular pharmacology, computer science, economics and education.

Before making performance claims, collect independent relevance judgments for live top-five results, check the referenced university sources, and track successful lookups, duplicate identities and unsupported opportunity claims. The proposed thresholds remain targets. No expert judgments or live-provider success rates are inferred from the fixtures.

## Appointment review · 21 December 2026

Discovery cross-checks the full set of last-known affiliations against the current directory before choosing a country. Conflicting countries without a unique directory match are excluded from country-specific searches unless a reviewed appointment resolves the discrepancy. Publication affiliations alone remain unverified. Saved records are reconciled on load, preserving application notes and clearing awards tied to displaced institutions.

The [review register](../src/lib/appointments.ts) contains eight source-linked decisions from the gambling and decision neuroscience sample. Each decision requires a matching OpenAlex ID and name, a consistent ORCID when present, and a review less than 180 days old. Six US listings span five institutions. The USC listing supersedes an NSF-only lead. Two sources explicitly identify potential PhD mentors. General program membership and administrative advising do not pass that filter. Neither role guarantees a vacancy, funding or an open application deadline.
