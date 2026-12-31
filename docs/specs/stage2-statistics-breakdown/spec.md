# Specification: stage2-statistics-breakdown (slice 11c)

Stage 2, fourth slice: the statistics of a city by district and by department. Base: commit `e5af790`. Sources: `reviews/reconcile.stage2-statistics-breakdown.md` (D-1 to D-8, assumptions), `reviews/ba-business.stage2-statistics-breakdown.md` (sections 5 to 8), `reviews/ba-technical.stage2-statistics-breakdown.md`, [the specification of 11b](../stage2-city-statistics/spec.md), `docs/app-core/SLICES.md` "Stage 2" (S2-1, S2-2), `REQUIREMENTS.md` 8, [risk.md](risk.md). Criteria: [acceptance-criteria.md](acceptance-criteria.md). Data: [the reference dataset](../stage2-facts/reference-dataset.md) with the rows of section 9. "11b" below is the specification of 11b; what it says and this document does not change stays valid.

## 1. Goal and user value

Controllers, portal admins and the platform admin see which district and which department stands out, and how one of them does against the period before. The parts add up to the city, so nothing is lost unnoticed, and complaints that no department owns are visible.

## 2. Scope

**In scope:** ANL-01 (district, department), with ANL-02, ANL-03, ANL-08, LIF-11, ROLE-01 and ROLE-02 for the parts. Two filters and two tables on the page `/statistics`; an additive change of the summary address; one internal read of `catalog-service` with its credential. Services: `analytics-service`, `catalog-service`. Application: `service-portal`. Backlog of 11b: M-3 and P-2, S-3, A-6 for the new stories only.

**Out of scope:** threshold (11d), alerts (11e), exports (11f, 11g), help article, pictures and speed run (11h), charts, ranking, colours, a period before in the two tables, figures of a single unit in the answer (11d), access of executors, a total of all cities, paging of the new lists, any change of the analytics database schema, of events, of `geo-service`, of `api-gateway` code, of the permission rules of staff, of `admin-panel` or `citizen-web`. The other backlog items of 11b stay.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | D-1, human, 2026-12-31 | Filters `District` and `Department`, and below the figures the tables "By district" and "By department" for the selected period, with the seven metrics and no period before. A filtered dimension has no table |
| D-02 | D-2, human | A district and a department can be chosen together. A complaint counts for a metric when it counts for both |
| D-03 | D-3, human | Complaints without a department have their own row "No department" and their own choice |
| D-04 | D-4, human | Active districts and departments are listed, also without data; hidden districts and deleted departments are listed when they ever had a complaint, marked "(inactive)" |
| D-05 | D-5, human | Names cannot be read and none are remembered: the city figures stay, the breakdown is unavailable |
| D-06 | D-6, human | The new criteria replace two sentences of 11b (AC-03 fields, AC-08 content); the files of 11b stay untouched |
| D-07 | D-7, human | New rows of the reference dataset are added (section 9) |
| D-08 | D-8, human | A new internal read of `catalog-service` with its own credential |
| A-1 | assumption | Same page; the choice is in the address and survives sign-in. A malformed, unknown or foreign district or department is removed alone |
| A-2 | assumption | Changing the city clears district and department and keeps the period |
| A-3 | assumption | The list of periods goes back to the first complaint of the city |
| A-4 | assumption | Figures and tables of one answer are of one moment; warnings and "being prepared" apply to all of them |
| A-5 | assumption | An ID of another city is answered like an unknown one |
| A-6 | assumption | `District` / `Район`, `Department` / `Служба`; in Ukrainian the mark agrees: `(неактивний)`, `(неактивна)` |
| A-7 | assumption | A note about transferred complaints is on the page now; the help article waits for 11h |
| S2-1, S2-2 | `SLICES.md` | Threshold per unit (11d). Submitted: the first department. Closed and rejected: the one that did it. Overdue: the one that has it now |

**Choices made in this specification** (not separate rows of the reconciliation; approval of the criteria approves them):

- A wrong district or department is 400 with the field named, never 404 (5.2).
- A chosen district or department is in its list even when 4.3 would leave it out.
- "Unknown department" and "Unknown district" hold what the catalog does not know; they are shown only when something is there and cannot be chosen. No "data are missing" note is added for them.
- "Ever had a complaint" means: named by at least one value of the table of 4.2, at any time.
- A failed question to `catalog-service` or `geo-service` is not repeated for 30 s (5.4).

