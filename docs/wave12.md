# Directory expansion and the 100-professor evaluation

December 29, 2026 · [Previous preview](https://mentorfit-2zqzumlds-dwamenads-projects.vercel.app) · [Expanded preview](https://mentorfit-wk70ahwok-dwamenads-projects.vercel.app) · [Individual results](wave12-retrieval.csv)

The new directory found five additional professors at Purdue and retained every earlier hit. National discovery stayed at one hit in the first 40 and two in the first 150. Keep this release in preview.

## Coverage

The department supplement increased from 7,119 to 9,412 listings (+32.2%). The 2,293 additions span 395 university source pages across 107 campuses, 21 of which were absent from the previous department supplement. The counts describe this portion of the US directory. They are not a count of new universities across the entire service.

There are 182 new individual profile records and 2,111 additional listings supported by department directories. The latter use the directory URL as evidence, with no individual URL assigned. The importer checks campus ownership, page heading, neighboring name and rank, card structure, conflicting names and reuse of links. It withholds ambiguous records. Department listings confer no supervision, recruiting or funding status. One local name and source check per campus passed. These checks do not independently verify every appointment.

## Matched comparison

Each row shows how many targets the first US faculty name page retrieved with the exact normalized name and campus. Expanded topic searches filtered to the target university returned the same counts. The topic query uses the department discipline without giving the search engine the name.

| Official directory | Targets | Previous | Expanded |
|---|---:|---:|---:|
| Arizona anthropology | 15 | 12 | 12 |
| UC Santa Barbara physics | 15 | 1 | 1 |
| Northwestern history | 14 | 0 | 0 |
| Notre Dame sociology | 14 | 6 | 6 |
| Duke economics | 14 | 6 | 6 |
| Ohio State chemistry | 14 | 0 | 0 |
| Purdue computer science | 14 | 3 | 8 |
| Total | 100 | 28 | 33 |

For 61 misses the local faculty index lacked a matching first and last name at that campus. Six Duke names differed by middle names or initials and remain uncredited. National results measure retrieval of particular people under broad discipline queries. Many other people may be relevant. No precision or national representativeness claim follows from this sample.

## Method and limitations

The [frozen cohort](../tools/evaluation/us-wave12-sources.json) uses separate official directory captures. Prior benchmark names and profile URLs were excluded, including the 54-person Phase 2 screening set. The 100 names have distinct normalized first and last name pairs and distinct profile URLs. Source screening dropped two directories with ambiguous card boundaries before the final baseline replay. The test files were never supplied to the importers. Production ingestion can independently discover the same official pages.

The sample includes seven universities and seven disciplines, with one campus per field. Department membership does not necessarily describe a primary appointment. This is a retrieval evaluation without independent human adjudication. The same 100 queries and 21 shared topic queries ran on both protected preview APIs. The local replay agreed. CSV topic positions use 0 for absence, and exact name results use 1 for a unique match. Projects and publication candidates earn no credit.

Run the local replay with Node 22 and an output filename. Use the preview script with a Vercel cookie jar for deployed checks.

```sh
node --import tsx tools/evaluation/replay-faculty.ts output/local.json tools/evaluation/us-wave12-sources.json
COOKIE_JAR=.cache/preview-cookie node tools/evaluation/preview-wave12.mjs "$PREVIEW" output/preview.json
```
