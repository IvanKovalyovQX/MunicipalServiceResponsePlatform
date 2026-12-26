# Test plan: stage1-admin-routes (slice 8a-3)

Base: commit `a943c97` plus the working tree. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it.

Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, GW = `services/api-gateway`, AP = `apps/admin-panel`, CIT = `CAT/test/integration`, API = `tests/api/src`.

## 1. Layer map

The layer after the ID is the one of the criterion (used in the counts); a letter marks a part that needs its own layer. "Integration" covers a service with its real database and, for the panel, the Storybook component tests.

Three new CAT files, each with its own database (`Harness.create` once per test, so related cases share one test where they can): **reads** = `CIT/admin-route-reads.spec.ts`, **change** = `CIT/admin-route-change.spec.ts`, **races** = `CIT/admin-route-races.spec.ts`. One new API file: `API/admin-routes.spec.ts`. New stories: `AP/src/routing.stories.tsx` (page and dialog).

| AC-ID, layer | Parts: behaviour, layer, file and arrangement | Why this layer | Acceptance check |
|---|---|---|---|
| AC-01, api | a: three operations, six actors; API `permissions/matrix.ts`; PL 200 on all three and the public path 404 for PL in `admin-routes.spec.ts`. b: each refused caller, no-credential and wrong-assertion callers at CAT, with a `unitId` that **differs** from the current one, so "nothing changes" can fail; change. c: CSRF and direct calls; API `cookies-csrf.spec.ts` (from the matrix), `gateway-bypass.spec.ts`. d: a requested routes page survives sign-in; unit, `AP/src/session.spec.ts`. e: "No access" on that page; Storybook on the real route table | The matrix proves who is refused; a snapshot with a real change wanted proves that nothing is written | `ui`; CSRF `automated` |
| AC-02, integration | a: both notes, "Missing routes: 0", categories in order, main department, districts by name in `uk` and `en` (the order differs), filter text, links with the current one marked, loading, no categories, no districts, unknown and unpublished city, "Try again" after **each** of the three reads fails alone; Storybook. b: `limit=2` over all pages of both reads gives each category and unit once, deleted departments absent from units, hidden districts present, cursor on a unit whose department was deleted, unknown cursor 400, `no-store`; reads. c: **the panel follows `nextCursor` of both reads**: a gap of the second page is counted and filtered; unit, `AP/src/api.spec.ts` (new, stubbed `fetch`, with the function of AC-06b) | Page states are component behaviour; order and paging are a query; stories replace the client, so only (c) proves the walk (R-3) | `ui`; pages `automated` |
| AC-03, api | a: set, then at once (no `expect.poll`) N in District 1, M in District 2, X transferred in, W2 reopened; W1, W2 keep the unit; `admin-routes.spec.ts`, own city, one test with AC-05. b: "Saved" text, row unit and mark; Storybook | The effect is in complaint-service; only the running chain shows it | `ui` |
| AC-04, api | a: remove, submit, unrouted list, both transfers 409 `CONFLICT` `districtId` `NO_DEPARTMENT`, nothing changes, W1 keeps its unit; same API file. b: new district North gets the route of this category, West stays without; change. c: warning before "Save" and announced, Cancel sends nothing, "Removed", "No unit", "Missing route", number 1; Storybook | a spans two services; b needs a synchronisation that only the CAT harness does cheaply | `ui` |
| AC-05, api | a: set the missing route, M gets the unit, N has none until the portal admin sends it on; same test as AC-03. b: "Saved, was missing" (also for a missing row of a disabled category), mark gone, number 0; Storybook | Unrouted complaints live in complaint-service | `ui` |
| AC-06, integration | a: **the comparison of 2.3**; reads. b: marks, number (enabled only) and filter (disabled included, only categories with such a row) as one pure function; unit, `AP/src/route-state.spec.ts`. c: "Hidden district", "Disabled", number and filtered rows; Storybook. d: a hidden district and a disabled category can be changed; after it returns, `submission-rules` names the chosen unit; change | "Missing" is decided in two queries; the marks are derived in the panel (R-3) | `ui` |
| AC-07, integration | a: a hand-set and a removed route, North synchronised, main department changed: hand-set and removed stay, North moves; change. b: the new hint in the form; existing `category-form.stories.tsx` (by key) and the text test. c: the two marks; Storybook | Stored routes after a category save | `ui` |
| AC-08, integration | a: allowed unit: same district, department not deleted, hidden district allowed; unit, `CAT/src/domain/routes.spec.ts`. b: the eight refused calls with status and `errors`, extra body field, district of city B, unpublished city, order of checks (wrong `seenUnitId` with the current unit wanted: 409; same unit of a now inactive route: 200, nothing written); change. c: choices are "No unit" plus the West units in department order; refused unit at the field, focus, lists read again, **a second "Save" sends no `null`** (W-S2); unit of another district shown, list unchosen, "Save" says required without a request; Storybook | Field errors need HTTP and the database; the choices are component behaviour | `ui`; hand-made body cases `automated` |
| AC-09, integration | a: deletion of G refused `routes` with routes in a hidden district and a disabled category, allowed after change and removal; change. b: route change against deletion of G, both orders; races. c: both routes visible and marked "Not the main department"; Storybook. The new text in the dialog: existing `departments.stories.tsx` | Rules over stored routes and locks | `ui`; simultaneous calls `automated` |
| AC-10, integration | a: stale `seenUnitId` 409, also "none" against an existing route (no key error) and a wanted unit equal to the current one; rename does not refuse; `category.version` unchanged; change. b: all races of 2.4; races. c: **the seen unit is the one of the opening**: the API of the story changes the route and the page reads again behind the open dialog; "Save" sends the old `seenUnitId` and keeps the choice. 409 and 404 messages, dialog closes, list read again; Storybook | Locks live in the database; the snapshot of the dialog is panel state (R-4) | `ui`; simultaneous calls `automated` |
| AC-11, integration | a: three rows with actor, city, category, `Clock` time, values; none for unchanged, refused and "No unit" over none; `category.version` unchanged. b: a trigger makes the record fail for set (insert), change (update) and removal (delete): no row differs. `UPDATE`, `DELETE`, `TRUNCATE` of a `routed` row refused; change | Nothing is on a screen | `automated` |
| AC-NFR-01, integration | a: stories of every state of 4.3 at 360 and 1280 px, `uk` and `en`, axe, four districts and an 80-character name, no horizontal scroll; `play` for keyboard, button names, marks as text, `alertdialog` or description for the warning, focus to heading after an action, 409 and 404, to the opener after Cancel and Escape, to the heading when the saved row leaves the filtered view, to the field after a refusal, failed save at 360 x 640. b: texts of 4.4 exactly; unit, `packages/i18n/src/complaint-texts.spec.ts`. c: `routes.md` in both languages and the new sentences of 5.6; `scripts/help.spec.mjs` | Component behaviour and files | `ui` |