## 4. Functional behavior

### 4.1. Who may read

As 11b 4.1. `districtId` and `departmentId` are open to the same roles and give nobody more: whoever sees a city sees its parts. An executor gets 403, also for the own department.

### 4.2. Which district and department count (S2-2, dataset 5.1)

| Metric | District | Unit, and through it the department |
|---|---|---|
| Submitted | first district | first unit the complaint ever had |
| Rejected | of the rejection | of the rejection |
| Resolved, on time, reopened, average time | of the closing | of the closing |
| Overdue now, active | present | present |

- A department is the sum of its units.
- **District and department are two separate groupings.** With both chosen, each metric needs both of its values to match. The first unit may lie in another district than the first district: a complaint submitted without a department in North and sent to Lighting in South is "Submitted" for North with Lighting.
- A complaint that never had a unit counts for "No department" and its district. One that gets its first unit later is "Submitted" for that department in the period of its submission, so a past figure of a department can grow.
- A transferred complaint is not "Submitted" for the receiving department, so "Resolved" can be larger than "Submitted".

### 4.3. Which rows exist (D-03, D-04)

| Row | Listed | Choosable | Name |
|---|---|---|---|
| Active district or department | always | yes | present name, also for earlier periods |
| Hidden district, deleted department | when it ever had a complaint | yes | present (last) name, marked inactive |
| "No department" (departments only) | always | yes | fixed text |
| "Unknown district", "Unknown department" | when it ever had a complaint | no | fixed text |

- The rule does not depend on the period or on the other filter.
- Renamed: one row. Two rows may have the same name (a deleted and a new department, a hidden and a new district); the mark tells an active one from an inactive one. Two inactive ones of one name are not told apart (accepted).
- A unit that the catalog does not know never counts as "No department".
- **Order:** by name in the language shown; with equal names the active one first, then by ID. Then "Unknown …", then "No department".

### 4.4. Figures of an answer

- `current`, `previous` and `overdueNow` of the answer are those of the chosen part; without a filter they are those of 11b, unchanged.
- A row of the district table is counted under the department filter only; a row of the department table under the district filter only. So the rows of either table add up, for every count, to the figures with only the other filter applied.
- Counts add up exactly. `resolutionSeconds` is added up unrounded and rounded once for each value of the answer, so sums of rounded rows may differ by a few seconds.
- `firstDay`, the periods, the update time, lateness and `history` are of the city.

### 4.5. Names and departments unavailable (D-05)

- The last known ones are used without a warning, however old.
- None known: without a filter, 200 with the city figures and no breakdown; with `districtId` or `departmentId` (also `none`), 503, never city figures in their place.
- A unit or district that is not yet in the remembered structure stands under "Unknown …" until the structure is read again (5.4).

### 4.6. Page

**Address.** `/statistics?period=2026-Q1&cityId=…&districtId=…&departmentId=…` (`departmentId` is a UUID or `none`). A new sign-in keeps it. Removed, each alone, with everything else kept:

| What | When |
|---|---|
| `districtId`, `departmentId` | malformed; or a 400 whose `errors` name that field |
| `period` | malformed; or a 400 whose `errors` name `period` (future) |
| `cityId` | malformed or of another role; or 404 |

A 503 removes nothing. The menu entry leads to `/statistics` without a query. Changing the city removes `districtId` and `departmentId`; changing the period or one filter keeps the rest.

**Fields.** After the period: `District` / `Район` with `All districts` / `Усі райони` first, and `Department` / `Служба` with `All departments` / `Усі служби` first; then the choosable rows of 4.3 in their order.

**Content**, in this order: update line; warnings; ranges; table `Figures`; `Overdue now`; the note; table `By district` / `За районами`; table `By department` / `За службами`; `Refresh`.

- Each of the two tables has a visible heading equal to its name, the column `District` / `Район` or `Department` / `Служба`, then `Submitted`, `Resolved`, `Rejected, %`, `Average resolution time`, `Resolved on time, %`, `Reopened, %`, `Overdue now` (texts and formats of 11b 4.4 and 4.8), and no explanations. Cards in a narrow window (`DataList`).
- The name in a row is a button that chooses that district or department; the other choices stay. Its table then disappears and the focus is on the matching field.
- With one dimension filtered its table is absent; with both, both are. The note stays.

