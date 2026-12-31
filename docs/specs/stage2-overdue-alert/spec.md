# Specification: stage2-overdue-alert (slice 11e-1)

Stage 2, the statistics page shows which units are above their overdue threshold. Base: commit `9160b1c`. Sources: `reviews/reconcile.stage2-overdue-alert.md` (D-1 to D-7 and the assumptions; it wins over both analyses), `reviews/ba-business.stage2-overdue-alert.md`, `reviews/ba-technical.stage2-overdue-alert.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `app.md`, `SLICES.md` "Stage 2", the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`AN` is `services/analytics-service`, `CAT` is `services/catalog-service`, `SP` is `apps/service-portal`. "11c spec" is [the specification of the districts and departments](../stage2-statistics-breakdown/spec.md), "11d spec" [that of the thresholds](../stage2-overdue-threshold/spec.md). Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A controller or portal admin of a city, or a platform admin who chose one, sees on the statistics page which units (a department in a district) have a share of overdue complaints above their threshold, so that they can act on them. The tables by district and by department cannot show this: in the reference dataset "Roads" is 1 of 5, exactly 20%, while "Roads" in "South" is 1 of 4.

## 2. Scope

**In scope:** the dashboard part of ANL-05: the comparison, the units above their threshold in the summary answer, their part on the statistics page, the threshold in the internal structure read, and one paragraph of the help article `overdue-thresholds`. `CAT`, `AN`, `SP`, `packages/contracts`, `packages/i18n`, `docs/help`.

**Out of scope:** noticing a change of state, stored state and events (11e-2); email (11e-3); an alert outside the statistics page (menu, first page, export); a link or button from a unit to the filters; a history of alerts; a minimum number of complaints; a timer that reads again; a help article about statistics, new pictures (11h); any migration, event, route, setting, credential or SQL change of the statistics; `api-gateway` code, `admin-panel`, `citizen-web`, `tools/backup`.

**11e-1 stores nothing and sends nothing.**

**Release:** 11d, 11e-1, 11e-2 and 11e-3 are released together.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | D-1, human, 2026-12-31 | 11e is 11e-1 (this alert), 11e-2 (detection, stored state, event) and 11e-3 (email), released together with 11d |
| D-02 | D-2, human | No minimum number of complaints; the counts are always shown |
| D-03 | D-3, human | Always the present state of the whole city, whatever period, district or department is chosen, and the page says so |
| D-04 | D-4, human | Units of hidden districts and deleted departments alert too, marked inactive |
| D-05 | D-5, human | Most overdue first, the total in the heading, the first 5 and "Show all" |
| D-06 | D-6, human | Text only: no link or button to a filter |
| D-07 | D-7, human | Controllers and portal admins read the threshold of a listed unit |
| A-1 | assumption | Only on `/statistics` |
| A-2 | assumption | Controller and portal admin: own city. Platform admin: the chosen city. Executor: no access. No permission changes |
| A-3 | assumption | No alert for complaints without a department |
| A-4 | assumption | No alert for a unit that the catalog does not know; 20% is never assumed |
| A-5 | assumption | `PREPARING`: no alert. Incomplete, late or time-unknown facts: the alert under the present warnings |
| A-6 | assumption | No unit above: nothing. Unknown: the page says so |
| A-7 | assumption | The alert and the figures of one answer are of one moment; after a failed "Refresh" both stay |
| A-8 | assumption | Help keeps "Alerts are not sent yet."; only the sentence that nothing changes in the staff portal is replaced |
| A-9 | assumption | `api.yaml` 0.16.0 and `internal.yaml` 0.10.0, both additive |

The task of this specification fixes, within these: the field inside `breakdown`, a unit named by district ID and department ID, and the threshold as a field of the internal structure answer. The reconciliation also asks for three drift corrections (5.6) and for the new wording of ANL-05 at GATE 2 (section 9).

## 4. Functional behavior

### 4.1. Who sees it

As the statistics page: controller and portal admin their city, platform admin the city that was chosen, nothing before a choice. Executor 403, guest and resident 401. No permission rule changes. Whoever sees the alert reads the threshold of the listed units, and of no other unit.

### 4.2. The rule

| Term | Meaning |
|---|---|
| Unit | A department in a district |
| Counts of a unit | `active`: the open complaints and those in progress that are in the unit now. `overdue`: those of them past their deadline. Both are the counts of "Overdue now", added up over the unit |
| Above | `overdue * 100 > threshold * active`, on whole counts. Equal is not above. No active complaint is not above. No minimum number |
| Normal | Not above. No margin below the threshold |
| Unknown | Statistics are `PREPARING`, or no structure of the city (with the thresholds) is known. Neither above nor normal |

| Case, threshold 20 | Counts | Above |
|---|---|---|
| 19.9% | 199 of 1000 | no |
| 20% | 200 of 1000; 1 of 5 | no |
| 20.1% | 201 of 1000 | yes |
| shown as "20.0%" | 2001 of 10000 | yes |
| shown as "20.0%" | 1996 of 10000 | no |

**Which units.** Every unit of the remembered structure whose district and department are in it, also of a hidden district or a deleted department. Never complaints without a department. Never a unit that the structure does not have: it is compared once the structure has been read again (11c spec 5.4). Until then nothing is said about it.

**Whole city, now.** `period`, `districtId` and `departmentId` change neither which units are listed nor their counts.

**Threshold.** The one that `AN` knows at the reading. A changed threshold acts at the first reading that has it: up to 5 minutes later, and longer while `catalog-service` does not answer, because the last known structure is used, without an age limit and without a warning. After a restart without `catalog-service` nothing is known. No code assumes 20.

**Data quality.** `INCOMPLETE`, late and unknown update time change nothing: the alert follows the facts, under the present warnings. A missing event can hide an alert or raise a false one, and the overdue mark can be late, as for the figures.

### 4.3. Page

**Place:** after the update line and the warnings, before the line of the date ranges. It is a part of its own, not in the status region and not an `alert` role; nothing announces it by itself. It is absent when no unit is above.

**Content:** a level 2 heading with the number of all units above, marked by an icon and its words (not by colour alone); a list with one item for each unit; "Show all" when there are more than 5; the explanation. An item is one line of text that breaks when long: department, district, share with overdue of active, threshold. Names are in the current language; an inactive district or department carries the mark that the tables use (11c spec 4.6). Nothing in the part is a link or a button except "Show all" (D-06).

**Share:** as everywhere on the page (`formatShare`): one decimal, half up, worked out on whole numbers. It is never used to decide. So 2001 of 10000 reads 20.0% and is listed with a threshold of 20%; the counts beside it show why.

**Order:** more `overdue` complaints first. With equal numbers: department name in the language shown; then the active department before the deleted one; then department ID; then district name; then the shown district before the hidden one; then district ID.

**"Show all":** a button after the fifth item, only with 6 or more units. Pressing it (click, Enter or Space) shows all items, removes the button and moves the focus to the sixth item (focusable by script only, with visible focus). There is no way back. The list stays open for this city while the page is open: after "Refresh" and after a change of period, district or department. Another city or a new visit of the page shows 5 again.

**Reading again:** the alert is part of the answer. After "Refresh" it is the new one, without moving the focus. While a changed choice is loading it is absent together with the figures, and returns with the answer.

| State | Behaviour |
|---|---|
| No unit above | No heading, no text |
| `PREPARING` | No part and no "unknown" sentence |
| Unknown (`breakdown` `null`, not `PREPARING`) | In the place of the part the sentence "Unknown"; no heading and no list. The city figures, the sentence about districts and departments and "Try again" of 11c spec 4.7 stay |
| `INCOMPLETE`, late, time unknown | The part below the warnings |
| 503 with a filter in the address | No answer, so only the general error of 11c |
| "Refresh" fails | The part of the last answer stays with the figures and the error |
| Platform admin, no city chosen | Nothing |

### 4.4. Texts

New texts go to `packages/i18n`, `statistics.alert`, both languages together. `{{department}}` and `{{district}}` are the names with their marks, in the current language; `{{share}}` is the text of `formatShare`; `{{percent}}` is the threshold; `{{count}}` is the number of units. The count ends the heading, so no plural forms are needed.

| Use | `uk` | `en` |
|---|---|---|
| Heading | Підрозділи, що перевищили поріг прострочення: {{count}} | Units above their overdue threshold: {{count}} |
| Item | {{department}}, {{district}}: {{share}}, поріг {{percent}}% | {{department}}, {{district}}: {{share}}, threshold {{percent}}% |
| Explanation | Поточний стан усього міста, незалежно від вибраного періоду, району чи служби. Підрозділ — це служба в одному районі. Частка рахується серед активних звернень підрозділу. Пороги встановлює адміністратор платформи. | The present state of the whole city, whatever period, district or department is chosen. A unit is a department in one district. The share is counted among the active complaints of the unit. The platform admin sets the thresholds. |
| Unknown | Пороги прострочення тимчасово недоступні. Невідомо, чи перевищив свій поріг якийсь підрозділ. | Overdue thresholds are temporarily unavailable. It is not known whether any unit is above its threshold. |
| Show all | Показати всі | Show all |

### 4.5. Help

In `docs/help/uk/overdue-thresholds.md` and `docs/help/en/overdue-thresholds.md` one paragraph changes. Its first sentence stays (11d AC-11 stays valid); the rest of the paragraph is replaced. Title, roles, place and everything else of the article stay. The paragraph holds exactly these two sentences, in this order:

| `uk` | `en` |
|---|---|
| Сповіщення поки що не надсилаються. | Alerts are not sent yet. |
| Сторінка статистики в порталі працівників показує підрозділи, що перевищили свій поріг. | The statistics page of the staff portal shows the units above their threshold. |

The removed sentences are `Зараз пороги лише зберігаються, а в порталі працівників нічого не змінюється.` and `For now the thresholds are only kept, and nothing changes in the staff portal.` 11e-3 removes "Alerts are not sent yet." (11d spec 4.5 said "11e").

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `packages/contracts` | First: 5.2, 5.3, generated types |
| `CAT/src/infrastructure/postgres-catalog-reader.ts` | `STRUCTURE` gives each unit its `overdueThresholdPercent` |
| `AN/src/infrastructure/http-catalog.ts` | `isUnit` requires a whole number from 1 to 99; without it the whole answer is invalid and is not remembered |
| `AN/src/domain` | New pure rule: from the pairs of the city and the structure, the units above. Pairs are added up by `unitId` (a pair is also keyed by the district of the complaint); the district and department of an alert are those of the unit. It never sees the choice. 11e-2 reuses it, so it knows the unit ID; the answer does not carry it |
| `AN/src/domain/breakdown.ts` | `breakdown` gets the result. The two lists hold the district and the department of every alert, so the page always has the names |
| `SP/src/statistics`, `statistics-page.tsx` | The part of 4.3; the open state of "Show all" lives in the page, by city, above the loading state |
| `packages/i18n`, `docs/help` | 4.4, 4.5 |

The comparison uses the facts already read in the one statement: no second read, no change of that statement, no stored state. `domain/` stays without framework. No new dependency.

Rejected: a route of its own (a second scan of the facts, of another moment than the figures); a field beside `breakdown` (the same "unknown" rule twice, and a risk of showing "no alerts" where nothing is known).

### 5.2. API (additive, `api.yaml` 0.16.0)

`GET /api/v1/staff/analytics/summary`: parameters, statuses and headers unchanged. `AnalyticsBreakdown` gets a required field `alerts`, a list of `AnalyticsAlert`, every field required and no other:

```json
"alerts": [
  { "districtId": "d0000000-0000-4000-8000-000000000002",
    "departmentId": "e0000000-0000-4000-8000-000000000001",
    "active": 4, "overdue": 1, "thresholdPercent": 20 }
]
```

| Field | Values |
|---|---|
| `districtId`, `departmentId` | UUIDs, both in the lists of the same `breakdown` |
| `active`, `overdue` | integers, at least 1; `overdue` not above `active` |
| `thresholdPercent` | integer, 1 to 99 |

Only units above are listed; `[]` when none is. The order carries no meaning. `breakdown` is `null` as now, and that means unknown (with `history` `PREPARING` the page says nothing about it). No unit ID and no ID of a complaint or person.

### 5.3. Internal read (additive, `internal.yaml` 0.10.0)

`GET /internal/cities/{cityId}/structure`: each of `units` gets the required `overdueThresholdPercent` (integer 1 to 99). Credential, callers and statuses unchanged.

### 5.4. Compatibility, start order, rollback

- No migration (the column is that of 11d), no new setting or credential.
- Order: `catalog-service`, then `analytics-service`, then the portal. A newer `AN` beside an older `CAT` refuses the structure: city figures, "unavailable" and the "unknown" sentence, 503 with a filter. Never a wrong alert. An older `AN` beside a newer `CAT` ignores the field.
- The portal comes last: it expects `alerts` in every `breakdown`. An older portal ignores it.
- Going back: all parts together; nothing to do for data.

### 5.5. Notes for the build

| Risk | What to do |
|---|---|
| Exact keys of `breakdown` in `tests/api/src/analytics-statistics.spec.ts` | Add `alerts`; the set of IDs stays (no unit ID) |
| `SP` story data: the true figures of `january` have two alerts at 20 (Lighting in North, Roads in South) | Fill them in; exact lists of headings, buttons and Tab stops in the statistics stories may change. Change only what the new part adds |
| Stories that read all of the first status region, or expect no `alert` role | Keep the part outside the status region and without that role |
| A hidden district is in `breakdown.districts` today only if a complaint names it, while an alert takes the district of the unit | Add the district and the department of every alert to the lists (5.1) |
| Two exact checks of the present stories: `statistics-pages.stories.tsx` `January` expects no icon, `statistics-breakdown.stories.tsx` `January` three headings of level 2 | Exactly one icon, that of the alert; four headings |
| API test clock: after it is set back, a remembered structure does not age | Change a threshold before the first reading of that city, or move the clock forward by 5 minutes |
| Typed fixtures of the structure and the answer | `AN` specs of summary, breakdown, catalog client and consumer pact; `story-data.ts`; the gateway's `analytics-stub.ts` |
| Pacts | `AN` to `catalog-service` (the new field), `api-gateway` to `analytics-service`, `service-portal` to `api-gateway` |
| Approved texts and help | An entry for 4.4 in `packages/i18n/src/complaint-texts.spec.ts`; a test in `scripts/help.spec.mjs` for 4.5. The test of 11d there stays as it is |

### 5.6. Documents that the build updates, after approval

`REQUIREMENTS.md` (9.1); `ARCHITECTURE.md` (9.2); `TESTING.md` ("threshold exceeded once it is built" becomes "threshold exceeded, thresholds unknown"); `README.md` upgrade note (the start order); `SLICES.md` status at acceptance.

Drift corrections of the reconciliation: root `README.md` line 5 says that no screen shows the statistics (one does; correct it in this slice); `ARCHITECTURE.md` event table (9.2); `PROJECT-SPECIFICATION.md` 3.16 names contract 0.14.0 (the file says 0.15.0, after this slice 0.16.0), corrected by `ba-spec-update` with 3.16, 3.17 and section 11 after acceptance.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-01, ROLE-02, ANL-07) | 401 or 403 as now; no other city; no unit, complaint or person ID | AC-05 |
| Reliability (NFR-06) | Unknown is never shown as normal; no assumed threshold | AC-06, AC-09 |
| Accessibility and languages (NFR-01 to NFR-03) | `uk` and `en`; 320 and 360 px without sideways scrolling; keyboard; no axe A or AA violation | AC-NFR-01 |

No new performance target: the comparison runs in memory on rows that are already read. 11c AC-NFR-01 stays valid.

## 7. Open items

None changes a decision of the reconciliation. Each needs a yes or no with the approval.

| ID | Item | Recommendation |
|---|---|---|
| O-1 | The new wording of ANL-05 (9.1), as the reconciliation asks | Yes |
| O-2 | "A changed threshold applies at once" cannot hold literally: `AN` remembers the structure for 5 minutes, and longer while `catalog-service` does not answer (11c, D-05) | Read "at once" as: no grace period and no margin; the new value counts from the first reading that has it (4.2), in 11e-2 too |
| O-3 | "Show all" has no way back, stays open for the city while the page is open, and moves the focus to the sixth unit (4.3) | Yes: no further text is needed |
| O-4 | With a filter in the address and no known structure there is no answer, so the page shows the general error of 11c and not the "unknown" sentence | Keep 11c as it is |

**Proven only in part** (the owner allows no integration test, no browser journey, no CI). No criterion depends on these:

| Point | What is shown | What is not verified |
|---|---|---|
| The threshold in the SQL of the internal read | The provider pact and the API tests | Units of a deleted department with a changed threshold, against a real database |
| A restart without `catalog-service` | The stand-in of the unit test | A real restart |
| A screen reader | axe and roles in Storybook | Reading by a person |

## 8. As built

Built on 2026-12-31 as specified. What is worth knowing:

- The rule is `unitsAbove` in `AN/src/domain/alerts.ts`. It also returns the unit ID, for 11e-2; `breakdown.ts` leaves it out of the answer.
- The order uses the order of the tables (`inOrder`), so both always agree.
- `complaint.overdue.v1` and other single events for API tests come from `created` and `event` in `tests/api/src/fixtures/statistics.ts`.
- The story `LongNamesExpanded` has no check of the Tab key, which the test plan names: it holds nothing to stop at. `ShowAll` and `LongNames` have it.

Known issues: after "Show all" the focus can fall to the document when the page is read again on a return to the window and the focused unit is no longer the sixth or no longer above (found by reading, not reproduced). The description of `AnalyticsBreakdown` in `api.yaml` does not mention that `alerts` ignores the filters; the one of `AnalyticsAlert` does.

Not proven: integration tests were neither run nor added. The page was not tried with the real server in a browser. See `traceability.md`.

## 9. New texts of the requirements and the architecture

To be applied by the build after approval; this specification edits neither file.

### 9.1. `REQUIREMENTS.md` (O-1)

> - **ANL-05.** The overdue share of a unit is its overdue complaints among its active ones. If it is above the unit's threshold, the statistics page shows an alert and an email is sent; a share equal to the threshold is not above it. Another email about the unit can be sent only after its share was no longer above the threshold.

### 9.2. `ARCHITECTURE.md`

- `analytics-service`, "Districts and departments", added: "`breakdown` also lists as `alerts` the units of the whole city whose share of overdue complaints among the active ones is above their threshold now; `period` and the filters do not change them. The threshold comes with the structure, and none is assumed."
- The internal read: "every district and department of a city, hidden and deleted ones too, and its units with their overdue thresholds."
- API table, row of the summary: add "with the units above their overdue threshold".
- Event table, row `threshold.exceeded.v1`: "`threshold.exceeded.v1` (not built yet)".

## 10. What 11e-2 inherits

- **Above**, **normal** and **unknown** as in 4.2, on the same counts and the same units (also inactive ones, never complaints without a department). Unknown is not a return to normal.
- The present threshold decides. A raised one can end an alert and a lowered one can start one, and both are real changes of state. It applies from the first reading that has it (O-2). No event tells `analytics-service` about a change.
- The page always calculates; a stored state decides about emails only.
- Left to 11e-2 and 11e-3: the trigger, units already above at installation, one email or several, a city without a controller, late or incomplete data, a switched-off city, restore and `facts:rebuild`.
