# Test plan: stage1-admin-departments (slice 8a-2)

Base: commit `c8248d9`. Inputs: `spec.md`, `acceptance-criteria.md` (not locked), `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it.

Short names: CAT = `services/catalog-service`, CS = `services/complaint-service`, ID = `services/identity-service`, GW = `services/api-gateway`, AP = `apps/admin-panel`, CIT = `CAT/test/integration`, API = `tests/api/src`.

## 1. Layer map

The layer after the ID is the one of the criterion (used in the counts); a letter marks a part that needs its own layer. "Integration" covers a service with its real database and, for the panel, the Storybook component tests.

| AC-ID, layer | Parts: behaviour, layer, file and arrangement | Why this layer | Acceptance check |
|---|---|---|---|
| AC-01, api | a: four routes, six actors; API `permissions/matrix.ts`. b: each refused caller with a valid body changes no row, no-credential and wrong-assertion callers at CAT; integration, `CIT/admin-department-access.spec.ts` (new). c: CSRF and direct calls; API `cookies-csrf.spec.ts` (from the matrix), `gateway-bypass.spec.ts`. d: a requested departments page survives sign-in; unit, `AP/src/session.spec.ts`. e: "No access" on that page; Storybook, `AP/src/departments.stories.tsx` | The matrix proves who is refused; only valid bodies and a snapshot prove "nothing changes" | `ui`; CSRF `automated` |
| AC-02, integration | a: list, categories on a card (disabled marked, "No categories"), loading, empty, unknown city; **failed: both requests, categories only, departments only, each with "Try again" bringing back cards and their categories** (D-01); Storybook, `departments.stories.tsx`. b: order, deleted left out, pages, cursor on a deleted one; `CIT/admin-department-reads.spec.ts`. c: both links, current page marked, focus on the heading after following them; Storybook with the real route table (2.1) | States are component behaviour; order is a query | `ui` |
| AC-03, integration | a: add puts it last, `version` 1, one unit in every district, hidden ones too, no route; `CIT/admin-department-add.spec.ts`. b: a new district gets one unit and the route of a category that has G; same file. c: the "Added" notice; Storybook. d: public list, request, approval, complaints in West and East; in the API test of AC-08 | Units are database state; the chain spans three services | `ui`; `unit`, `routing_rule` are read |
| AC-04, integration | the three races of 2.3; `CIT/admin-department-sync-race.spec.ts` | Needs two connections held at chosen points | `automated` |
| AC-05, unit | a: trimming, spaces, invisible characters, lengths 1, 2, 80, 81, duplicate per language, deleted names free, own department excluded, a category name allowed; `CAT/src/domain/department.spec.ts` (new). b: status, `errors`, nothing changes, extra body field; `CIT/admin-department-input.spec.ts`. c: message at the field, input kept; Storybook, `department-form.stories.tsx` (no `maxLength`, or 81 cannot be typed) | Pure rules; the mapping needs the app | `ui` |
| AC-06, api | a: rename raises `version`, keeps IDs, stored category names and complaint rows; `CIT/admin-department-change.spec.ts`. b: the new name on the staff card, history of a transferred complaint, filter, staff list, public unit list; in the API test of AC-08. c: hint in the edit form; Storybook | Other services read the name; one real chain shows it | `ui` |
| AC-07, integration | a: refusal order (404, version, `categories`, `routes`); unit, `department.spec.ts`. b: enabled category, disabled category only, hand-made route only; each refused with no row changed, then allowed; `CIT/admin-department-delete.spec.ts`. c: both texts stay in the dialog, lists read again; Storybook | Rules over stored categories and routes | `ui` |
| AC-08, api | a: **each of the three reader queries** (public list, internal `active`, `submission-rules` with a route put back by SQL), public cursor on a closed unit, deleted departments absent from the admin list, category form refused with `departmentId`, second delete and edit 404; `CIT/admin-department-delete.spec.ts`. b: **the whole chain**, API `admin-departments.spec.ts` (new), own city: pending request, delete, request / approval / two assignments refused at `unitIds`, role saved unchanged, take and close W1, reopen W2, new submission, two transfers of W4. **No `expect.poll` after the deletion**: "no waiting time". c: delete dialog and message; Storybook | Only the running services prove that "inactive" reaches ID and CS | `ui` |
| AC-09, integration | a: deleted department gets no unit and no route in a new district; same names again give new department and unit IDs; last department deleted (categories removed with `TestClock`), next run succeeds and restores none; `CIT/admin-department-delete.spec.ts` | Synchronisation behaviour; a city without departments is cheap only here | `ui` |
| AC-10, integration | a: stale version for PUT and DELETE, also with equal content; deleted: 404; two adds, two renames, two deletions, deletion against category add, move and enable in both orders; `CIT/admin-department-concurrency.spec.ts`. b: dialog closes, message, list read again; Storybook | Locks and versions live in the database | `ui`; simultaneous calls `automated` |
| AC-11, integration | a: three rows with actor, city, ID, `Clock` time, values with units; none for unchanged and refused; b: a trigger makes the record fail for add, rename, delete: no row differs; `UPDATE`, `DELETE`, `TRUNCATE` still refused on a `DEPARTMENT` row; `CIT/admin-department-audit.spec.ts` | Nothing is on a screen | `automated` |
| AC-NFR-01, integration | a: stories of every state at 360 and 1280 px, `uk` and `en`, with axe; `play` for keyboard, row button names, warning as description, `lang` of both fields, focus to heading after an action and to the opener after "Cancel", failed save at 360 x 640. b: texts of 4.4 exactly; unit, `packages/i18n/src/admin-texts.spec.ts` (new). c: `departments.md` in both languages with its limits and the third reason in `staff-management.md`; `scripts/help.spec.mjs` | Component behaviour and files | `ui` |

The API test of row AC-08 also carries AC-03d and AC-06b. Do not repeat those rules elsewhere. LIF-08, LIF-09 and STF-03 rules on inactive units are already proved (section 3); no new CS or ID test.

Spec rules without a criterion go into the named files: cursor and `no-store` (AC-02b, AC-01b), position counts deleted ones (AC-03a), a `DISABLED` department without `deleted_at` keeps active units (AC-08a), deletion versus `deleted_at` and `status` (AC-09).

## 2. Support code

### 2.1 Unit, contract, panel
- Pacts: add `version` and the three calls to `AP/test/contract/consumer.spec.ts` (400, 409 `REUSED`, `categories`, `routes`, version conflict) and `GW/test/contract/catalog.consumer.spec.ts`; provider states in both provider specs and `catalog-stub.ts`.
- AP: move the route table from `main.tsx` to `routes.tsx` (with `AppShell`), so the whole-panel story uses the real one. Today `sign-in.stories.tsx` repeats the routes and no test sees `main.tsx`.
- `story-kit.tsx`: `version` on departments, a `fakeApi` that keeps department changes. A delete dialog with `warning` has the role `alertdialog`.

### 2.2 CAT integration
- `CIT/admin-support.ts`: department calls; `closeGate(h, table, event = 'INSERT')`, so that a run that only updates `district` can be held.
- `upgrade-rows.spec.ts`: also drop `department.version` and `deleted_at`; add rows of `0001` with audit records, migrate, `version` 1, `deleted_at` null, records unchanged and still append-only (R-9).
- New files use their own harness database. `CAT/vitest.config.ts` already runs integration files one by one.

### 2.3 Races (`closeGate`, `untilWaiting`; no sleeps; open within the 2 s statement limit)

| Race | Held at | Expected |
|---|---|---|
| Add first, run inserts a district | insert into `catalog_audit_log` | the run waits; a unit of G in the new district |
| Run first, then add | insert into `unit` | the add waits; the same |
| Run reactivates a district, add beside it | update of `district` | no waiting needed; both succeed; one unit of G in every district |
| Run inserts a district, then delete (AC-04c) | insert into `unit` | the deletion waits; no unit of G active, no route to it |
| Delete first, then category add or move; and the reverse | insert into `catalog_audit_log` | 400 `departmentId`; or 409 `categories` |
| Two adds, two renames, two deletions | insert into `catalog_audit_log` | 201 and 409; 200 and 409; 204 and 404 |

Not tested: deletion beside an approval in ID (known limit, OI-4) and beside a submission already under way (accepted; AC-08 covers what follows).

### 2.4 API
- `admin-departments.spec.ts` into `CHANGE_CATALOG` (project `catalog-sync`, file stays whole), with `ownCity()`. **Never add, rename or delete a department of city A or B**: `staff.spec.ts` AC-31 expects five per district, and the panel journey selects "Road service".
- `own-city.ts`: export a helper that hides or shows a district. Staff of the city by `member(admin, …, { cityId })`, photos by `photoInCity`, names with the run marker. No new department needs to be removed: `close()` switches the city off.
- The complaint clock is not moved.

## 3. Existing tests, stories and scripts

No assertion is removed or loosened.

### 3.1 Would break, or would stop proving what they say

| File | Change |
|---|---|
| `API/permissions/matrix.ts` | `POST`, `PUT`, `DELETE` of departments, `PLATFORM_ONLY`, expected 400 with `{}` or no `version`. `completeness.spec.ts` fails until then |
| `API/permissions/permissions.spec.ts` | `criterion()` labels every `/admin/` cell `stage1-admin-categories AC-02`; department paths get `stage1-admin-departments AC-01` |
| `API/gateway-bypass.spec.ts` | `/admin/departments/{id}` into `ADMIN_PATHS` (else the identity test expects 401 from the wrong service); `toHaveLength(5)` becomes 8 |
| `API` config `playwright.config.ts` | New file in `CHANGE_CATALOG` |
| `GW/test/contract/catalog-stub.ts` | `version` on the department; new refusal states. **It answers a category for any path that does not end in `/departments`**, so `PUT /admin/departments/{id}` needs its own branch |
| `GW/test/contract/catalog.consumer.spec.ts`, `AP/test/contract/consumer.spec.ts` | As 2.1; the refusal cases of the panel pact assume a category call |
| `CAT/test/contract/provider.spec.ts` | State handlers for departments |
| `CIT/upgrade-rows.spec.ts` | It deletes every migration after `0000`: `0002` reruns on existing columns |
| `AP/src/story-kit.tsx`, `sign-in.stories.tsx` | `version` (type check); the route (2.1) |
| `scripts/help.spec.mjs` | New test (AC-NFR-01c) |

### 3.2 Checked by search, unchanged

- Five departments or ten units: `API/staff.spec.ts` AC-31, `API/catalog-sync.spec.ts`, `API/fixtures/own-city.ts`, `CIT/admin-reads.spec.ts`, `sync.spec.ts`, `initial-data.spec.ts`, the request-access and decision stories of the portal. All use seeded, fresh or story data.
- `GW/src/app.spec.ts` reads `CATALOG_ADMIN_ROUTES`, so it takes the new routes from the list and the OpenAPI file.
- `CIT/admin-access.spec.ts` stays as it is; departments get their own file.
- `scripts/deletion-timing.spec.mjs`: passes while `ADMIN_WRITE_MS` stays in `postgres-category-store.ts`.
- `tests/e2e/src/admin-categories.spec.ts`: five cards are categories; the two new links do not clash with "All cities".
- Existing proof of inactive units, rerun only: `ID/test/integration/inactive-units*.spec.ts`; CS `staff/transfer-refusals`, `staff/list-scope`, `moderation/reopen-units`.

## 4. E2E budget

**Zero new journeys and no extension.** The existing panel journey already proves what only a browser shows: the built panel, its proxy, cookie and origin. The new routes pass the same gateway prefix and are covered by API tests; the new page and its links are covered by stories on the real route table (2.1); reload and the stopped service are seen by `tester-a`. If the route table is not moved, extend `admin-categories.spec.ts` instead: follow "Departments", reload, expect five cards, follow "Categories" (budget 1). No Playwright planner or generator work.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:contract` (also without `pacts/`), `pnpm test:integration` (the script keeps `identity-service` by itself because of the 100 connections; do not join the runs), `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook`, `pnpm build`. The broad run is due: a migration, contracts, gateway, a shared component (`TextField`).

