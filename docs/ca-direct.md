# Direct topic matching in preview

The unmodified directory contained neither university. Searching it returned 0/100 targets. The following test temporarily adds one research excerpt per professor to an isolated CLI process. No record was imported into the application. Ranks use the first 40 directory results without a school filter, author candidates or doctoral restrictions. Blank CSV ranks mean no direct result on that page.

| All indexed countries | Direct before | Direct after | Top five before | Top five after |
|---|---:|---:|---:|---:|
| McGill University | 34 | 50 | 28 | 41 |
| University of Waterloo | 39 | 50 | 32 | 43 |
| Biology | 12 | 20 | 11 | 19 |
| Chemistry | 14 | 20 | 8 | 14 |
| History | 18 | 20 | 16 | 18 |
| Psychology | 14 | 20 | 12 | 18 |
| Sociology | 15 | 20 | 13 | 15 |
| Overall | 73 | 100 | 60 | 84 |

School and discipline rows describe the same 100 people. No previously direct target lost rank. Including related results, first-page retrieval rose from 77 to 100. Canada alone returned 78 then 100, with 73 then 100 direct matches in the top five.

## Sampling and limits

Candidates came from public McGill faculty lists and Waterloo departmental contacts. We shuffled directory links within each department, manually selected profiles with professorial titles and identifiable research topics, and excluded name collisions with previous US evaluation files and local faculty data. Selection was independent of search rank. This purposive sample used only part of some directories. Names alone cannot rule out all alternate identities.

Queries use wording from the source profiles, including reordered terms, spelling changes and number changes. The matching rules were developed with knowledge of these queries. One course-list excerpt was replaced by the same topic from the professor's graduate supervision section before rerunning both versions. No names or queries changed for that correction. The comparison uses the local pre-edit matcher, including prior preview changes. It measures known-target recall on short, topic-centered excerpts. It cannot estimate precision, end-to-end discovery, generalization to independently written questions or supervision availability.

[Profiles and queries](../tools/evaluation/ca-direct.json) · [Individual direct ranks](ca-direct.csv)

Run with Node 22 from the project root. Omit --global for Canada only.

```sh
node --import tsx tools/evaluation/ca-direct.ts --global
node --import tsx tools/evaluation/ca-direct.ts results.json --fixture --global
```
