# Risk triage: stage2-overdue-alert (11e-1)

2026-12-31. Base `9160b1c`. **Tier: Standard, confirmed.** A read-only addition to two existing answers: no migration, stored state, event, route, credential or SQL change in `analytics-service`, and no rule of access changes.

**Raise to Critical** if the build changes who may call a route or which city they see, adds a migration or stored state (that is 11e-2), sends anything, or changes a published event.

No test was run. Findings come from reading code and the reports.

## 1. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no rule changes | The threshold reaches controllers and portal admins through an answer they already read (D-7); it was platform admin only in 11d. City scope is the existing `AccessGuard` and the catalog read by city |
| `pii` | no | Counts, a percentage, district and department IDs |
| `money` | no | Nothing of the kind |
| `data-integrity` | read only | Nothing is written. The risk is a wrong or missing alert, not damaged data |
| `external-input` | no | No new parameter or typed value. The internal answer of catalog gets one more checked field (`http-catalog.ts`) |
| `perf` | no | Same summary statement; the structure read selects one more column of `unit`; the comparison runs in memory over the pairs already returned |
| `ui` | yes | New part above the figures of `statistics-page.tsx`, "Show all", help sentence |
| `public-contract` | yes | `breakdown` gains a required list; `CityStructure.units` gains a required field. Both additive |

## 2. Specialist passes

No pass runs integration tests, browser journeys or browser testers.

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | no | none | No new route, rule or input. Code review checks that the threshold appears in no public or resident answer and that the list is built only from the asked city. The existing API cases for executor 403 and own city stay |
| performance | no | none | No new query or unbounded list: at most one entry for each unit of one city. Speed stays in 11h |
| accessibility | yes, narrow | ui | Code and Storybook only, see below |

**Accessibility focus**

- A heading at the right level, the count in it; the rows are a list; no `role="alert"`, and nothing added to the `role="status"` region of `StatusPlace`, so a re-read on return to the window is not announced again.
- Recognisable by text, not only by colour or icon; icon hidden from assistive technology.
- "Show all" works by keyboard and does not drop the focus to the page when it goes away or changes; its state is exposed.
- 320 px and 360 px with long `uk` names and "(inactive)" twice in one row, without sideways scroll; text spacing and forced colours.

## 3. Main risks and the cheap test that catches each

| ID | Risk | Cheap proof | Stays unproven |
|---|---|---|---|
| R-1 | **Wrong boundary.** Comparing the rounded share or floating-point percentages | Unit: 199, 200, 201 of 1000 at 20; 2001 and 1996 of 10000; 0 of 0. API: South with Roads, 24 gives an alert, 25 does not | - |
| R-2 | **The alert follows the filter or period**, built from `inDistrict` or the chosen pairs in `partsOf` instead of all pairs | Unit and API: same list with another district, another department, `none` and a past period | - |
| R-3 | **Wrong unit or counts.** Pairs are keyed by the district of the complaint and by unit, so one unit must be summed by `unitId` and placed by the district of the unit in the structure | Unit: two pairs of one unit; a unit of a hidden district and of a deleted department; no unit; a unit the structure lacks | Data that only a direct database change could make |
| R-4 | **"Not known" looks like "all is well"**, or 20 is assumed: no structure, an old catalog, a threshold missing or out of range | Unit of `HttpCatalog`: missing, string, 0, 100, 1.5 refuse the structure. Unit of `Summaries`: no structure gives `breakdown: null`. Storybook: the unknown sentence, and no heading with a count | A unit newer than the remembered structure has no alert and no sentence for up to 5 minutes. Accept and write down |
| R-5 | **A consumer and provider disagree** on the new fields, and the page fails on `breakdown` | The three pacts carry a non-empty list and the threshold; `true` fixtures in stories | The release order: catalog, analytics, portal. A new portal on an old analytics is not tried |
| R-6 | **Wrong name, order or number on the page**: names taken from the wrong list, ties sorted by ID, total counts only the 5 shown, "Show all" state kept for another city | Storybook: 7 units with a tie, both languages, inactive marks, platform admin changes city | Behaviour in the real application |
| R-7 | **Old checks of 11b and 11c loosened** while many exact lists change (keys of `breakdown`, headings, Tab stops) | Review of the story and spec diff: exact assertions stay exact, extended only | - |
| R-8 | **Help says the wrong thing.** The replaced sentence is checked by no test today, so it could stay | Unit (`help.spec.mjs`): the new sentence in `uk` and `en`, the old one gone, "Alerts are not sent yet." kept | - |

## 4. NFR criteria needed

- **N-1. Never a guessed alert.** A unit is listed only from a threshold received from the catalog, a whole number 1 to 99, and from counts of the same summary read. When no threshold is known, the answer has no list and the page says so; no default is used.
- **N-2. Own city only, no wider exposure.** The list holds only units of the city asked for, for the roles that read the summary today; no public or resident answer carries a threshold.
- **N-3. Readable for everyone.** The list is told apart by heading and text, works by keyboard with a stable focus, and has no sideways scroll at 320 px in `uk` and `en`.

**Record as "not in this slice"**

- No email, event, stored state, history of alerts or detection without opening the page (11e-2, 11e-3).
- No button or link from an alert to its unit (D-6), no mark in the menu, no timer refresh.
- No minimum number of complaints (D-2), no alert without a department.
- No export (11f, 11g), no article about statistics, no speed run or look pictures (11h).

**Not proven anywhere in this slice:** the two services running together after an upgrade, the age of a threshold on a real installation (up to 5 minutes, longer while catalog does not answer, without a warning), screen reader and layout in the real application.

## 5. Exploratory charters

For the human, by hand on the local stack.

1. Explore a changed threshold with the statistics page open (lower it, raise it, then stop `catalog-service`, then restart `analytics-service`) to discover an alert that stays too long, or silence where the page should say "unknown".
2. Explore one unit around its threshold by closing, rejecting, forwarding and moving complaints to another department, to discover a list that disagrees with "Overdue now" under both filters of that unit.
3. Explore a city with a hidden district, a deleted department that still has open complaints, and two parts of the same name, to discover an alert that nobody can tell apart or act on.
4. Explore the page as a controller on a phone width in Ukrainian with many units listed, by keyboard and screen reader, to discover that the figures are hard to reach or the focus is lost after "Show all".
5. Explore the texts and the help as a controller and as a platform admin to discover a belief that emails are sent, or that the alert follows the chosen period or filter.
