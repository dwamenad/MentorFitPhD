# MentorFit US directory

December 26, 2026 · [Protected preview](https://mentorfit-17sjc6kk3-dwamenads-projects.vercel.app). [Production](https://mentorfit-phd.vercel.app/) verified after promotion.

## What is searchable

| US evidence class | Listings | Use |
|---|---:|---|
| University listings | 67,322 | Public university role or directory entry |
| Documented doctoral role | 4,466 | Subset of the university listings |
| Additional project leads | 60,800 | Investigator association only |
| Combined browse total | 128,122 | Listings, including possible name variants across sources |

Among 891 research doctorate institutions in the IPEDS frame, 788 have faculty entries, 5 have project records only, and 98 have neither. Two faculty entries lack a campus ID. The school tracker includes an additional 371 rows outside that priority frame. The directory is partial even for represented campuses. Department labels are often the only available evidence. Colorado State lists roles without subjects, so those records are searchable by name and campus. No award proves a faculty appointment, open lab, doctoral role or student funding.

The app reads a local index of university rosters and projects. The search uses field and project title tokens, phrase aliases, country, topic priority, doctoral evidence, method terms and campus diversity. Project evidence remains separate. Related-field suggestions are labeled when direct evidence is absent. The default sample has up to 40 records, and expansion returns up to 150. The signed-in Express free tier keeps its existing ten-result cap. The faculty browser supports campus and name pagination beyond the topic samples.

The profile button **Look up publications on OpenAlex** sends the researcher name and search topic only when clicked. A unique author and matching campus are required. A failed lookup leaves the listing intact. Saving, comparing, browsing and searching need no OpenAlex account or live Drive connection. The existing Drive sheet remains a separate, curated input. New records were not written into it.

## December 26 campus expansion

The supplemental snapshot holds 42,352 listings from 2,619 URLs covering 653 of the original 756 missing campuses. This pass added 16 listings across 14 previously unrepresented institutions. No campus is marked complete.

Of 4,690 generic entries, 826 received a subject or department from official listings. The [I-REACH directory](https://ireach.georgetown.edu/i-reach-members/) includes mentors from many universities. We removed 49 entries without explicit Georgetown affiliation, including 34 generic entries. One new listing lacks a subject, leaving 3,831 generic entries. Departmental affiliations do not establish individual research interests. Some source hashes represent indexed excerpts or extracted rows. Extraction was automated with sample review.

[University of Phoenix](https://www.phoenix.edu/research/about/fellows/dr-scott-mccalla.html), [Keiser](https://www.keiseruniversity.edu/articles/graduate-faculty-profiles-and-their-contributions-to-the-field/) and [Fielding](https://www.fielding.edu/five-hundred-questionnaires-and-a-science-lab-in-india/) document three dissertation chairs. These records establish supervision experience. Check current eligibility, openings and funding separately.

The remaining 103 entries include 41 requiring campus identity or shared-domain review, 16 needing accessible official sources and 46 needing further roster review. The exports include Remaining-campuses.csv and Fields-needed.csv for follow-up, plus Latest-campus-additions.csv and Recovered-fields.csv for this pass. The original curated Google Sheet is maintained separately.

## Sources and refresh

The separate campus snapshot ships with the app. Rebuilding it requires the local normalized page batch and cached source files. Run `python3 tools/build-campus-rosters.py .cache/rosters/fifth.json 2026-12-26` to compile this batch. For new batches review the source pages, doctoral role rules and extracted rows before assigning a new review date. The compiler records hashes for comparison and retains one source per normalized campus and name, preferring explicit doctoral evidence and subject detail. The following commands rebuild the original catalog and project layer.

The [pinned source manifest](../tools/us-directory-sources.json) lists university catalogs for Texas A&M, Wisconsin–Madison, Arkansas, Colorado State, Oregon State, Texas at Austin, George Mason, Alabama at Birmingham and Iowa State. The import added 15,858 professor listings. It excludes adjunct, visiting, retired and emeritus labels where identified. A catalog reflects its publication period and cannot establish a current opening.

Federal records come from [NIH RePORTER ExPORTER](https://reporter.nih.gov/exporter) FY2025, [NSF Award Search](https://www.nsf.gov/awardsearch/download-awards) FY2021–26 and [NEH Open Data](https://opendata.neh.gov/) 2020s. The import requires a matching campus name or explicit alias and state, and a future scheduled project end. It retains project titles and public record IDs. The index excludes contact information, financial details and abstracts. A scheduled end date does not establish that an award remains active. Refresh after source changes and before 180 days. Listings expire at the earlier project cutoff or the snapshot review limit.

Use Node 22 and Python 3.12 from the repository root.

```sh
python3 -m venv .cache/us/venv
.cache/us/venv/bin/pip install beautifulsoup4 lxml
node tools/download-nsf.mjs 2026 2025 2024 2023 2022 2021
.cache/us/venv/bin/python tools/build-us-directory.py
npm run lint
npm test
node --import tsx tools/export-us-directory.ts
node --import tsx tools/us-coverage.ts 2026-12-26 >output/us-directory/Campus-coverage.csv
```

The importer verifies cached or downloaded inputs by SHA-256 before replacing the compressed server snapshot. A changed upstream file stops the build. Review changed templates, affiliations, expiry and sample records before updating hashes and review date. Use a fresh cache for a new release. The NSF site generates temporary links. Download its annual archives through the browser helper. Source ZIPs and HTML remain in the ignored local cache.

The CSV exports provide one representative field or project per listing. Search checks multiple subjects. Matching names and campuses are deduplicated in the browse export, but people can appear under different spellings or at different universities. Do not treat listing counts as unique individuals. The next coverage priority is obtaining institution-wide faculty and graduate supervision rosters at the project-only campuses.
