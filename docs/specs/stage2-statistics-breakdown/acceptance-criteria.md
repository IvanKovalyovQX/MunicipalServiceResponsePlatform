# Acceptance criteria: stage2-statistics-breakdown (slice 11c)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "A-" and section numbers refer to `spec.md`; "11b" is `stage2-city-statistics`; "dataset" is [the reference dataset](../stage2-facts/reference-dataset.md) with the rows of spec section 9. Every criterion is proven by unit, contract, API or Storybook tests; no integration test and no browser journey.

## What replaces 11b

- **11b AC-03**, "A 200 answer has only the fields of spec 5.2, no ID of a complaint or person", is replaced by AC-03 here.
- **11b AC-08**, what the page of a controller shows, is replaced by AC-08 here: everything it lists stays, and the parts of spec 4.6 are added. The same holds for "exactly the texts and parts of spec 4.9" in 11b AC-10 (spec O-1).

Everything else of 11b stays valid.

## Test conditions

As 11b: **summary** means `GET /api/v1/staff/analytics/summary` through `api-gateway`; **city A** and **city B** hold the dataset; **fixed now** is `2026-03-30T12:00:00Z`. North and South are the two districts of city A; **Roads**, **Lighting**, **Parks** stand for three of its five departments, whose units replace the dataset's (the other two have no complaint). Figures are `{submitted, closed, rejected, onTime, reopened, resolutionSeconds}`; "x of y overdue" is `overdue` x of `active` y.

## Criteria

**AC-01** (P1) ← ANL-01, ANL-02, ANL-03, D-01, D-03, S2-2
- Given the dataset, the fixed now and a platform admin
- When the summary of city A is read without a filter for `2026-01` and `2026-03`
- Then `breakdown` rows have these `current` figures, `2026-01` then `2026-03`: North `{2,1,0,0,0,1209630}`, `{4,0,0,0,0,0}`; South `{1,2,1,1,0,5443199}`, `{4,1,0,0,1,4320000}`; Roads `{2,2,1,1,0,1814429}`, `{4,0,0,0,0,0}`; Lighting `{1,1,0,0,0,4838400}`, `{3,1,0,0,1,4320000}`; `none` zeros, `{1,0,0,0,0,0}`; Parks and the two other departments zeros. In both, overdue: North 2 of 4, South 1 of 6, Roads 1 of 5, Lighting 1 of 4, `none` 1 of 1, Parks 0 of 0.
- And when read with `districtId` of North or South, or `departmentId` of Roads, Lighting or Parks, for `2026-01`, `2025-Q4`, `2025`, `2026-03`, `2026-Q1` and `2026`, then `current` and `previous` equal the rows of that district or department in dataset 5.3 to 5.7 and `overdueNow` its row of 5.8 (for example Lighting `2026-Q1`: `{6,3,0,1,1,9374401}`, before it `{2,2,0,2,0,1080000}`). Without a filter the city figures are those of 11b AC-01.
- Observed by: API; unit (grouping).

**AC-02** (P1) ← ANL-01, D-02, D-03
- Given the dataset, the fixed now and a platform admin
- When city A is read with both filters for `2026-01` and `2026-03`
- Then `current` and `overdueNow` equal the pair rows of spec section 9 (for example South with Lighting, `2026-03`: `{1,1,0,0,1,4320000}`, 0 of 2 overdue).
- And `departmentId=none` gives for `2025-Q4` `{1,0,1,0,0,0}`, for `2026-03` `{1,0,0,0,0,0}` with 1 of 1 overdue, and for `2026-01` the `previous` `{1,0,1,0,0,0}`. With `districtId` of North the department rows of `2026-01` are Roads `{1,1,0,0,0,1209630}`, Lighting `{1,0,0,0,0,0}`, the others zeros; with `departmentId` of Roads the district rows are North `{1,1,0,0,0,1209630}` and South `{1,1,1,1,0,604799}`. In every answer the rows of a list add up, in each count and in overdue and active, to the figures with only the other filter.
- And a further complaint, submitted on 10 January 2026 in North without a department and sent on 12 January to Lighting in South, is counted as submitted by North with Lighting and not by South with Lighting; it is active for South with Lighting.
- Observed by: API; unit.