During development: the named files, CAT unit, `@msrp/contracts`, `@msrp/i18n`; all `CIT` when the reader, writer, store or harness change.

## 6. Deliberate breaks

Once, after the tests are green: make the change, see the test fail for that reason, revert, check `git diff`, record it in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | New condition only in `UNITS`, not in `activeUnits` | public list case of `admin-department-delete.spec.ts` |
| 2 | Not in `UNITS` (internal `active`) | internal list case; API chain |
| 3 | Not in `RULES` | `submission-rules` case |
| 4 | `addMissingUnits` takes deleted departments | AC-09 case |
| 5 | Admin transaction locks the city `FOR NO KEY UPDATE` | the two add races |
| 6 | Units only for active districts | `admin-department-add.spec.ts` |
| 7 | Unit code derived from the name | AC-09 new IDs |
| 8 | Deletion ignores disabled categories; separately, no route check | `admin-department-delete.spec.ts` (the field differs; deleted) |
| 9 | Deletion does not compare `version` | `admin-department-concurrency.spec.ts` |
| 10 | No role check on the new routes | `admin-department-access.spec.ts`; matrix |
| 11 | Audit record after the commit | `admin-department-audit.spec.ts` (b) |
| 12 | "Try again" asks for departments only | story "categories failed" |

## 7. Acceptance and specialist passes

