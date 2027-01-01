# US national discovery ranking, local preview

The ranking change helped retrieve professors whose indexed research matched a search. It did not improve retrieval on the independent sample. Keep production unchanged.

| Cohort | Roster | Top 5 | Top 40 | Top 150 | Mean reciprocal rank at 40 |
|---|---:|---:|---:|---:|---:|
| New university references, 100 | 45 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Separate indexed evidence sample, 100 | 100 | 6 → 8 | 28 → 42 | 51 → 73 | .0395 → .0572 |
| Of those, interests, 50 | 50 | 2 → 4 | 12 → 20 | 22 → 30 | .0229 → .0567 |
| Of those, papers, 50 | 50 | 4 → 4 | 16 → 22 | 29 → 43 | .0560 → .0577 |
| Earlier recovery sample, 100 | 98 | 0 → 0 | 2 → 0 | 8 → 13 | .0007 → 0 |

## Diagnosis

The [historical recovery audit](recovery-discovery.csv) showed five broad-discipline hits falling to two as the catalog changed. Angela Smilanich and Arvind K. Bansal fell out of the first 150 and Anson E. Long moved from 26 to 72. Each remained retrievable at their university. The two surviving hits also moved down. All five had first names starting with A. On today's snapshot each matched via the department. None had a winning individual research match in either arm. Their queries returned 2,161 to 5,332 candidate records each. The current baseline already differs from the historical one, including which two people appear in the first 40.

The old score rewarded the existence of any linked interests or papers on a department match. Broad direct results then rotated campuses before comparing scores, with alphabetical tie breaks. More listings can displace a person without any change to that person's work. The historical catalog changes were not individually isolated.

The preview removes that blanket bonus, rewards matching items from a linked profile, and uses campus rotation within equal scores. A stated interest earns 64 points and a title earns 44. Matching both on one source adds 16 points of corroboration. These are heuristic weights. For example, a physics education paper can mention physics without showing a specialization in physics. The search still enforces identity and freshness checks. The change is limited to US-only searches without campus, project-only or doctoral-only restrictions.

With the blanket bonus removed, retaining campus rotation ahead of score yielded 35 linked top-40 hits. Score first without the new item bonuses yielded 27. Combining the two yielded 42, with 20 entrants and six departures versus baseline. For the recovery group the same three variants yielded zero, three and zero. Matching a predetermined person in a broad discipline is a different measure from judging the relevance of all 40 results.

## Sampling and comparison

The independent group contains 47 professors from [Columbia Computer Science](https://www.cs.columbia.edu/people/faculty/) and 53 from [Cornell CS](https://www.cs.cornell.edu/research), [Information Science](https://infosci.cornell.edu/research) and [Statistics](https://stat.cornell.edu/research). Queries use the first listed interest or a research area, with light normalization. Cornell pages were shuffled and sampled across areas. These 68 distinct searches concentrate on computing and statistics. Columbia had zero exact roster matches and Cornell had 45. None of the 45 had linked interests or publications. Name variants and standalone descriptions may still exist. No reference page was added to the search index.

The second group deliberately uses topic phrases present in stored research. It tests ranking under favorable evidence conditions. It cannot estimate nationwide effectiveness. Both groups were frozen before scoring changes and screened for duplicate normalized first and last names against earlier evaluation JSON, archived benchmark samples and diagnoses, and benchmark and documentation CSVs. Initials, aliases and historical name changes may escape that check.

Run `node_modules/.bin/tsx tools/evaluation/rank31.ts /tmp/rank31.json` on the same local preview data. The runner switches PERSONAL_RANK_PREVIEW between 0 and 1 and searches the US without a name or school filter. It counts an exact normalized name and institution on a non-grant listing. Zero in the [comparison CSV](rank31.csv) means absent within that limit. The first 40 and expanded 150 are searched separately. Dated evidence and local preview files can change future results. See [checksums](rank31.sha256).
