# Discovery preview benchmark

## Independent campus directory · December 26, 2026

[Protected preview](https://mentorfit-17sjc6kk3-dwamenads-projects.vercel.app). A US guest search with no doctoral filter showed 12 of 16 neuroeconomics benchmark names among 17 default cards. Including additional leads showed all 16 among 40 cards and all 16 among 150 after expansion. Knutson, Niv, Delgado and Nave required additional leads. OpenAlex was skipped. Default US card counts for urban planning, photovoltaics, labor economics and medieval history were 40, 12, 40 and 11 respectively. These are display samples, not coverage estimates.

## Historical blended search

[Protected Vercel preview](https://mentorfit-aj7c25ido-dwamenads-projects.vercel.app) · 26 December 2026 UTC. Production was unchanged.

A clean Chromium guest session submitted the topic and United States country filter with no doctoral filter. Counts below come from rendered researcher cards. Expanded discovery retains the initial results. The additional leads toggle includes weaker evidence and related fields.

| Topic | Default cards | With leads | Benchmark people by default | Benchmark people with leads |
|---|---:|---:|---:|---:|
| Neuroeconomics, production baseline | 0 | 7 | 0/16 | 1/16 |
| Neuroeconomics, preview | 27 | 31 | 14/16 | 16/16 |
| Neuroeconomics, expanded preview | 42 | 46 | 14/16 | 16/16 |
| Urban planning, preview | 19 | 30 | Unmeasured | Unmeasured |
| Photovoltaics, preview | 5 | 6 | Unmeasured | Unmeasured |
| Labor economics, preview | 12 | 21 | Unmeasured | Unmeasured |

All four preview searches returned US-coded profiles and reported successful OpenAlex requests. The three other fields are smoke tests only. The results do not establish overall accuracy or precision. This benchmark guided the directory additions and vocabulary, so evaluation on independent lists is still needed.

## Neuroeconomics evidence

The university directory contained one of the sixteen people before this change. The preview adds fifteen faculty records and a separate research description for Scott Huettel. The initial blended search attached publication records to six benchmark people. Expansion added one more, Ming Hsu. A publication record means a retrieved work, and does not guarantee a recent direct topic match.

The directory-only request skipped OpenAlex and returned all sixteen, with twelve topic connections and four related fields. Only Scott Huettel had a separately documented doctoral role. No listing establishes recruitment or funding.

| University profile | Institution | Directory connection | Publications retrieved | Default card |
|---|---|---|---|---|
| [Scott Huettel](https://sites.duke.edu/huettellab/people/scott-huettel/) | Duke University | topic | None | Visible |
| [Paul William Glimcher](https://med.nyu.edu/faculty/paul-w-glimcher) | New York University | topic | Initial | Visible |
| [Antonio Rangel](https://neuroscience.caltech.edu/people/antonio-rangel) | California Institute of Technology | topic | None | Visible |
| [Colin F. Camerer](https://neuroscience.caltech.edu/people/colin-camerer) | California Institute of Technology | topic | None | Visible |
| [Joseph W. Kable](https://psychology.sas.upenn.edu/people/joseph-kable) | University of Pennsylvania | topic | Initial | Visible |
| [Ifat Levy](https://psychology.yale.edu/people/ifat-levy) | Yale University | topic | None | Visible |
| [Camillo Padoa-Schioppa](https://neuroscience.wustl.edu/people/camillo-padoa-schioppa-phd/) | Washington University in St. Louis | topic | Initial | Visible |
| [Michael L. Platt](https://pikprofessors.upenn.edu/meet-the-professors/michael-platt) | University of Pennsylvania | topic | Initial | Visible |
| [Ming Hsu](https://haas.berkeley.edu/faculty/hsu-ming/) | University of California, Berkeley | topic | Expanded | Visible |
| [John O’Doherty](https://neuroscience.caltech.edu/people/john-odoherty) | California Institute of Technology | topic | None | Visible |
| [P. Read Montague](https://fbri.vtc.vt.edu/people-directory/primary-faculty/montague.html) | Virginia Tech | topic | None | Visible |
| [Vinod Venkatraman](https://www.fox.temple.edu/directory/vinod-venkatraman-tud55419) | Temple University | topic | None | Visible |
| [Brian D Knutson](https://web.stanford.edu/~knutson/) | Stanford University | field | Initial | Visible |
| [Yael Niv](https://pni.princeton.edu/people/yael-niv) | Princeton University | field | Initial | Visible |
| [Mauricio R. Delgado](https://sasn.rutgers.edu/mauricio-delgado) | Rutgers University–Newark | field | None | Additional leads |
| [Gideon Nave](https://executiveeducation.wharton.upenn.edu/faculty/gideon-nave/) | University of Pennsylvania | field | None | Additional leads |

## Repeat the checks

Run `node tools/benchmark-discovery.mjs <preview-url> neuroeconomics` with an authorized preview session in PREVIEW_JAR if required. Inspect full names and institutions for surname collisions. Repeat with another quoted topic for a single search. The tool checks the selected country and reports results without changing deployment settings.

The guest discovery endpoint accepts `directoryOnly: true` alongside `studentProfile`. Its normal search combines evidence and falls back to directory records during a publication outage. The directory-only flag is an API option. The guest interface still uses blended search. Reviewed profiles expire after 180 days. Profile review, refreshing the directory and maintaining topic aliases are ongoing work.

## Directory coverage check

The preview's local snapshot returned 9,112 US records, 2,095 Canadian, 1,953 UK, 4,033 Australian and 26 French records excluding grant leads. Counts represent listings and may include the same person at multiple universities.

| US topic, directory only | Direct | Related |
|---|---:|---:|
| Neuroeconomics | 12 | 4 |
| Urban planning | 0 | 8 |
| Photovoltaics | 0 | 0 |
| Labor economics | 0 | 6 |

The neuroeconomics results have much deeper curated coverage than the comparison fields. Before dropping external publication discovery, collect research descriptions from departments and labs, retain dated university evidence for each claim, review ambiguous identities, and measure coverage across held-out disciplines.