| Text | `en` | `uk` |
|---|---|---|
| No department | No department | Без служби |
| Unknown | Unknown district; Unknown department | Невідомий район; Невідома служба |
| Mark | `{name} (inactive)` | `{name} (неактивний)` for a district, `{name} (неактивна)` for a department |
| Note | A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now. | Передане звернення рахується як подане там, куди надійшло спочатку, як вирішене чи відхилене там, де це зроблено, і як прострочене там, де воно зараз. |
| Unavailable | Districts and departments are temporarily unavailable. | Райони та служби тимчасово недоступні. |

### 4.7. States

The states of 11b 4.9, with:

| State | Added behaviour |
|---|---|
| Loading a changed choice | No figures or rows of another choice under the new one. The fields and the focus in them stay |
| `PREPARING` | No tables, no note, no "unavailable" sentence, no district or department fields; the address keeps them |
| Breakdown unavailable (`history` not `PREPARING`, `breakdown` `null`) | City figures; in place of the two filters and tables the sentence "Unavailable" and `Try again`, which reads again. No note |
| 503 with a filter in the address | The general error with `Try again`; no table. The menu entry shows the whole city |
| Refresh fails with figures on screen | Figures and tables of the last answer stay, with the alert |

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `analytics-service/src/infrastructure/postgres-summary-store.ts` | **One statement** gives the history state, the day of the first complaint and one row for each pair (district, unit or null): the counts of both periods, the active and overdue ones, and the unrounded time in whole milliseconds. Each source puts its own columns of 4.2 into the pair and takes only rows that have the thing it counts (submitted, rejected, complete closing, state), so a pair exists exactly when something ever counted there. Filters are not parameters of the statement |
| `analytics-service/src/domain` | New pure rule: from the pairs and the structure, the chosen part, the rows of 4.3 and their sums. City figures are the sum of all pairs |
| `analytics-service/src/application`, `infrastructure`, `api` | `city-structure.ts` (cache, 5.4), HTTP client of `catalog-service`, `districtId` and `departmentId` in `requests.ts`, `summary.ts`; the 30 s memory also in `city-zones.ts` |
| `analytics-service/src/settings.ts` | `CATALOG_SERVICE_URL`, `CATALOG_ANALYTICS_TOKEN` in `readSettings` only (`facts:rebuild` must not need them). Refuses to start when `ANALYTICS_GATEWAY_TOKEN`, `COMPLAINT_ANALYTICS_TOKEN` and `CATALOG_ANALYTICS_TOKEN` are not all different (S-3) |
| `catalog-service` | Route of 5.3, caller `analytics` in the guard, reader method, `CATALOG_ANALYTICS_TOKEN` as the fifth token, all five different. No migration |
| `packages/contracts` | `api.yaml`, `internal.yaml`, generated types; in `./statistics` the order of rows (4.3), for the page and later exports |
| `packages/i18n` | Texts of 4.6 in `uk` and `en` |
| `service-portal` | `statistics-page.tsx` and `statistics/`: choice and address, fields, tables, removal by the named field instead of by status alone; query key holds account, city, period, district, department |

`domain/` stays without framework, time comes through `Clock`, no service reads another database, no new dependency, database or event. No schema change, so `tools/backup` stays.

### 5.2. API (additive)

`GET /api/v1/staff/analytics/summary?period=&cityId=&districtId=&departmentId=`

- `districtId`: UUID. `departmentId`: UUID or `none`. Upper case is accepted for a UUID.

200: the fields of 11b 5.2 and one more, always present, `breakdown`:

```json
"breakdown": {
  "districts": [
    { "id": "d0000000-0000-4000-8000-000000000001", "name": { "uk": "Північний", "en": "North" },
      "isActive": true,
      "current": { "submitted": 2, "closed": 1, "rejected": 0, "onTime": 0, "reopened": 0, "resolutionSeconds": 1209630 },
      "overdueNow": { "active": 4, "overdue": 2 } }
  ],
  "departments": [
    { "id": "none", "name": null, "isActive": null,
      "current": { "submitted": 0, "closed": 0, "rejected": 0, "onTime": 0, "reopened": 0, "resolutionSeconds": 0 },
      "overdueNow": { "active": 1, "overdue": 1 } }
  ]
}
```

| Field | Values |
|---|---|
| `id` | UUID; `none` (departments only); `unknown` |
| `name`, `isActive` | both `null` exactly for `none` and `unknown` |