Two disposable local stacks, one per tester, as in 8a-1 (own databases, broker space, buckets, ports, `SEED_SECOND_CITY=true`, own PL), each from a fresh seed. One browser profile per person. Testers do not run test suites.

| Tester | Criteria | Charters (`risk.md` 6) |
|---|---|---|
| `tester-a` | AC-01, AC-02, AC-05, AC-10, AC-NFR-01 | 4 (two admins with old forms), 5 (long and look-alike names, both languages) |
| `tester-b` | AC-06, AC-08, AC-03, AC-09, AC-07, **in this order** | 1 (deletion beside complaints and staff), 2 (add, delete, add again), 3 (department staffed late) |

AC-04 and AC-11 are not tried by hand. Order of `tester-b`: after AC-06 rename "Highways service" back; AC-08 then needs "Road service"; AC-09 and AC-07 use G. Fewer than 10 complaints per resident and day: AC-06, AC-08 and AC-03 need about nine, so use R1 and R2.

### 7.1 Arrangements

| Criterion | How |
|---|---|
| AC-01 | `curl` with each staff and resident cookie; `POST` once without `x-msrp-csrf`; read the three tables before and after |
| AC-02 | Disable "Road surfacing", add G. Stop `catalog-service`, open the page, start it, "Try again"; categories must be on the cards. One request failing alone is proved by stories |
| AC-03 | East `HIDDEN` in geo, wait a minute; add; R2's request from a new address, approve, set password from the email and 2FA; East `ACTIVE`, wait; change the category; two complaints; `INSERT` a district, read `unit` and `routing_rule` after a minute |
| AC-06 | Complaints W1 to W3 first (W2 closed with evidence, W3 transferred to "Repair service"), then rename |
| AC-07 | (a), (b) through the category page; (c) `UPDATE routing_rule SET unit_id` to a unit of G, note the old value, set it back |
| AC-08 | EX-E holds a unit of East other than "Road service". Create W1, W2, W4 and request P, note both unit IDs, **then** move "Road surfacing", then delete. The request, both assignments and transfers that the screens do not offer are sent by hand |
| AC-09 | New district as above, wait a minute, read `unit`; add the same names again |
| AC-10 | Two profiles, both PL. Open B's dialog before A saves. For the second case, after B's refusal open B's delete dialog for the other department, rename it in A, confirm in B |
| AC-NFR-01 | General error: open the dialog, stop `catalog-service`, save |

