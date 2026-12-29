# Faculty identity audit · December 29, 2026

The preview at `mentorfit-alb61336a-dwamenads-projects.vercel.app` returned a result list for Computer Science on desktop and mobile. The faculty suggestion endpoint returned 40 rows and zero exact name matches for that term. Payam Piray returned one exact match. Temple Psychology and Rensselaer Polytechnic Institute each returned ten suggestions.

The earlier preview treated an RPI department URL as an individual profile. The local department snapshot already excluded this record before cleanup. The new checks also reject it on import, during directory lookup, when assigning badges and on workspace restore.

## Snapshot scan

These are input rows, including overlapping sources, repeated authors, local caches and supporting records. They do not count unique researchers. CAPES is local only. The scan checks names and organization labels, compares identity fields, and checks individual department profile links for campus and surname consistency. Shared directory pages can support a roster entry. The scan does not verify current employment or availability individually.

| Source | Before | Excluded | After |
|---|---:|---:|---:|
| directory | 19,595 | 0 | 19,595 |
| profile-subjects | 99 | 0 | 99 |
| research-profiles | 16 | 0 | 16 |
| us-people | 1,393 | 0 | 1,393 |
| us-index | 15,858 | 2 | 15,856 |
| investigators | 64,023 | 0 | 64,023 |
| us-rosters | 42,352 | 6 | 42,346 |
| us-profiles | 5,480 | 6 | 5,474 |
| us-departments | 6,655 | 0 | 6,655 |
| us-candidates | 97,016 | 96 | 96,920 |
| us-publications | 223 | 0 | 223 |
| local-papers | 223 | 0 | 223 |
| CAPES | 103,139 | 0 | 103,139 |

The screen excluded 67 non-person or title labels, 36 insufficient identities and seven malformed or combined names. Some incomplete or single-name entries may be legitimate. Original compressed snapshots and a review list are retained locally in `.cache/identity-1798526962493/`. A separate correction removed the job title from Erin K. Nelson's name in two linked sources. The 96 excluded author evidence rows represented 88 author IDs. A second scan of the remaining 355,962 rows found no further rule violations.

## Live, unmocked preview searches

The browser opened each subject in a fresh guest workspace. All 981 displayed names passed the identity screen. The listing column counts cards showing institutional evidence. Other cards may be project or publication leads. No subject opened a person automatically. These checks do not measure recall or establish topical relevance for each card.

| Search | Results | Faculty listings | First result |
|---|---:|---:|---|
| Computer Science | 50 | 40 | Jian Pei |
| Psychology | 50 | 40 | Aaron Wilber |
| Data Science | 50 | 40 | Bianca M Dumitrascu |
| Machine Learning | 50 | 41 | Philip S. Yu |
| Artificial Intelligence | 50 | 41 | Philip S. Yu |
| Public Health | 50 | 40 | ABU MOHAMMED NASER TITU |
| Electrical Engineering | 47 | 40 | ABD Arkadan |
| Political Science | 50 | 40 | Abdeslam Maghraoui |
| Mathematical Sciences | 40 | 40 | Abba Gumel |
| Biology | 50 | 40 | Abdallah Elnwasany |
| Chemistry | 50 | 40 | Aaron Franklin |
| Physics | 50 | 40 | Christopher Monroe |
| Economics | 49 | 39 | Adrian Masters |
| Neuroscience | 50 | 40 | Scott Huettel |
| Education | 49 | 39 | Adrian H. Huerta |
| Social Work | 50 | 40 | Barbara Lee |
| Clinical Psychology | 46 | 40 | Cara Miller |
| Business | 50 | 40 | Scott McCalla |
| History | 50 | 40 | Esther Gabara |
| Nursing | 50 | 40 | Abbey Holthaus |

## Repeat checks

Run `node --import tsx tools/audit-identities.ts` for a read-only scan of the inputs. It writes a review list under `.cache`. Review exclusions before using `--clean` to rewrite compressed US snapshots. Run the scan again after cleanup. Set PREVIEW to an authorized preview URL and run `node --import tsx tools/check-faculty-preview.mjs` for the browser checks.