`breakdown` is `null` with `PREPARING`, and when no structure is known (4.5). Both lists are full also when filtered (4.4). The order of the arrays carries no meaning. The answer holds no ID of a complaint, a person or a unit.

Errors, in this order:

| Status, `code` | Case |
|---|---|
| 401, 403 | as 11b |
| 400 `VALIDATION_FAILED` | as 11b; `districtId` or `departmentId` empty, repeated or malformed (`errors[].field` names it) |
| 404 `NOT_FOUND` / 503 `SERVICE_UNAVAILABLE` | unknown city / time zone unknown, as 11b |
| 400, `errors` `[{field: "period"}]` | future period |
| 503 `SERVICE_UNAVAILABLE` | a filter, and no structure is known |
| 400, `errors` with `districtId`, `departmentId` or both | well formed, not of this city |
| 503, 502 | database; `analytics-service` does not answer, as 11b |

So a wrong district or department is 400 with its field, a future period is 400 with `period`, an unknown city is 404. A filter value is checked against the structure also with `PREPARING`.

### 5.3. Internal read of `catalog-service` (D-08)

`GET /internal/cities/{cityId}/structure`, header of the service credential `CATALOG_ANALYTICS_TOKEN`, caller `analytics` only.

```
districts:   [{ id, name: {uk, en}, active }]   active: false when hidden in geo-service
departments: [{ id, name: {uk, en}, active }]   active: false when deleted
units:       [{ id, departmentId, districtId }] every unit, never deleted
```

- Everything of the city, not paged, also for a city that is no longer published; the flags are those of the district and the department themselves, not of the city. All three lists are filtered by the city.
- 401 without this credential; the four other credentials are refused here, and this one opens no other route. 404 unknown city, 503 not known yet. The gateway has no path to it.
- 11d and 11e use `units` with `departmentId` and `districtId`; 11f and 11g the names in both languages.

### 5.4. Reading and caching

| Rule | `catalog-service` structure | `geo-service` time zones |
|---|---|---|
| Remembered | per city | all cities |
| Used without asking | 5 minutes | 5 minutes |
| Last known value | kept while the service runs | the same |
| Time limit of one question | 2 s in total | 2 s in total, as now |
| Simultaneous requests | share one question **of the same city** | share one question |
| After a failure (no answer, another status, an invalid body) | no new question for 30 s; meanwhile the last known value or nothing | the same (M-3, P-2) |

- A failed or invalid answer is never remembered as a structure.
- Both are asked **at the same time**, before the database is read, so two hanging services cost about 2 s, not 4, inside the gateway's 5 s.
- A filter value that is not in the remembered structure: the structure is read again and waited for, before the value is refused; at most once a minute for each city.
- Facts that name an unknown unit or district: the structure is read again after the answer, not waited for, within the same once a minute.

### 5.5. Upgrade and compatibility

- Additive contract. The gateway passes query and answer unchanged; no permission rule changes.
- `pnpm env:start` adds `CATALOG_ANALYTICS_TOKEN` to `.env` (`CATALOG_SERVICE_URL` is there). Without the line `catalog-service` does not start, so there are no categories and no submission, and `analytics-service` does not start either; `pnpm dev` alone does not add it. This goes into the upgrade note of `README.md`.
- Order: `catalog-service` with or before `analytics-service`. A newer `analytics-service` beside an older `catalog-service` shows city figures and "unavailable".
- Going back: all parts together; older code ignores the extra line; nothing to do for data.

### 5.6. Tests and documents that change

| Level | What |
|---|---|
| Unit | the grouping rule with the pairs of the dataset; structure cache and 30 s memory with a set clock; parameters; both `settings.spec.ts`; `scripts/env-file.spec.mjs`; row order; `test/fixtures/reference-dataset.ts` also reads the district, department and pair rows and table 5.8 |
| Contract | portal to gateway; gateway to `analytics-service`; new pact `analytics-service` to `catalog-service` with its provider test (a state with a hidden district, a deleted department and a second city) and the order in `turbo.json` |
| API | the dataset with own districts and units instead of its IDs (two districts; three of the five departments stand for Roads, Lighting, Parks); `analytics-statistics.spec.ts` (field list and "the only ID is the city" change); read time with rows spread over the ten real units; `permissions/matrix.ts`, `gateway-bypass.spec.ts`, `log-scan.spec.ts`, `stack/env.ts`. The test clock runs, but after it is set back a remembered structure does not age: change the catalog before the first read of that city, or move the clock |
| Storybook | tables, filters, inactive and special rows, unavailable, errors, loading; `uk` and `en`; 360 px; accessibility; the new stories also 320 px, text spacing and forced colours (A-6) |
| Existing helpers | catalog harness, `tools/backup/test/support/system-env.ts` and `statistics.ts`, `analytics-service/test/integration/history-stand-in.ts` and `harness.ts` get the new settings; those of integration tests are type-checked only |
| Documents | `.env.example`, `README.md`, `ARCHITECTURE.md` (diagram, the read, the parameters; the line about `catalog.changed.v1` and `geo.changed.v1`: analytics reads instead), `TESTING.md` (new pact), `SLICES.md` status. `PROJECT-SPECIFICATION.md` after acceptance. No help article (11h) |

