# Graduate faculty directory

The [independent US directory preview](us-independent-directory.md) adds catalogs and federal projects to the editorial snapshot below.

## Editorial directory and releases

The maintained Google Sheet has two tabs. **Directory** holds one public name per institution and **Coverage** totals the evidence categories. The private editor link lives in the shared Drive maintenance guide. The application needs neither Drive permissions nor an account.

The December 24, 2026 import has 19,595 records across 310 institutions and 20,303 field/source pairs. Of these records, 6,316 have doctoral evidence, 10,888 are other institutional listings and 2,391 are grant leads. The original source checks are dated December 20–24. Importing a row does not refresh the evidence. These counts describe the snapshot, not available positions.

| Country | Doctoral evidence | Other faculty | Grant leads |
| --- | ---: | ---: | ---: |
| US | 4,023 | 5,074 | 2,391 |
| CA | 2,023 | 72 | 0 |
| GB | 185 | 1,768 | 0 |
| AU | 59 | 3,974 | 0 |
| FR | 26 | 0 | 0 |

The [Nottingham Psychology supervisor directory](https://www.nottingham.ac.uk/psychology/study-with-us/phd-by-research/find-a-supervisor.aspx) supplies 27 UK profiles. The 26 French records are thesis supervisors from the [Université Paris Cité ED 261 competition](https://ed261.u-paris.fr/candidatures/concours-de-led261/) for 2026. Fields summarize the listed projects in English. Check the next cycle independently.

Topic discovery requests up to six current doctoral records within the selected countries. Topic overlap takes priority over related fields. Neither is proof of recruitment. Directory suggestions have no publication score until publication evidence is evaluated. Save and Compare keep the listing open.

### Mobile release check

Run `node tools/check-directory-devices.mjs <app-url>` with Playwright Chromium and WebKit installed. Use an isolated guest session on a physical iPhone in Safari and an Android phone in Chrome for the manual pass. Record device, OS, browser version and release. Select France, page forward, save two people and compare one. Check that filters, page and scroll position persist. Rotate the phone, reload, then check both saved profiles in Shortlist. Search for autobiographical memory in France, select Search publications and expand Doctoral supervisors. Verify the source opens and that returning keeps the search. Repeat with large text and the keyboard visible.

The server consumes the validated [snapshot](../server/faculty/directory.json) through [coverage](../server/faculty/coverage.ts). Faculty browsing, suggestions, institution counts, identity lookup and discovery enrichment all use that snapshot. It does not replace publication APIs, institution-specific admission evidence or the separate historical Brazil index. The [original roster assembler](../server/faculty/source-rosters.ts) is a baseline for regression checks, not a second runtime feed.

### Refresh procedure

1. Edit Directory A–K only. Keep the exact headers from [directory.ts](../server/faculty/directory.ts). Use plain text, including ISO dates and IPEDS IDs. Pair multiple fields with their HTTPS URLs in order using the separator ` ◆ `. Do not add personal data, private annotations or unreviewed role claims. Evidence values are `Doctoral evidence`, `Faculty listing` and `Grant lead`.
2. Run `npm run faculty:sync` with a short-lived read-only Sheets OAuth token in `GOOGLE_SHEETS_ACCESS_TOKEN`. Alternatively use `npm run faculty:sync -- /path/to/directory.jsonl` with a complete authorized export of Directory!A:K, including the header, one JSON string array per line, formulas unexpanded. Do not commit credentials or the export.
3. A partial export, missing prior identity, duplicate or invalid record must stop the refresh. For intentional removals or identity corrections, review the source and migrate the affected baseline and snapshot keys explicitly. Inspect the diff before committing. Confirm role, university domain, IPEDS mapping, scope and expiry. Do not accept a grant as doctoral evidence. Existing stale records automatically fall out of active search after 180 days or the listed expiry.
4. Run `npm run verify`, `npm run eval:phase3`, `npm run measure` and `npm audit --audit-level=high`. Review changes to relevant coverage expectations and confirm both GitHub jobs before merging. A sheet edit never changes production on its own. Release a tested commit and check guest mode and search. Restore the previous snapshot from Git and rerun verification if a release is faulty.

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

The normal development server retains its existing Express account configuration. Production is still guest-only. Open **Browse faculty directory** under quick search or on Discover and select Brazil. Try **psicologia** with **USP** and the doctoral program filter. The service returns ten alphabetical results per page, with only the appointments matching all filters. The displayed directory size is the population before search filters.

The offline builder downloads pinned public CSVs over HTTPS. For a disconnected rebuild, point `CAPES_INPUT_DIR` at a private directory containing the same original files named 2019.csv through 2024.csv. Do not commit the original exports. They include personal fields unrelated to discovery. Source identifiers are used for deduplication in memory. Neither the search artifact nor API responses contain personal document numbers, dates of birth, nationality, source person IDs or contact details.

- [Release manifest](../server/faculty/releases.json) records URLs, SHA-256 digests and expected row counts. Review upstream schema, reuse terms, identity continuity and quality before changing any pins. When adding a year, update the latest year, attribution, cutoffs, count tests and dated UI copy together.
- The builder checks the source files, constructs an independent temporary index, runs an integrity check and query, checks population floors and replaces the active file only after success. An unsuccessful refresh leaves the previous index in place.
- The read-only SQLite FTS5 file lives at `.data/faculty/capes.sqlite`, outside the frontend and Git. Node's built-in SQLite support is experimental in the pinned runtime. This is an isolated search artifact. User state remains in the existing browser, file or PostgreSQL stores.
- Express and the Vercel function share `POST /api/faculty-index`. Supply JSON fields `query`, `institution`, `doctoral`, `historical` and `offset`. Use up to ten terms, at least one of three letters, and 120 total characters. Search uses word prefixes, accent folding and alphabetical paging. It neither calls the scoring engine nor writes workspaces.
- Without the artifact Brazil is hidden and valid Brazilian queries return 503. The other five rosters work independently. To disable it explicitly set `FACULTY_INDEX_ENABLED=false` and restart. Preserve a last-known-good copy in private artifact storage for rollback. No database migrations are required.

## Original PhD supervisor pilot · 20 December 2026

The [reviewed snapshot](../server/faculty/rosters.ts) covers selected programs at one institution per country. The counts refer to source-listed people within each institution. No cross-university identity matching is attempted. A university listing cannot guarantee a current opening, funding or admission.

| Country | People | Evidence and inclusion rule |
| --- | ---: | --- |
| Australia | 59 | [University of Tasmania](https://www.utas.edu.au/research/degrees/available-projects/hdr__project-listing) named primary supervisors for sampled PhD projects with closing dates on or after review. Group repeated names and subject areas. Listings rotate and may disappear. |
| United States | 21 | [West Virginia University](https://hsc.wvu.edu/research-and-graduate-education/graduate-education/phd-programs/biomedical-sciences/cancer-cell-biology-graduate-program/program-faculty/) explicitly identifies eligible Cancer Cell Biology mentors. Exclude the support faculty section. |
| United Kingdom | 23 | [Cambridge Psychology](https://www.psychol.cam.ac.uk/study/grads/prosp-stu-pg/phd-in-psychology/potential-phd-psychology-supervisors) lists staff willing to consider supervision. Include the staff table only. |
| Canada | 72 | [University of Ottawa Telfer](https://telfer.uottawa.ca/en/phd/faculty/) lists potential supervisors. Combine repeat listings across management fields. |

Select a country and submit an empty search to browse. The shared endpoint accepts `country` values `US`, `CA`, `GB`, `AU`, `FR` and `BR`. Omitted country retains the Brazilian API behavior. For the new rosters supply `query` (possibly empty), optional `institution` and a zero-based `offset`. Searches use accent-insensitive prefixes. The historical filter is specific to Brazil. Country changes reset the form and cancel outstanding requests.

Review each official source before 180 days elapse. A roster dated in the future or at least 180 days old is excluded. If no reviewed rows remain in a country, searches return 503. Recheck the role wording, remove departed names and expired projects, review same-name collisions against institutional profiles and retain only the minimal facts in the snapshot. Update review dates, scope, counts and regression fixtures together. Run `npm run verify`. No background refresh or automatic proof of current appointment is provided.

## Multi-university expansion · 20 December 2026

The country directories now combine the original pilot with the following university sources. The stricter filter counts explicit doctoral mentoring eligibility, named primary PhD supervisors and people named in an institutional PhD supervisor directory. This is evidence of a role on the review date. Check current employment, program rules, funding and recruitment before applying.

| University | Inclusion rule | Strict filter |
| --- | --- | --- |
| [Duke](https://projects.gradschool.duke.edu/graduate-faculty/duke-graduate-faculty-list.html) | [Full graduate faculty](https://gradschool.duke.edu/academics/graduate-faculty/) only, excluding date-limited rows | Yes |
| [Maryland, College Park](https://academiccatalog.umd.edu/graduate/faculty/) | [Full members](https://academiccatalog.umd.edu/graduate/policies/faculty-members/) with a subject, excluding emeritus listings | Yes |
| [British Columbia](https://www.grad.ubc.ca/prospective-students/graduate-degree-programs) | PhD program tables identifying [full supervisory privileges](https://www.grad.ubc.ca/prospective-students/graduate-degree-programs/phd-nursing) only | Yes |
| [Bournemouth](https://staffprofiles.bournemouth.ac.uk/browse/phd-supervisors) | Named in the PhD supervisor directory. No research field inferred | Yes |
| [Sheffield](https://sheffield.ac.uk/postgraduate/phd/search) | Research supervisors by school linked from PhD search | No |
| [Exeter](https://business-school.exeter.ac.uk/management/find-a-phd-supervisor/) | Potential management PhD supervisors | No |
| [Australian National University](https://comp.anu.edu.au/study/research/available-supervisors/) | Computing academics listed for PhD or MPhil supervision | No |
| [Queensland](https://about.uq.edu.au/experts/search?availability%5Bsupervision%5D=supervision) | University profiles marked available for supervision. The degree is unspecified | No |

Of the original sources only Tasmania and West Virginia meet the strict filter. Use `doctoral: true` outside Brazil to apply it. Directory order is by evidence group, then name and institution. `total` counts matches and `confirmed` counts strict records across the selected country before text filters. A person with several UBC programs appears once with a matching program and its source. The search never combines terms from unrelated programs. The index is cached in memory per country, checks freshness on every request and sends only one page. This is independent of the advisor scoring system.

### Refresh and audit

- [Input manifest](../tools/supervisors-sources.json) pins reviewed pages by URL and SHA-256. Keep original HTML private and outside Git. Some pages include contact details. Live pages can change, so hashes may no longer match when downloaded again.
- [Offline importer](../tools/import-supervisors.py) uses Python 3.12 and Beautiful Soup 4.15.0 for data preparation only. With each reviewed HTML file named by its manifest key in a private directory, run `python3 tools/import-supervisors.py "$CACHE" tools/supervisors-sources.json > candidate.json`. A hash mismatch stops the import. The TypeScript app reads the committed snapshot and requires no Python or external calls.
- For new releases, check reuse terms, role definitions, page coverage and hash changes before updating the manifest and date. Review count deltas and same-name conflicts before replacing `server/faculty/snapshot.json`. Run the tests and check source links. Keep the pilot dates independent. A recrawl alone does not renew evidence.
- UBC uses university researcher IDs to group programs. UQ, Bournemouth and ANU use institutional paths. Other lists use exact case-insensitive names within each university. Ambiguous entries are omitted. Spelling variants and people with multiple institutions can still affect totals. No global unique-person count is inferred.

## Release gates

This is a local build. Git-only deployments include the small supervisor rosters and omit the Brazilian SQLite file. Before a guest preview, package the same reviewed snapshot for both capability detection and query execution, verify Node SQLite support, and check function size, memory, cold starts and latency under simultaneous searches. Keep the database out of public assets. The read-only query is synchronous. Evaluate moving it to an isolated worker or the existing PostgreSQL service under sustained load. Add shared request limits and a correction/removal process before public distribution.

An international index of current appointments requires additional official sources with a defined freshness interval, documented use permissions and cross-source identity review. Require current institutional evidence for each active role. Verify doctoral eligibility and recruitment separately for the selected cycle. Preserve historical labels when current evidence is absent.

## US doctoral institutions

Select **Browse graduate faculty → United States → Browse US doctoral institutions**. Search by field, location, IPEDS UNITID or school. The browser shows local profile counts separately from historical staffing. Use **View faculty** for reviewed schools. The optional external search sends the school domain, name and submitted field to Google when clicked. It does not add search results to the index.

The [federal source](https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx?gotoReportId=7&year=2024) is the 2024 IPEDS directory joined with institutional characteristics by UNITID. Include active graduate degree-granting institutions in the 50 states and DC with LEVEL17 equal to 1. These are 891 institutional records, including specialized schools and separately reporting campuses. A research or scholarship doctorate can be a degree other than a PhD.

- The 2024 completions file contributes first-major research doctorate fields with positive award counts (AWLEVEL 17, six-digit CIP). 764 schools have such fields. The absence of a reported award does not establish the absence of a program.
- The 2023 instructional staff file supplies full-time instructional faculty totals (SISCAT 100) for 814 schools. Neither personnel totals nor program awards are individual supervisory evidence.
- The [tracking CSV](us-doctoral-institutions-2024.csv) includes 371 additional doctorate institutions outside this scope. Its counts are snapshots. Live directory counts exclude expired records.
- POST to the faculty endpoint with `{"country":"US","mode":"schools","query":"psychology","institution":"CA"}` for school discovery. Use `{"country":"US","unit":"126775","query":""}` for scoped people. Valid units with no reviewed faculty return zero matches. Unknown units return 400. The doctoral filter in school mode requires at least one qualifying individual.

### New roster evidence

- [Colorado School of Mines](https://graduatestudies.mines.edu/graduate-faculty/) lists full graduate members who may advise research. See [doctoral committee requirements](https://catalog.mines.edu/graduate/general-requirements/doctor-philosophy/).
- [Coastal Carolina](https://www.coastal.edu/academics/colleges/graduate-school/graduate-faculty/) identifies full members permitted to direct dissertations. Department codes retain source abbreviations.
- [Memphis](https://www.memphis.edu/graduateschool/resources/graduate_faculty/index.php) lists members by department. Include only full members with unambiguous future expiration years. Stop showing them at the start of the stated year because the exact date is unknown.
- [Middle Tennessee State](https://www.mtsu.edu/graduate/faculty/) full members with valid term dates are leads only. [Additional approval](https://www.mtsu.edu/graduate/gfmember/) is required to chair dissertations.

These rules cover institutional eligibility. Confirm program fit, current appointment, acceptance and funding separately. All individual records retain the 180-day review limit and any earlier source expiry. Ambiguous matching names within a new institution are excluded. No cross-institution identity merge is assumed.

### Reproduction

Keep the [pinned inputs](../tools/us-sources.json) in a private cache named by manifest key. Using the same offline Python environment as the international importer, run `python3 tools/import-us.py "$CACHE" "$OUTPUT"`. Compare both JSON outputs with the committed files under server/faculty. Review role definitions, dates, coverage deltas and site terms before accepting refreshes. Update the tracking CSV and regression counts alongside changes. Do not commit raw HTML or federal extracts.

## US faculty acquisition · 21 December 2026

The [supplemental snapshot](../server/faculty/us-discovery.json) stores rows of IPEDS ID, name, field or title, evidence type, source URL and optional exclusive expiry. Each profile links to the underlying department, university list or award. This collection is a point-in-time extraction. No automated crawl runs in the application. The 180-day maximum age also applies to this snapshot.

| Evidence | Records | Treatment |
| --- | ---: | --- |
| Faculty directory title | 4,095 | Faculty only. No doctoral inference from rank, degree or department |
| [Boise State](https://www.boisestate.edu/graduatecollege/faculty-staff-resources/graduate-faculty/) committee chair endorsement | 463 | Graduate chair only. The table does not distinguish master's from doctoral authorization. Exclude at the start of the listed expiration year |
| [Penn State](https://psych.la.psu.edu/graduate/prospective-students/psychology-faculty-accepting-new-graduate-students/) and [Milwaukee](https://uwm.edu/psychology/students/graduate/faculty-accepting-new-students/) | 32 | Graduate mentoring leads |
| [Case Western Reserve](https://psychsciences.case.edu/graduate/clinical-psych/admissions-information/accepting-students/) | 7 | Potential clinical mentors |
| [NYU Computer Science](https://cs.nyu.edu/dynamic/people/faculty/type/21/) | 128 | Named PhD advisors. Exclude future starts and emeritus mentions |
| [Arizona State](https://psychology.clas.asu.edu/admissions/doctoral-admissions/requirements) and [Texas A&M](https://artsci.tamu.edu/psychological-brain-sciences/academics/graduate/phd-program/training-areas/clinical-psychology-phd/prospective-students.html) | 28 | Named mentors on fall 2027 doctoral admissions pages. No claim about open deadlines or current recruitment |
| [NSF award search](https://www.nsf.gov/funding/award-search) | 2,393 | Investigator leads only. Exclude from faculty and doctoral counts |

The acquisition pass used IPEDS domains, public directory links and program lists. Shared domains, inaccessible pages, incomplete staff listings and inconsistent name formats limited coverage. Automated name and title extraction was spot checked. Recheck the source before outreach. Matching uses institution and normalized name. Homonyms and name variants can still cause omissions or duplicates. Faculty at two schools may count twice.

The award sample used active CAREER awards with a CAREER title prefix, program reference 1045 and an in-range award date, matched to IPEDS by normalized name and state or selected aliases checked against city and state. An award associates a person with an awardee, without verifying a faculty appointment. The search defaults to university listings. Select the explicit NSF option or the combined profiles and leads button to see investigators. The strict filter always excludes these records. The API accepts `grants: true` for US searches only.

The earlier offline importer covers only the initial four additional US rosters. Refresh the supplemental snapshot separately by rechecking each source and role, reviewing ambiguous matches, updating the reviewed directory rows and testing the result. Regenerate the coverage inventory with `npx tsx tools/us-coverage.ts YYYY-MM-DD > candidate.csv` using the review date. Verify the candidate against the previous tracker before replacing it. The tool reads the tracker, so use a separate output path.
