# Campus discovery preview

The broader crawl added 24,980 distinct normalized name and institution pairs across 454 schools. The new blind sample showed no improvement in exact retrieval. The catalog grew from 98,786 to 123,766 pairs and from 816 to 817 institutions. UC Davis was the newly represented institution. Name and institution pairs can still include aliases or homonyms.

## Blind results

| University | Before and after exact, out of 20 | Before and after school + field top 40 | Roster increase |
|---|---:|---:|---:|
| Wisconsin–Madison | 16 | 15 | 2 |
| Illinois Urbana-Champaign | 14 | 12 | 562 |
| Texas at Austin | 8 | 8 | 82 |
| Colorado Boulder | 8 | 7 | 22 |
| UC Berkeley | 0 | 0 | 135 |
| Total | 46 | 42 | 803 |

The expanded school search found 46 in each arm. National top 40 found none with the four broad discipline queries. These were discipline searches, not individual research-topic tests. Exact matches out of 25 were economics 12, psychology 10, chemistry 9 and physics 15. Every exact roster match was returned by name.

Among 54 exact misses, 26 shared first and last names with at least one listing at the school. The app returned a single plausible variant for 21 misses in each arm. These candidates were not counted as verified matches.

The [audit](sweep100.csv) contains ranks, official reference URLs, preview sources and possible variants. Zero means absent. Five US public universities and four disciplines were specified independently of the database. Public university search results, faculty pages and directories provided five reference professors per cell. Selection included manual review of official sources and was not random. Research fields can span departments. Previous benchmark JSON and CSV names were excluded using normalized first and last names. These are new test people, who may already be in the app. No reference profiles, directories or names were supplied to the crawler.

The initial crawl and scoring rules preceded selection. During reference collection a regression check caught staging and out-of-scope hosts. A general host exclusion removed 63 records before final cohort lock and scoring. The source test also recognizes the official ANU RegNet subdomain. No changes used the blind scores. The [manifest](sweep100.sha256) records the final files. Two separate processes ran the same searches with the sweep disabled and enabled.

## What changed

The sweep uses official navigation links, campus registries, cached HTML and previously screened individual pages. It handles additional list and card layouts, checks nearby professor titles and rejects ambiguous cards. It keeps older appointments ahead of additions, suppresses likely middle-name duplicates and does not transfer supervision claims. All new records have unconfirmed status.

876 campus domains qualified for automatic processing. Shared US domains are excluded where campus identity is ambiguous. Cached material covered 814 domains. The online pass attempted 1,224 links across 572 schools, saving 597 pages. Redirects are reconsidered on later passes subject to origin and robots checks. The build examined 25,237 possible roster pages at 696 schools. Results depend on accessible HTML and existing navigation. This does not reach every university or resolve all JavaScript-only directories.

The additions comprised 24,785 US, 193 UK and two Australian records. 19,826 had only a generic university affiliation. The remaining 5,154 had a more specific label. Neither label guarantees research evidence. The largest gap in this test was Berkeley, where 135 new records supplied no exact match to the 20 targets.

## Local replay

Use Node 22 with tsx, and Python 3.12 with requests and lxml. The snapshot is local and production ignores it. Run the two scoring arms before refreshing if reproducing this snapshot.

```sh
shasum -a 256 -c docs/sweep100.sha256
python3 tools/evaluation/sweep-overlap.py
CAMPUS_SWEEP_PREVIEW=0 node --import tsx tools/evaluation/sweep100.ts .cache/sweep/arm0.json
CAMPUS_SWEEP_PREVIEW=1 node --import tsx tools/evaluation/sweep100.ts .cache/sweep/arm1.json
```

To refresh from the campus graph, run the following and restart the preview. The final argument limits new requests per campus for this pass.

```sh
.cache/extractenv/bin/python tools/campus-sweep.py --fetch 3
.cache/extractenv/bin/python tools/campus-sweep.py --build
```