Spec rules without a criterion go into the named files: removed route does not return after disable and enable, a new department or a new run (change); 502 and 503 are covered by the shared forwarding and database tests, no new case.

## 2. Support code

### 2.1 Contract, panel
- Pacts: the three calls in `AP/test/contract/consumer.spec.ts` (400 `unitId`, 409 `VERSION_CONFLICT`, 404, one route with `unit: null`) and `GW/test/contract/catalog.consumer.spec.ts`; provider states in both provider specs and `catalog-stub.ts`.
- `AP/src/story-kit.tsx`: `fakeApi` keeps routes; `answerAs` also answers the two new reads. `WholePanel` already uses `panelRoutes`, so the new page, its link and "No access" need no new harness.
- The mark, count and filter rule is one pure module of AP (`route-state.ts`), so that it can be unit tested.

### 2.2 CAT integration
`CIT/admin-support.ts`: `routing`, `units` and `putRoute` calls. `Harness.snapshot` already covers `routing_rule` and `catalog_audit_log`; `NORTH` exists. No new gate helper.

### 2.3 One comparison of "missing" (R-3)
In `admin-route-reads.spec.ts`: city A with West, East, North, synchronised; states set by the API where possible, else by SQL. For **every** category and district assert (1) `rules(category, district).district` is null exactly when the page row has `district.active` false; (2) in a shown district, `rules.unitId` is null exactly when the row has no unit or `unit.active` false, and otherwise equals `unit.id`; (3) the page flags equal a literal expected table, so that two equally wrong queries also fail.