**AC-03** (P1) ← ROLE-01, ROLE-02, ANL-07, invariant 4, D-06
- Given a controller, a portal admin and an executor of city A, a platform admin, a resident and a guest
- When each reads the summary with `districtId` of North and `departmentId` of Roads (the platform admin also with `cityId`)
- Then guest and resident get 401, the executor 403, the other three 200. A 200 answer has the fields of 11b spec 5.2 and `breakdown`, nothing else; a row has only `id`, `name`, `isActive`, `current`, `overdueNow`; the only IDs in the answer are of the city, its districts and its departments, none of a complaint, a person or a unit.
- Observed by: API (also the permission matrix).

**AC-04** (P2) ← A-1, A-5, spec 5.2
- Given a controller of city A, at the fixed now
- When the summary is read with: `districtId` `abc`, empty, `none` or twice; `departmentId` `unknown`, `abc` or twice; a district or a department of city B; a random UUID as each; both random at once; a random `districtId` with `period=2026-04`; the ID of North in upper case
- Then every malformed value gets 400 `VALIDATION_FAILED` with `errors[].field` naming that parameter; a foreign or random one the same, with both named when both are wrong, and the answers for an ID of city B and for a random UUID do not differ; with the future period the field is `period`; upper case gets 200. A platform admin with an unknown `cityId` and a `districtId` gets 404 `NOT_FOUND`.
- Observed by: API; unit.

**AC-05** (P2) ← D-03, D-04, ADM-04, ADM-06, A-6
- Given an own city in which: South has complaints and is then hidden; a department `Snow` has one complaint and is deleted; a new department `Snow` is added; a department `Empty` is added and deleted without complaints; Roads is renamed to `Streets`; and one complaint names a unit and a district that the catalog does not know
- When a platform admin reads the summary, also for a period before these changes
- Then South is listed with `isActive` `false` and its figures; the old `Snow` with `false` and its complaint, the new one with `true` and zeros; `Empty` is absent, and read with its `departmentId` the answer is 200 with zeros and lists it; `Streets` is one row with the figures of Roads, in every period; there is one `unknown` row in each list holding that complaint, and `none` does not hold it; districts, and departments with `none` and `unknown`, add up to the city.
- And the page shows `South (inactive)` / `(неактивний)` and `Snow (inactive)` / `(неактивна)`, `Unknown district` and `Unknown department` without a button and not among the choices, rows by name with the active `Snow` first, then unknown, then `No department`.
- Observed by: API; unit (order); Storybook.

**AC-06** (P1) ← D-05, NFR-06, M-3, P-2
- Given `analytics-service` with stand-ins for `catalog-service` and `geo-service` and a set clock
- When (a) the structure was read once, then `catalog-service` stops answering and more than 5 minutes pass; (b) after a start `catalog-service` does not answer; (c) both hang; (d) facts name a unit that is not in the remembered structure
- Then (a) the answer keeps the breakdown with the last names; (b) without a filter it is 200 with the city figures of 11b and `breakdown` `null`, and with `districtId`, `departmentId` or `departmentId=none` 503 `SERVICE_UNAVAILABLE` without figures; (c) both questions are sent before either ends, each is given up after 2 s, no new one is sent for 30 s, and after that it is asked again; (d) the unit stands under `unknown`, the structure is read again, at most once within a minute, without the answer waiting for it, and the next answer names the department.
- Observed by: unit; contract (`analytics-service` to `catalog-service`).

**AC-07** (P2) ← D-08, S-3
- Given `catalog-service` with a city that has a hidden district and a deleted department and is no longer published
- When `GET /internal/cities/{cityId}/structure` is called, and the services are started with various settings
- Then with `CATALOG_ANALYTICS_TOKEN` it answers 200 with every district and department of that city only, `name` in `uk` and `en`, `active` `false` for the hidden and the deleted one, and every unit with `departmentId` and `districtId`; without a token or with any of the four others 401; this token gets 401 on `/internal/cities/{cityId}/units`; an unknown city 404. `catalog-service` does not start without the token or with it equal to another of its tokens; `analytics-service` does not start without it or with two of its three tokens equal; `facts:rebuild` needs neither it nor `CATALOG_SERVICE_URL`; `pnpm env:start` adds the line to an existing `.env` and changes no other; no token appears in a log.
- Observed by: API; unit (settings, env file, route); contract.

