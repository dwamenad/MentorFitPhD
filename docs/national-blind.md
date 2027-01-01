# National research-topic ranking in preview

The primary outcome stayed at one direct target in the first 40 results out of 100. [Benjamin Machta](https://physics.yale.edu/profile/benjamin-machta) moved from rank 20 to rank 1 for biophysics. No other target entered the first 150 results. One improved rank is insufficient evidence of a general improvement.

| Metric | Baseline | Preview |
|---|---:|---:|
| Direct hits in top 5 | 0 | 1 |
| Direct hits in top 40 | 1 | 1 |
| Direct hits in top 150 | 1 | 1 |
| Any faculty hit in top 40 | 1 | 1 |
| Mean reciprocal rank at 40 | 0.0005 | 0.0100 |

## Why targets were missed

Only 13 targets had exact normalized name and university matches in the faculty roster. All 13 were at Yale. Twelve had department labels without linked campus research evidence. A diagnostic first-and-last-name check found one additional possible match, Brian Knutson and Brian D Knutson. The prespecified exact match criterion excludes that variant. Search never received a name, campus, profile URL or target discipline filter.

| University | Exact roster matches out of 20 | Direct hits at 40 |
|---|---:|---:|
| Harvard | 0 | 0 |
| Northwestern | 0 | 0 |
| Princeton | 0 | 0 |
| Stanford | 0 | 0 |
| Yale | 13 | 1 |

Across the 20 searches, the number of results labeled direct in the first ten increased from 175 to 187. The new vocabulary influences these labels, so this is not independent evidence of better precision. A spot check found a physical chemistry teaching publication ranking first for physical chemistry. A publication mentioning the subject may not establish research specialization.

## Protocol and limits

The [test plan](../tools/evaluation/national-plan.json) and ranking code were locked before professor selection. Five US universities supplied one professor per topic for each of five topics in each of four subject areas. The areas were economics, psychology, chemistry and physics. Topic labels describe research, including interdisciplinary work, rather than administrative departments. The subjects and queries were known during development. Professor identities and outcomes were withheld. This is a professor-blind test on a purposive sample, not an unseen-topic test or an estimate across all US universities.

Official university search results supplied the [reference cohort](../tools/evaluation/national-blind.json). Names were screened against previous evaluation files and benchmark exports before testing. No application data was used to choose targets. There was no import of profiles or directory sources. The application index remained fixed, with no post-test changes to ranking or selection.

The same US faculty-only search was run with the preview switch off and on. Grants and unverified publication candidates were excluded. The full ordering for all 20 baseline searches matched the original pre-edit code through rank 150. The local API reproduced the preview ordering for biophysics, organic synthesis, labor economics and developmental psychology. The expanded results use the same top 40 as the default page.

[Detailed results and source URLs](national-blind.csv) use one-based ranks. Blank means absent from the first 150. For reproducibility, use Node 22 and the same local index snapshots.

```sh
mkdir -p .cache/national
node --max-old-space-size=6000 --import tsx tools/evaluation/national-blind.ts
```
