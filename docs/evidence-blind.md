# Automated research evidence in local preview

The collector scanned 98,790 active faculty listings across 815 institutions. Of these schools, 479 yielded candidate links, 433 had accessible cached or downloaded pages, and 287 yielded extracted text. The cache replay reproduced the frozen snapshot byte for byte. The 4,717 extracted rows included 4,716 US rows and one Canadian row. No other country yielded new text in this batch. The collector cannot cover schools missing from the roster.

| Catalog metric | Baseline | Preview |
|---|---:|---:|
| Unique faculty with linked research | 5,935 | 6,669 |
| Schools with linked research | 270 | 320 |
| Interest strings | 7,521 | 9,234 |

734 faculty gained a linked record, 821 existing records changed and none lost their link. These counts include pre-existing evidence. A research string can be generic or incomplete. For example, one extraction read “several important questions”. Counts measure attached evidence, without guaranteeing the quality of every phrase. No grant, opening or advising status was inferred.

## Blind test

The collector, app, topic plan and scoring code were frozen before looking up reference names. The five US schools were selected independently of coverage. Official university search results supplied the names and reference URLs in [the audit](evidence-blind.csv). Prior evaluation JSON, benchmark samples and diagnoses, documentation CSVs and benchmark CSVs were screened using normalized first and last names. Twelve additional overlaps surfaced during CSV screening and were replaced before scoring. The cohort was frozen before either arm ran. No profile or directory from this reference set was fed to the collector.

The same 20 topics as the prior national test were used. Each school contributed five professors per field. Fields describe research topics and may include cross-disciplinary appointments. Source selection included manual review of search results, and some university biographies, CVs or news pages may be dated. This is a professor-blind sample, not a random national estimate or a test of unseen topics.

| School | Active listings | Exact matches out of 20 |
|---|---:|---:|
| Cornell | 153 | 0 |
| Duke | 1,333 | 8 |
| Chicago | 290 | 5 |
| Michigan, Ann Arbor | 0 | 0 |
| Pennsylvania | 3 | 0 |

Of 25 per field, chemistry and economics had two roster matches each, physics had five and psychology four. Neither arm linked research to any target. No target appeared in the default 40 or expanded 150, so direct top 5, 40 and 150 and reciprocal rank were all zero. Zero in the CSV rank columns means absent. Matching required the normalized full name and institution, which can miss variants.

For the same 20 US topic queries without institution filters, the number of top-40 slots labeled direct by the engine rose from 477 to 502. This is a diagnostic count, not an independent relevance judgment. The main barriers were missing appointments and missing personal links on the appointments that were found.

## Run locally

Use Node 22 with tsx and Python 3.12 with requests and lxml. From the project root, run the collector with a per-campus page budget. A zero budget replays caches. Restart the local preview after a refresh. This is an on-demand batch, with no background schedule.

```sh
.cache/extractenv/bin/python tools/auto-research.py 3
AUTO_RESEARCH_PREVIEW=0 node --import tsx tools/evaluation/evidence-blind.ts
AUTO_RESEARCH_PREVIEW=1 node --import tsx tools/evaluation/evidence-blind.ts
```

The collector uses existing campus links and same-domain HTTPS, checks robots rules for downloads and requires agreement between profile headings, page titles, surname paths and roster names. Shared US domains are skipped. This prioritizes identity precision and excludes many numeric URLs. Stale evidence expires at 180 days. The preview preserves existing publication metadata and only combines interests on matching sources. Production ignores the local snapshot.

The [manifest](evidence-blind.sha256) identifies the tested version. Rerunning collection can change the snapshot. Both evaluation arms use the existing national ranking. Scores and result lists are saved under `.cache/auto`.