**AC-08** (P1) ← ANL-01, ANL-02, D-01, D-02, D-06, A-4, A-6, A-7
- Given the page of a controller with the dataset's figures of city A for `2026-01`
- When it is shown in `en` and in `uk`, and then North is chosen by its name in the table, then `Roads` in the field
- Then it shows all that 11b AC-08 lists, the fields `District` and `Department` with `All districts` and `All departments`, the note of spec 4.6, and the tables `By district` and `By department` with the columns of spec 4.6 and no period before. The North row reads `2, 1, 0.0% (0 of 1), 14 d, 0.0% (0 of 1), 0.0% (0 of 1), 50.0% (2 of 4)`; South `1, 2, 33.3% (1 of 3), 31 d 12 h, 50.0% (1 of 2), 0.0% (0 of 2), 16.7% (1 of 6)`; `No department` `0, 0, —, —, —, —, 100.0% (1 of 1)`; in `uk` South has `33,3% (1 з 3)` and `31 дн 12 год`. After choosing North: the figures are North's, there is no district table, the department table is counted within North, the focus is on `District`. After choosing Roads too: the figures are of North with Roads, there is no table, the note stays. Texts and names are those of spec 4.6 in both languages.
- Observed by: Storybook.

**AC-09** (P2) ← A-1, A-2, A-3, spec 4.6
- Given the page of a controller and of a platform admin
- When they use the address, the choices and sign-in
- Then `districtId` and `departmentId` are in the address, `departmentId=none` too, and survive a new sign-in. A malformed value, or one named by the `errors` of a 400, is removed from the address and nothing else is: `period`, `cityId` and the other filter stay. A 400 naming `period` removes only the period; a 404 only the city; a 503 nothing. Changing the city removes both filters and keeps the period; changing the period keeps both filters; the list of periods goes back to the first complaint of the city, also when filtered.
- Observed by: Storybook; unit (address, `toPortalPath`).

**AC-10** (P2) ← D-05, A-4, spec 4.7
- Given the statistics page
- When the answer is loading after a change of filter, is `PREPARING`, has no breakdown, is a 503 with a filter in the address, or a `Refresh` fails with figures shown
- Then loading shows no figure or row of the earlier choice, and the focus stays in the field used; `PREPARING` shows no table, note, district or department field and no "unavailable" sentence; without a breakdown the city figures stay, with `Districts and departments are temporarily unavailable.` / `Райони та служби тимчасово недоступні.` and `Try again`, which reads again, and no filter fields, tables or note; the 503 shows the general error with `Try again` and no figures; the failed `Refresh` keeps figures and tables with an alert. Late, unknown-time and incomplete notices stand once, above the figures.
- Observed by: Storybook.

## Non-functional

**AC-NFR-01** (P2) ← NFR-04
- Given in the API stack one city with 100,000 complaint facts and 80,000 closings spread over 2025 and 2026 and over its 10 units, made and afterwards removed by the test
- When a platform admin reads year `2026` 100 times, 5 at a time, without a filter, and 100 times with one district and one department
- Then every answer is 200 and in each series at least 95 arrive in under 500 ms.
- Observed by: API.

**AC-NFR-02** (P2) ← D-01, A-6 (backlog of 11b)
- Given the page with both tables, filtered, with inactive and special rows, and without a breakdown, in `uk` and `en`, at 360 px and at a wide width
- When it is checked for accessibility and used with the keyboard
- Then the accessibility check of Storybook reports no violation; the tables (cards at 360 px) are named `By district` / `За районами` and `By department` / `За службами`, and every value stays with its row and metric; dashes are read as `no data` / `немає даних`; the fields are the browser's own choice lists and are reached by keyboard, row names, `Try again` and `Refresh` work by keyboard, all with visible focus; there is no sideways scrolling of the page at 360 px; no meaning is given by colour alone; the new stories also pass at 320 px, with increased text spacing and in forced colours.
- Observed by: Storybook.