No integration test and no browser journey is run at any stage.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Performance (NFR-04) | 100,000 complaints over 10 units, a year: 95% of reads under 500 ms, without a filter and with both | AC-NFR-01 |
| Accessibility | Named tables, labelled fields, dashes read as words, keyboard, 360 px and 320 px, text spacing, forced colours | AC-NFR-02 |
| Reliability (NFR-06) | City figures never depend on `catalog-service` | AC-06 |
| Security, privacy | Own city only; totals only (ANL-07); the new route has its own credential | AC-03, AC-07 |

## 7. Open items

**O-1.** 11b AC-10 says each state shows "exactly" the texts and parts of 11b 4.9, and the data states now have more parts. D-6 names only AC-03 and AC-08. **Recommended: yes, name AC-10 too**, as an addition of parts that removes nothing 11b lists. The criteria are written that way.

## 8. As built

Built on 2026-12-31 as specified. What is worth knowing:

- The database groups by district and unit in one statement. The service adds units to departments, so the statement knows nothing of the catalog.
- The 30 seconds without a new question after a failure hold for `geo-service` too. The 11b test of `city-zones.spec.ts` moves its clock because of it, which the test plan did not list.
- The two tables have less space in their cells than others, and long words of headings are divided, because eight columns have little room at 1024 px.
- Measured on a laptop on battery, 100,000 complaints and 80,000 closings: the 95th of 100 reads of a year 87 and 98 ms for the city, 77 and 82 ms with both filters (two runs). The statement alone takes 66 ms, against 28 ms in 11b.

Known issues: names older than 5 minutes are read again before the answer, so a hanging `catalog-service` costs a request up to 2 seconds. A department added less than 5 minutes ago can be refused as a filter while the catalog cannot be read.

Not proven: integration tests were neither run nor added; their helpers got the new settings and were only type-checked. See `traceability.md`.

## 9. Rows to add to the reference dataset (D-07)

Added to `reference-dataset.md` during the build; no event changes. Order of figures: `{submitted, closed, rejected, onTime, reopened, resolutionSeconds}`. Overdue is written "overdue of active".

**No department** (city minus Roads minus Lighting), for section 5:

| Period | Figures | Which |
|---|---|---|
| December 2025; Q4 2025; first 89 days of Q4 2025; year 2025 | `{1,0,1,0,0,0}`, rejected 1 of 1 | C09 |
| March 2026; Q1 2026; year 2026 | `{1,0,0,0,0,0}` | C18 |
| All other periods of section 5 | `{0,0,0,0,0,0}` | |
| Overdue now | 1 of 1 | C18 |

**District with department:**

| Pair | January 2026 | March 2026 | Overdue now |
|---|---|---|---|
| North, Roads | `{1,1,0,0,0,1209630}` | `{1,0,0,0,0,0}` | 0 of 1: C21 |
| South, Roads | `{1,1,1,1,0,604799}` | `{3,0,0,0,0,0}` | 1 of 4: C14 of C14 C23 C25 C26 |
| North, Lighting | `{1,0,0,0,0,0}` | `{2,0,0,0,0,0}` | 1 of 2: C15 of C15 C22 |
| South, Lighting | `{0,1,0,0,0,4838400}` | `{1,1,0,0,1,4320000}` | 0 of 2: C20 C24 |
| North, no department | `{0,0,0,0,0,0}` | `{1,0,0,0,0,0}` | 1 of 1: C18 |
| Sum = city | `{3,3,1,1,0,6652829}` | `{8,1,0,0,1,4320000}` | 3 of 10 |

South with no department, and Parks with either district, are zeros in these three columns.