### 7.2 Specialist passes (`risk.md` 4)
- **Accessibility, narrow:** the departments page and the two links (current page, title, focus after navigation); add, edit, delete dialogs; the refusal in the delete dialog; the "Added" notice announced; focus after delete and "already gone"; long names and category lists at 360 px, `uk` and `en`. Not sign-in, category page or the open 8a-1 remarks unless repeated worse.
- **Security:** none, unless the diff touches `access.ts`, gateway session or CSRF code, ID, CS or its own text cleaning.
- **Performance:** none.

## 8. Test data and environment

PostgreSQL, RabbitMQ, Redis, MinIO, Mailpit and the existing test variables. No new setting, role or stub. Unique `@example.test` addresses, no real personal data. Tests delete only what is in their own disposable database.

## 9. Gaps and SPEC-ISSUEs

**No point below changes behaviour.** All 12 criteria can be tested. Two wording items, to settle before the lock:

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| P-1 | Test conditions, AC-08 | The conditions of 8a-1 give EX-E "units of East"; AC-08 needs the East unit of "Road service" held by nobody | Add to the conditions: "EX-E holds no unit of 'Road service' at the start of AC-08." |
| P-2 | AC-08 | The panel and portal do not offer an inactive unit anew, so "tries to give the West unit to EX-E and the East unit to anybody" cannot be done on a screen | "… and, by API calls, tries to give the West unit to EX-E and the East unit to anybody …" |

Not automated: the effect of a rollback (spec 5.5); deletion beside an approval or role change in ID (known limit, OI-4, which leaves ADM-06 "no new staff" open for one request's time); deletion beside a submission under way; the upgrade with two versions side by side; the content of the help article beyond its headings and limits (read by the accessibility tester); a screen reader. AC-04(b) proves the outcome only, because a reactivating run and an addition take no common lock.

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 1 (AC-05) | AC-01d, AC-07a, NFR-01b and c |
| integration | 8 (AC-02, AC-03, AC-04, AC-07, AC-09, AC-10, AC-11, AC-NFR-01) | AC-01b, AC-05b, AC-06a, AC-08a |
| contract | 0 | pacts of 2.1 |
| api | 3 (AC-01, AC-06, AC-08) | AC-03d |
| e2e | 0 | none |
| acceptance-only | 0 | |
| **Total** | **12** | |

Acceptance check: `ui` 10, `automated` 2 (AC-04, AC-11). Parts that are `automated` inside `ui` criteria: CSRF (AC-01), simultaneous calls (AC-10). E2E budget: 0.
