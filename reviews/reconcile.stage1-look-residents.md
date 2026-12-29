# Reconciliation: stage1-look-residents (10b)

Both analyses: MINOR QUESTIONS. Drawing of D-1 and D-2: `docs/specs/stage1-look-residents/phone-choices.html`.

## Agreed by both

- It does not fit into 12 criteria: three slices. No new dependency, API, contract or data. At most about 4 kB more.
- The phone header has two rows without a menu, so AC-04 of `stage1-look-base` stays true.
- Residents have no help pages. The account page goes with the complaint pages.
- The map must centre an object in the part of it that nothing covers. The credit and the zoom buttons stay in sight.

## Contradiction

- **Panel on a phone.** Business: a panel over the map with two positions and a button. Technical: map above, panel below, the page scrolls. Recommended: the second. Map and search are in sight together without a new control, nothing hides the map or its credit, and the focus can return to a result without the object going out of sight (business conflict C-4). The drafts AC-04, AC-05, AC-NFR-01 and AC-NFR-02 of the business analysis change with it.

## Decisions

| ID  | Question                                               | Recommended                                                                                                                                | Human answer       |
| --- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| D-1 | Phone header                                           | Two rows: name and language; "My complaints" and "Account" as words without icons. On a computer the language then stands before the links | agreed, 2026-12-29 |
| D-2 | Map and panel on a phone                               | A: map above, panel below, the page scrolls                                                                                                | agreed, 2026-12-29 |
| D-3 | Cut                                                    | 10b-1 header and map; 10b-2 object window and complaint form; 10b-3 complaint pages and account                                            | agreed, 2026-12-29 |
| D-4 | Computer: a clicked object that the window would cover | The map moves just enough to show it                                                                                                       | agreed, 2026-12-29 |
| D-5 | Order on a complaint page                              | Resolved: what was done, reopening, what was reported, dates. Rejected: the reason first. Otherwise: what was reported, then dates         | agreed, 2026-12-29 |
| D-6 | Course of a complaint                                  | Only the dates known today (submitted, resolved, reopened). When it was taken is not in the resident's data                                | agreed, 2026-12-29 |
| D-7 | Object window on a phone                               | From below, with a strip of the map above; the complaint form on the full screen. Both stay modal                                          | agreed, 2026-12-29 |
| D-8 | Help and account pages                                 | Residents' account in 10b-3, help of the portal in 10c, help of the panel in 10d                                                           | agreed, 2026-12-29 |

## Defaults, unless the human objects

The search keeps its visible label. Panel and window share one column on a computer. No animation, no fixed "Send" bar. The heading in the panel stays 22 px. Resolved complaints stay first (HIS-02). The form keeps everything it has today. CR-2, CR-3 and CR-6 (stricter checks) come first in 10b-1; old faults they find in staff pages go to 10c and 10d.