| State | Missing |
|---|---|
| No row, enabled category | yes |
| No row, disabled category | yes (marked, not counted) |
| Unit of a deleted department (SQL) | yes |
| Hidden district, with and without a row | never |
| Unit of another district that is shown | no |
| Unit of another district that is hidden | yes |
| Unit of another city (SQL) | yes: see W-S1, drop the row if the human decides otherwise |
| Ordinary route | no |

### 2.4 Races (`closeGate` on `catalog_audit_log`, `waitingOr(h, 2, …)`; no sleeps)
The first request is held after its audit insert, the second waits for the city row.

| First, then second | Expected |
|---|---|
| Two changes, same `seenUnitId`, different units; again with the same unit | 200 and 409; one audit record |
| Route change (to the old main department's unit), then new main department | 200, 200; the category save moves it |
| New main department, then change of a route that it moved | 200, 409 |
| New main department, then change of a route that it did not move | 200, 200; the hand-set route stays |
| Deletion of G, then route to G | 204, 400 `unitId` |
| Route to G, then deletion of G | 200, 409 `routes` |
| Deletion of the category, then change (set and removal) | 204, 404; no route row |
| Change, then deletion of the category | 200, 204; no route row |

"Exactly one succeeds" (AC-09) is the two G rows. A category is disabled with the harness clock before its deletion. Not tested: a synchronisation that hides a district beside a change (no common lock, the row then counts as missing) and a submission under way (D-14).

### 2.5 API
- `admin-routes.spec.ts` into `CHANGE_CATALOG` (project `catalog-sync`), with `ownCity()`, wait for `unitCount` 10. **No route of city A or B is changed.** Two tests: AC-03 with AC-05, and AC-04(a); plus the short PL case of AC-01. Executor and portal admin by `member(admin, …, { cityId })`, photos by `photoInCity`.
- The complaint clock is not moved. Under 10 complaints per resident.

## 3. Existing tests and scripts

No assertion is removed or loosened.

### 3.1 Would break, or would stop proving what they say

| File | Change |
|---|---|
| `packages/i18n/src/complaint-texts.spec.ts` | New entry for 4.4 of this spec (`admin.routes`, `admin.newDepartment`, `admin.departments.usedByRoutes`; Ukrainian column first). In the 8a-1 entry the row "Shown when another department is chosen", and in the 8a-2 entry "Refusal: routes lead to it", come from this spec; `admin.routes` is left out of the 8a-1 texts |
| `API/permissions/matrix.ts` | `GET …/routing-rules`, `GET …/units` (200), `PUT …/routing-rules/{districtId}` with `{}` (400); all `PLATFORM_ONLY` |
| `API/permissions/permissions.spec.ts` | `criterion()` labels the new paths `stage1-admin-routes AC-01`; the URL replaces only the first parameter, so replace all |
| `API/gateway-bypass.spec.ts` | Three paths into `ADMIN_PATHS`; `toHaveLength(8)` becomes 11; the path replacements take every parameter |
| `API/cookies-csrf.spec.ts` | Same replacement of every parameter (it would pass, with a literal `{districtId}` in the address) |
| `tests/api/playwright.config.ts` | New file in `CHANGE_CATALOG` |
| `GW/test/contract/catalog-stub.ts` | New answers: by its path rules an admin `/units` or `/routing-rules` call would get another body |
| `GW/test/contract/catalog.consumer.spec.ts`, `AP/test/contract/consumer.spec.ts`, `CAT/test/contract/provider.spec.ts` | As 2.1 |
| `AP/src/story-kit.tsx` | As 2.1 |
| `scripts/help.spec.mjs` | New test (AC-NFR-01c) |

### 3.2 Expected unchanged, rerun only
`API/catalog.spec.ts` (public 404, routes of the seeded cities), `staff-unrouted.spec.ts`; CIT `submission-rules`, `admin-change`, `admin-department-delete`, `sync`; `CAT/src/domain/routes.spec.ts` (extended); `GW/src/app.spec.ts` (reads `CATALOG_ADMIN_ROUTES` and OpenAPI); category and department stories (the third link changes none of their assertions); CS `staff/transfer-refusals`, unrouted and reopen cases; `tests/e2e/src/admin-categories.spec.ts`.

## 4. E2E budget

**Zero new journeys, no extension.** `apps/admin-panel/src/routes.tsx` is the table that `main.tsx` uses and `WholePanel` renders, so link, address, sign-in return and "No access" are proved by stories; the new routes pass the gateway prefix that the existing panel journey already uses, and API tests cover them. No Playwright planner or generator work.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract` (also without `pacts/`), `pnpm test:integration` (the script keeps the database-heavy services apart; do not join the runs), `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook`, `pnpm build`. The broad run is due: contracts, gateway, permission matrix.

During development: the named files, CAT unit, `@msrp/contracts`, `@msrp/i18n`; all `CIT` if the admin database helpers or the harness change.

## 6. Deliberate breaks

Once, after the tests are green: make the change, see the test fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | Page read starts from `routing_rule` (pairs without a row vanish) | comparison of 2.3 |
| 2 | `unit.active` of the page ignores `deleted_at` | comparison of 2.3 |
| 3 | Panel reads only the first page of routes | `AP/src/api.spec.ts` |
| 4 | Disabled categories are counted | `route-state.spec.ts`; AC-06 story |
| 5 | Allowed unit taken from the category store's `units()` | deleted-department refusal (domain, change); race "deletion, then route" |
| 6 | No district condition on the chosen unit | AC-08 refusals (East unit) |
| 7 | `seenUnitId` not compared | stale cases of change; two changes |
| 8 | Current route read before the city lock | two changes; main department, then route |
| 9 | Route change does not lock the city | both deletion races |
| 10 | "Same unit" checked before `seenUnitId` | wanted equals current with a stale seen |
| 11 | Write only updates an existing row | setting a removed route (change; API AC-05) |
| 12 | Saving the same writes a record; separately, record after the commit | AC-11 (a); AC-11 (b) |
| 13 | Dialog takes `seenUnitId` from the current list at "Save" | story of AC-10(c) |
| 14 | No role check on the new routes | access case of change; matrix |
| 15 | `toPanelPath` not extended | `session.spec.ts` |

## 7. Acceptance and specialist passes

Two disposable local copies, one per tester (own databases, broker space, buckets, ports, `SEED_SECOND_CITY=true`, own PL), each with a control page: API calls as a chosen person, hide a district, add a district, stop a service, change one route by hand (only for the last part of AC-08). One browser profile per person. Testers run no test suites. **Each criterion starts from a fresh seed**: each copy needs a reset to it between criteria (a function of the control page or done by the conductor).

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` | AC-01, AC-02, AC-08, AC-10, AC-NFR-01 | 3 (two admins with unsaved choices), 4 (many districts, long names, phone) |
| `tester-b` | AC-03, AC-04, AC-05, AC-06, AC-07, AC-09 | 1 (unit without executors), 2 (removal and restoring), 5 (blocked department deletion) |

AC-11 is not tried by hand.

### 7.1 Arrangements

| Criterion | How |
|---|---|
| AC-01 | Calls as each actor, once without `x-msrp-csrf`; read the five tables of "Nothing changes" before and after |
| AC-02 | Stop `catalog-service`, open the page, start it, "Try again". Paging is not tried by hand |
| AC-03 | EX-W holds "Road service" in West and closes W2 with a photo; then W1 open, X in "Repair works". Read the unit IDs of complaints |
| AC-04 | Remove in the panel; both transfers by API call; add North, wait a minute, read `routing_rule` |
| AC-05 | Remove first, then R2 creates N; PA-A sends it on in the staff portal |
| AC-06 | Hide East, wait a minute; disable "Electrical problems"; reload the page after each step |
| AC-07 | Add North first and wait; set and remove in the panel; then change the category |
| AC-08 | Add G. The eight refused calls by the control page. Two windows of PL for the deletion. Last part by the control page, then reload |
| AC-09 | Add G and the two routes **before** hiding East and disabling, or set them after: both work. The API refusal by call |
| AC-10 | Two profiles, both PL. Open B's dialog before A acts. Deletion of a category: disable, wait 10 s, delete (no complaints in it) |
| AC-NFR-01 | Add two districts; a category with an 80-character name. Refused unit as in AC-08 (delete G under the dialog). General error: open the dialog, stop `catalog-service`, save |

### 7.2 Specialist passes (`risk.md` 4)
- **Accessibility, narrow:** the routes page and its link; select and "Save" named by category and district; marks as text; no save on arrow keys; focus after save, refusal and a row leaving the filtered view; warning and results announced; 360 px in `uk` and `en`. Not the other pages or open remarks of 8a-1 and 8a-2 unless repeated worse.
- **Security:** none, unless the diff touches `access.ts`, gateway session or CSRF code, `identity-service` or CS.
- **Performance:** none. Code review checks that there is no query per category or district.

## 8. Test data and environment

PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit and the existing test variables. No new setting, role, stub or migration. Unique `@example.test` addresses. Tests delete only what is in their own disposable database; the API file switches its city off with `close()`.

## 9. Gaps and SPEC-ISSUEs

All 12 criteria can be tested. None needs a change of behaviour to be testable. Wording. All four points were applied to the criteria and the specification on 2026-12-26, before the approval:

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| W-1 | AC-08 | The seeded district is "East District" / "Східний район", and the page shows `{{district}}`, so the text "Repair service, East (another district)" never appears | "… shows 'Repair service, East District (another district)' …" |
| W-2 | AC-01 | With `unitId` = U an allowed call would also change nothing, so "nothing changes" proves nothing for the refused callers | "… `PUT …` with `{"seenUnitId": U, "unitId": V}`, V the West unit of another department, …; PL sends it with U" (PL gets 200, U kept) |
| W-S1 | spec 4.2 (no AC; R-3, R-7) | A route to a unit of **another city** (database change only) gives no unit to a submission, but by "inactive = hidden district or deleted department" the page would not call it missing | 4.2: "Inactive is what the catalog means for a submission: the unit's district is hidden or belongs to another city, or its department is deleted." |
| W-S2 | spec 4.3, dialog (AC-08) | After a refused unit leaves the choices, the selected value is not defined; a list that falls back to the first entry, "No unit", lets a second "Save" remove the route | "After a refused unit the list is unchosen ('Choose a unit')." |

Not automated: the order of the deploy and a rollback (spec 5.4); a screen reader; the content of the help beyond headings and agreed sentences; the warning being really spoken (only its role or description is checked); a synchronisation or a submission beside a route change (2.4). AC-02 paging by hand is not possible below 50 categories.

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 0 | AC-01d, AC-02c, AC-06b, AC-08a, NFR-01b and c |
| integration | 8 (AC-02, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-NFR-01) | AC-01b, AC-04b |
| contract | 0 | pacts of 2.1 |
| api | 4 (AC-01, AC-03, AC-04, AC-05) | |
| e2e | 0 | none |
| acceptance-only | 0 | |
| **Total** | **12** | |

Acceptance check: `ui` 11, `automated` 1 (AC-11). Parts that are `automated` inside `ui` criteria: CSRF (AC-01), pages with `limit=2` (AC-02), hand-made bodies (AC-08), simultaneous calls (AC-09, AC-10). E2E budget: 0.
