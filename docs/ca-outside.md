# Preview discovery from new university directories

The baseline had zero entries at Western University and Queen’s University. A separate crawler reads ten official department directories and follows their pagination and linked public biographies. Its only seeds are [directory pages and extraction rules](../tools/outside-directories.json). It never consumes the evaluation roster, queries or individual URLs supplied by an evaluator. This is a directory refresh workflow. A new school requires configured source pages. The preview does not crawl arbitrary domains on a search request.

## Sample

The [evaluation roster](../tools/evaluation/ca-outside.json) contains ten names per school in each of biology, chemistry, economics, history and psychology. Names came from the same public directories via separate selection code, before matching. Within each cell we ordered names by the SHA-256 of outside-2026- plus the displayed name, excluded normalized name overlaps with the prior Canadian test, US evaluation files and local faculty data, and selected ten. On checking eligibility we replaced one retired and one adjunct biology listing with the next eligible names, Erin Fraser and Shelley Arnott. University rosters substantiate faculty membership, not current willingness or authority to supervise PhDs.

This is a test of automated extraction and search on known directory layouts. The same source pages supply the reference names and the crawler, so results do not estimate discovery across unrelated sites. The topic probes were written after viewing research text, with some inferred or paraphrased subjects. They measure retrieval of a known target, not precision or blind generalization.

## How to read the results

[Per-person CSV](ca-outside.csv) uses one-based ranks. Zero means absent from that page. Name rank uses the Canadian suggestion endpoint with no institution filter. Discipline rank is a Canadian faculty search with no school filter. Scoped and expanded ranks require the university and discipline, with budgets of 40 and 150 respectively. Research indicates the presence of extracted research text. Topic rank requires a direct match on research evidence in the correct department among the first 40 Canadian faculty results without an institution filter. A research excerpt does not guarantee a relevant hit.

## Reproduce locally

Use Python 3 with beautifulsoup4 and Node 22. Refresh before starting the development server. The generated file lives in ignored local storage and is disabled in production mode. Caches expire after one day. Listings expire from search after 180 days. Refreshes can change the results.

```sh
OUTSIDE_PREVIEW=0 node --import tsx tools/evaluation/ca-outside.ts
python3 tools/outside-directories.py
node --import tsx tools/evaluation/ca-outside.ts results.json
python3 tests/outside-directories.py
```

## Results

The preview added 302 distinct faculty entries. All 100 sampled professors ranked first by name. A broad Canadian discipline search returned 41 on page one. Using the school filter raised this to 98, with the two remaining targets at ranks 42 and 43. Expanded results returned all 100. Of 96 targets with research excerpts, 83 matched directly and 82 ranked in the top five. The production-mode control returned zero new entries.

| Discipline | Name | Discipline only | With school | Research text | Direct topic |
|---|---:|---:|---:|---:|---:|
| Biology | 20 | 9 | 20 | 20 | 17 |
| Chemistry | 20 | 11 | 20 | 18 | 16 |
| Economics | 20 | 10 | 20 | 20 | 20 |
| History | 20 | 8 | 20 | 20 | 19 |
| Psychology | 20 | 3 | 18 | 18 | 11 |

The final 100 include all initial active core selections. The two ineligible original entries were Anthony Percival-Smith (retired) and Susan Yates (adjunct). Counting only the initial draw, 98 were returned. Two supplemental topic probes for records lacking research text used public context from [Western Chemistry](https://www.uwo.ca/chem/people/faculty/bios/roberts.html) and [Western Integrated Science](https://www.uwo.ca/sci/wisc/our_team.html). Neither page was supplied to the index. Chemistry education was a broad exploratory query. A broken biography link, an opaque profile ID and incomplete research sections limited extraction.
