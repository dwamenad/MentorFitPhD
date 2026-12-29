# MentorFit product plan

The release goal is for applicants to find five relevant potential supervisors in ten minutes and leave with a concrete next action. Measure this in applicant sessions. Automated browser tests alone cannot establish it.

| Order | Work | Acceptance check |
| --- | --- | --- |
| 1. Reliable search | Route names, institutions, URLs and topic abbreviations predictably. Explain weak results and offer narrower searches. | AI and its full form produce the same topic results. Names and institutions still open the directory. Test question phrasing, empty states and filters. |
| 2. Research evidence | Keep campus records and project evidence independent. Add optional cached publication discovery and retain local results through outages. | Verify country, identity, freshness, source failures and doctoral filters. Measure missing campus identities separately. |
| 3. Matching | Interpret research questions, preserve qualifiers, rank direct topic evidence before adjacent fields, and offer related searches. Keep the existing fit scorer. | Compare known-person retrieval, field quality and independent browser recall. Freeze evaluation samples outside ingestion. |
| 4. Decisions | Explain evidence, let applicants explore related work, group saved people by institution and program, surface deadlines and follow-ups. | Check mobile and desktop, saved state, return navigation, application edits and exports. Never infer a program opening from an award. |
| 5. Expansion | Pilot institution-wide imports and a persistent publication index with source refreshes, identity review and rollback. Compare semantic and lexical retrieval on unseen queries. Test opt-in sync and alerts in staging. | Require source coverage audits, applicant review, privacy and recovery tests before enabling background or hosted services. |

## Release decisions

Keep production guest-only and unchanged. Require separate approval to publish. Preserve the local search fallback, evidence dates, user notes and workspace export. No automated outreach. Use current release criteria in tools/evaluation/README.md and record failures as well as gains. Treat earlier targets as regression data after inspection. Do not tune to their names or profile URLs.

## Local checkpoint, December 28

Implemented topic abbreviation routing, research question parsing, direct versus related evidence, result pagination and optional publication lookup with a local cache fallback. Implemented browser-local saved searches, similar advisor links, application grouping and calendar downloads. Live OpenAlex returned a rate limit during testing. The local paper cache is small and has no hosted refresh. Applicant usability sessions remain outstanding.

The crawl produced 27,445 saved pages across 31,601 distinct combined tasks. Another 3,279 have an attempt marker only and 877 have neither marker. Future runs record outcomes per URL. The local profile snapshot contains 5,480 rows plus 994 separate department entries. Of 548 candidate award links, only 54 have existing review evidence. These links do not establish funding availability.

The frozen independent sample returned 1/100 initially, 3/100 expanded and 4/100 across both pages including additional leads. The earlier diagnostic sample returned 3, 4 and 6 respectively. All 87 missing independent identities lacked an exact reference URL in the eight queues checked. Alternate URLs can exist. Six others lacked eligible topic evidence and four ranked below the first page of expanded results. Replaying the older and revised search logic on the same snapshot gave the same aggregate retrieval counts. Larger candidate pools displaced earlier hits.

**Release remains blocked.** Prioritize a campus-stratified directory discovery pilot. Select campuses independently of benchmark membership, inventory department links and pagination, then measure the fraction discovered, fetched, parsed, and matched to the right institution. Manually audit a sample for role and research evidence before merging. Retain exclusions and allow rollback. Evaluate on a newly frozen sample before publishing. A second page only addresses a small part of the loss.

## Local university discovery follow-up

The December 28 campaign covered 757 campus IDs and saved 2,572 pages from 3,227 distinct URLs. Of 175 campuses with no cached pages, 170 had eligible unique education domains and 113 gained a cached page. The department snapshot grew from 994 listings at 61 campuses to 2,086 at 122. The difference includes 1,100 added name keys and eight removed keys, including a corrected credential suffix. All 575 appointments relying on separate department headings reproduced from 79 cached pages. One addition per affected campus returned the expected source in 83 of 83 directory checks.

The new fourth cohort remained at zero of 100 for both topic discovery through page two and exact name plus institution, before and after the imports. There were 81 absent and 19 project-only identities. None of the ten reference directory hosts was represented in the crawl cache. This is a clustered four-university diagnostic. It does not estimate national search recall.

Keep production unchanged. The next priority is traversing program lists to departmental websites, verifying alternate official domains and logging per-campus gaps. A campus homepage alone is insufficient. Recheck access restrictions and prioritize authorized directory feeds where automated retrieval is unavailable. Preserve the frozen sample as regression data only.

## Local filter behavior

Discover now sends institution, department or field, required method keyword and US project-only criteria through both directory and topic requests. Filters apply to eligible evidence before page limits. Each text input matches a normalized phrase. A method keyword searches listing text and does not establish proficiency. The preferred method control still influences ranking. The department or field and method terms must occur on the same directory evidence item. A grant title is project evidence only.

Changing required filters starts at the first page. Topic expansions and saved topic searches carry the criteria. Clearing filters removes required constraints, the country restriction and doctoral-only selection. Shortlist search, private notes, source display and sorting stay local. The optional OpenAlex search is bounded by provider sampling and availability. Missing evidence can still mean no match.

Local regression checks cover Physics at Colorado School of Mines, Psychology at University of Iowa, zero matches, project-only records, reset and pagination. Keep these development examples out of new release holdouts.
