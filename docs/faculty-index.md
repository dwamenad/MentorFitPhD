# Graduate faculty directory

## Brazil · What the numbers mean

The first collection covers Brazil. CAPES lists graduate faculty by reporting year and program. A record here establishes that the source listed a person in a particular role, program and year. It does not attest to an ongoing employment contract, permission to supervise a PhD, current funding or an open place. No record is labeled currently verified. Names and program descriptions retain their source language.

Source and attribution — Coordenação de Aperfeiçoamento de Pessoal de Nível Superior (CAPES), Plataforma Sucupira, [2017–2020 graduate faculty](https://dadosabertos.capes.gov.br/dataset/2017-a-2020-docentes-da-pos-graduacao-stricto-sensu-no-brasil) and [2021–2024 graduate faculty](https://dadosabertos.capes.gov.br/dataset/2021-a-2024-docentes-da-pos-graduacao-stricto-sensu-no-brasil). Both datasets are marked Creative Commons Attribution. This adaptation uses 2019–2024, selects fields, translates role labels, groups appointments and adds a search index. CAPES does not endorse MentorFit.

| Most recent reporting year for a retained identity | People |
| --- | ---: |
| 2024 | 86,384 |
| 2023 | 3,917 |
| 2022 | 3,122 |
| 2021 | 3,003 |
| 2020 | 3,367 |
| 2019 | 3,346 |
| Total | 103,139 |

The six pinned releases contain 656,598 appointment rows. We keep one profile per distinct CAPES person ID and 128,691 matching appointment descriptions from each person's latest year. Five incomplete rows were skipped. We excluded 286 identities whose names differed beyond case, accents or spacing. Two people with matching names and different IDs remain separate. Counts depend on CAPES identity quality. No name-only joins to OpenAlex are performed.

The default view includes 2024 only. Of its 86,384 profiles, 58,823 have a doctoral program appointment. Across all latest-year profiles, 68,204 do. The historical option adds people last listed before 2024. It does not show every previous job. Later data is required to verify current appointments.

## Build and refresh

Use the repository Node version (22.23.4) and install locked development dependencies. Run from the repository root.

```sh
npm ci --include=dev
npm run faculty:build
npm run dev
```

The normal development server retains its existing Express account configuration. Production is still guest-only. Open **Browse graduate faculty** under quick search or on Discover and select Brazil. Try **psicologia** with **USP** and the doctoral program filter. The service returns ten alphabetical results per page, with only the appointments matching all filters. The displayed directory size is the population before search filters.

The offline builder downloads pinned public CSVs over HTTPS. For a disconnected rebuild, point `CAPES_INPUT_DIR` at a private directory containing the same original files named 2019.csv through 2024.csv. Do not commit the original exports. They include personal fields unrelated to discovery. Source identifiers are used for deduplication in memory. Neither the search artifact nor API responses contain personal document numbers, dates of birth, nationality, source person IDs or contact details.

- [Release manifest](../server/faculty/releases.json) records URLs, SHA-256 digests and expected row counts. Review upstream schema, reuse terms, identity continuity and quality before changing any pins. When adding a year, update the latest year, attribution, cutoffs, count tests and dated UI copy together.
- The builder checks the source files, constructs an independent temporary index, runs an integrity check and query, checks population floors and replaces the active file only after success. An unsuccessful refresh leaves the previous index in place.
- The read-only SQLite FTS5 file lives at `.data/faculty/capes.sqlite`, outside the frontend and Git. Node's built-in SQLite support is experimental in the pinned runtime. This is an isolated search artifact. User state remains in the existing browser, file or PostgreSQL stores.
- Express and the Vercel function share `POST /api/faculty-index`. Supply JSON fields `query`, `institution`, `doctoral`, `historical` and `offset`. Use up to ten terms, at least one of three letters, and 120 total characters. Search uses word prefixes, accent folding and alphabetical paging. It neither calls the scoring engine nor writes workspaces.
- Without the artifact Brazil is hidden and valid Brazilian queries return 503. The other four rosters work independently. To disable it explicitly set `FACULTY_INDEX_ENABLED=false` and restart. Preserve a last-known-good copy in private artifact storage for rollback. No database migrations are required.

## PhD supervisor rosters · 20 December 2026

The [reviewed snapshot](../server/faculty/rosters.ts) covers selected programs at one institution per country. The counts refer to source-listed people within each institution. No cross-university identity matching is attempted. A university listing cannot guarantee a current opening, funding or admission.

| Country | People | Evidence and inclusion rule |
| --- | ---: | --- |
| Australia | 59 | [University of Tasmania](https://www.utas.edu.au/research/degrees/available-projects/hdr__project-listing) named primary supervisors for sampled PhD projects with closing dates on or after review. Group repeated names and subject areas. Listings rotate and may disappear. |
| United States | 21 | [West Virginia University](https://hsc.wvu.edu/research-and-graduate-education/graduate-education/phd-programs/biomedical-sciences/cancer-cell-biology-graduate-program/program-faculty/) explicitly identifies eligible Cancer Cell Biology mentors. Exclude the support faculty section. |
| United Kingdom | 23 | [Cambridge Psychology](https://www.psychol.cam.ac.uk/study/grads/prosp-stu-pg/phd-in-psychology/potential-phd-psychology-supervisors) lists staff willing to consider supervision. Include the staff table only. |
| Canada | 72 | [University of Ottawa Telfer](https://telfer.uottawa.ca/en/phd/faculty/) lists potential supervisors. Combine repeat listings across management fields. |

Select a country and submit an empty search to browse. The shared endpoint accepts `country` values `US`, `CA`, `GB`, `AU` and `BR`. Omitted country retains the Brazilian API behavior. For the new rosters supply `query` (possibly empty), optional `institution` and a zero-based `offset`. Searches use accent-insensitive prefixes. The historical filter is specific to Brazil. Country changes reset the form and cancel outstanding requests.

Review each official source before 180 days elapse. A roster dated in the future or at least 180 days old is excluded. If no reviewed rows remain in a country, searches return 503. Recheck the role wording, remove departed names and expired projects, review same-name collisions against institutional profiles and retain only the minimal facts in the snapshot. Update review dates, scope, counts and regression fixtures together. Run `npm run verify`. No background refresh or automatic proof of current appointment is provided.

## Release gates

This is a local build. Git-only deployments include the small supervisor rosters and omit the Brazilian SQLite file. Before a guest preview, package the same reviewed snapshot for both capability detection and query execution, verify Node SQLite support, and check function size, memory, cold starts and latency under simultaneous searches. Keep the database out of public assets. The read-only query is synchronous. Evaluate moving it to an isolated worker or the existing PostgreSQL service under sustained load. Add shared request limits and a correction/removal process before public distribution.

An international index of current appointments requires additional official sources with a defined freshness interval, documented use permissions and cross-source identity review. Require current institutional evidence for each active role. Verify doctoral eligibility and recruitment separately for the selected cycle. Preserve historical labels when current evidence is absent.
