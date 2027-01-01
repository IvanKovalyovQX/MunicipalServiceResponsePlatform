# Test plan: stage3-new-city-staff (slice 12b-2c)

Base: `main` at `3f3a99f`. Inputs: `spec.md`, `acceptance-criteria.md` (11, locked), `risk.md` (critical). Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Product code was being written while it was made: planned from the spec, so method and parameter names may differ.

Short paths: `IDS` = `services/identity-service`, `CAT` = `services/catalog-service`, `GEO` = `services/geo-service`, `SP` = `apps/service-portal/src`, `API` = `tests/api/src`. New titles start with `stage3-new-city-staff AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. New file and title names are proposals.

## 1. Layer map

Where a row names several layers, each proves a different behaviour.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Three requests approved into W, sign-in with 2FA | api | Account, email, audit, events and sign-in together | new `API/new-city-staff.spec.ts` | automated |
| AC-02 | Only a platform admin gives or changes roles in W | api; unit | Real roles and refusals; the table and its repeat are a rule | `new-city-staff.spec.ts`; new `IDS/src/application/staff-scope.spec.ts` | automated |
| AC-03 | The public form does not know W | api; unit | Real answers and no stored row; "never asks" needs a fake | `new-city-staff.spec.ts`; `staff-scope.spec.ts` | automated |
| AC-04 | Two reads open to `identity-service` only | api; contract; unit | Statuses need the stack; audience and `active` are statements | `gateway-bypass.spec.ts`, `new-city-staff.spec.ts`; pacts; `CAT` specs, `GEO` guard | automated |
| AC-05 | A move into W; N, D, foreign unit refused; no units yet | api; unit | The move returns complaints through events; the missing catalog needs a fake | `new-city-staff.spec.ts`; `staff-scope.spec.ts` | automated |
| AC-06 | A failed reading saves nothing and says "try again" | unit; storybook | Failures cannot be caused in the API stack | `IDS/src/infrastructure/geo-directory.spec.ts`, `staff-scope.spec.ts`; `SP` stories | automated |
| AC-07 | Second map, opening under a held row, roles stay and work | api; unit | Publication and routing are real; `active` is a statement | `new-city-staff.spec.ts`; `CAT` reader spec | automated |
| AC-08 | What staff of W and of D see | api; unit; contract | Lists and isolation are real; a failing mark needs a fake | `new-city-staff.spec.ts`; `geo-directory.spec.ts`; geo pact | automated |
| AC-09 | Forms, marks and states of the portal | storybook | Page behaviour with mocked answers | new `SP/waiting-city-forms.stories.tsx`, `waiting-city-names.stories.tsx` | automated |
| AC-10 | Texts, help, opening dialog | unit; storybook | Words are pure; the dialog is a page | `complaint-texts.spec.ts`, `scripts/help.spec.mjs`; `new-city.stories.tsx` | automated |
| AC-NFR-01 | axe, 360 and 1280 px, keyboard | storybook | They run there | parameters and asserts of the AC-09 stories | automated |

**Placement rules applied:** order of readings, failures, who may give a role, audience and marks in unit; shape between services in contract; access, stored state and cross-service paths in API; page behaviour in Storybook. Field refusals already proven for open cities are not repeated.

## 2. Tests below the API

Titles are after `stage3-new-city-staff`.

### Unit

The developer keeps the decision "may this approver give this role in this city" testable without a database (a function of `staff-scope.ts` or `domain/roles.ts` that takes the approver, the wanted role and "waiting"). There is no database fake for the use cases, and none is to be built.

| # | File | Title | Content |
|---|---|---|---|
| 1 | `IDS/src/infrastructure/geo-directory.spec.ts` | `AC-06 (the waiting list only) ADM-01 D-04: no usable answer is never an unknown or a waiting city` | Local HTTP server. 401, 404, 500, wrong shape, not JSON, cut connection, no answer (3 s, one case): `UPSTREAM_UNAVAILABLE`. 302 to a second server: failure, and **that server gets no request**. Token header sent and absent from the error text. Empty list and a list without the city: not waiting. A remembered name does not answer a decision |
| 2 | same | `AC-08 (the mark on screens only) ADM-01 D-04: marked when known, and never a failed view` | Waiting: `enabled: false`, `awaitsOpening: true`. Disabled: no mark. List fails: name, no mark, no error. Enabled cities only: the list is not asked. Several cities: one question; kept 5 minutes |
| 3 | new `IDS/src/application/staff-scope.spec.ts` | `AC-03 AC-05 AC-06 (the order of the readings) ADM-01 D-01: only a staff decision asks about waiting cities` | Fake `geo` and `catalog` with a call record. Public path (no approver), all four roles, a waiting city: `cityId` `INVALID`, waiting list never asked, also when it would fail. Public city: never asked, also when it would fail. Platform admin: public list first, then waiting. N, D, unknown: `cityId` `INVALID`. City opened between the two readings: one `cityId` refusal. Catalog without the city: controller and portal admin pass, executor with a unit ID gets `unitIds` `INVALID`. Role `PLATFORM_ADMIN` reads nothing new |
| 4 | same | `AC-06 (failures and time) ADM-01: every reading of one save ends within 4 seconds` | Each of the three readings rejects: `UPSTREAM_UNAVAILABLE`, never `cityId`. Readings that are each under 3 s but over 4 s together fail before 4.5 s. Real time with delayed local servers if the budget uses `AbortSignal.timeout`, which fake timers do not move |
| 5 | same, or `IDS/src/domain/approval-scope.spec.ts` | `AC-02 (the rule only) ROLE-02 STF-03 D-02: before the opening only a platform admin gives a role` | Approvers × roles × city states (open, waiting, disabled). Portal admin of a waiting city: 403 for every role and units, on approval (a made-up request row) and on role change. The same after opening: allowed for executor and controller. Portal admin of another city: 403 with no city read. Block, unblock, reset still pass `canManage` |
| 6 | `CAT/src/infrastructure/city-refusal.spec.ts` | `AC-04 AC-07 (audiences, statements with a fake client) D-04: identity reads the units of a waiting city` | The identity audience sees open, disabled, waiting; unknown stays unknown. `allUnits` for identity asks the units of a waiting city, for complaint, notification and no caller it answers `UNKNOWN_CITY` with no other query. The other four internal reads are as before |
| 7 | same folder, reader spec | `AC-04 AC-07 (the condition of active only) D-04 D-05` | Identity counts `active` with "published or waiting", plus district and department conditions; public `activeUnits`, `submissionRules` and the other callers keep the present text |
| 8 | `CAT/src/api/access.spec.ts` (or controller spec) | `AC-04 (the matched caller only) D-04` | The route passes `identity`, `complaint`, `notification` as matched; a missing match gets the default audience |
| 9 | `GEO/src/api/access.spec.ts` | `AC-04 (guard only) D-04: the catalog and identity read the waiting cities` | See section 5 |
| 10 | `SP/city-options.spec.ts`, `assignment.spec.ts`, `unit-options.spec.ts` | `AC-09 (choices only) ADM-01 D-01` | Offered: public, plus not enabled with `awaitsOpening` and `hasMap`; a public city is open whatever the admin list says; disabled only as the present value. A waiting city is not "disabled". Units of active districts as "{department}, {district}", own inactive ones kept |
| 11 | `packages/i18n/src/complaint-texts.spec.ts` | `AC-10 (texts only) NFR-01` | The eight rows of spec 4.10, both languages: four replace rows of 12b-2b, `portal.city.*` joins the exact group of 12a-2, the two `portal.field.*` rows are checked word for word |
| 12 | `scripts/help.spec.mjs` | `AC-10 (the help only) DOC-05: the articles of the third slice` | Every sentence of spec 4.11 in both languages at its place, the replaced ones gone; bold names are interface texts (`packages/ui/src/help/articles.spec.ts` stays as it is and must pass) |

### Contract

`api.yaml` 0.23.0 and `internal.yaml` 0.14.0; `check:generated`.

| Pact | Interaction | Provider state |
|---|---|---|
| `identity-service` to `geo-service` | New: `AC-04 AC-08 D-04: reads the waiting cities with its credential`, 200 with one city | the state of the catalog's interaction with this route |
| `identity-service` to `catalog-service` | New: `AC-04 D-04: the units of a waiting city are active`, 200. `active` is the literal `true`: a type matcher would let `false` pass | `the city is prepared and not open` |

The provider test of `geo-service` must send the token of the consumer under test, so it verifies one consumer at a time, as the catalog's does. The complaint pact "units of a prepared city are 404" stays unchanged.

### Storybook

Mocked answers, `uk` and `en`, axe and overflow at 360 and 1280 px, no `a11y` opt-out. A kit `SP/waiting-city-kit.ts` beside `disabled-city-kit.ts`: open, disabled, waiting with a map, waiting without. In `answers`, set `/admin/cities` before `/cities`: addresses are matched by their end.

| Story | Criteria | Asserts |
|---|---|---|
| `RoleByPlatformAdmin`, `ApprovalByPlatformAdmin` | AC-09 | Offered: open, waiting with map as "(not open yet)"; not without map; disabled only as present value. Units named, hidden district absent, second page read. Save and approve send the city and units |
| `UnitsNotReady` | AC-09, AC-NFR-01 | 404: `unitsNotReady`, "Try again" by keyboard, executor not savable with the reason tied to the button, controller savable; retry shows units |
| `UnitsUnknown` | AC-09 | Another failure: present `unitsUnknown` |
| `WaitingCitiesUnknown` | AC-09, AC-NFR-01 | Public cities and the present one offered, text and "Try again"; retry adds the waiting city |
| `RoleByPortalAdmin`, `ApprovalByPortalAdmin` | AC-09, AC-NFR-01 | `noRoleWaiting`, no request for units, Save and Approve unavailable, focusable and described by it; Reject and block work |
| `PortalAdminAfterOpening` | AC-09 | City on the public list and still marked: forms as in an open city |
| `FailedSave`, `FailedApproval` | AC-06 | 502: `problem.temporary`, chosen city, role and units stay |
| `AccessRequestOfGuest` | AC-09 | Public cities only, `/admin/cities` never asked; then, in the same session, the public list is not changed by a platform admin's form |
| `LongRole`, `LongApproval` | AC-NFR-01 | 80 characters, no sideways scrolling |
| names: `FirstPage`, `Accounts`, `Requests`, `CityFields`, `LongName` | AC-09, AC-NFR-01 | "(not open yet)" in header, cards, filter and statistics city fields; `disabled-city-names` proves "(disabled)" stays |
| `new-city.stories.tsx`, present opening story | AC-10 | Also: the dialog has `openText`, no figure, and no request beside those of today |

## 3. API tests

| File | Playwright project | Why there |
|---|---|---|
| new `API/new-city-staff.spec.ts`, `mode: 'serial'`, timeout 180 s | **new project `new-city-staff`, `dependencies: ['new-city-catalog']`**; add to `testIgnore` of `api`; `log-scan` depends on it instead | It runs map updates and holds a platform lock |

**Data, made by the file only.** N: added, no map. D: added, map published, enabled, a controller approved while open, disabled. W: added, map published (`firstEdition`), waited for `categories` 200. In `CITY_A`: an executor with a complaint in progress (`member`, `waiting`, `done` "take"), a controller, a portal admin, three pending requests, one resident. Move `newCity` and `publishMap` of `new-city-catalog.spec.ts` to `fixtures/new-city.ts`, and `holdCatalogRow` too if it is local there. Use `people.ts` (`requestAccess`, `pendingRequest`, `enrol`, `setFirstPassword`), `staff-work.ts`, `city-pages.ts`, `hidden-city.ts` (`inner`, `expectHidden`, `prepared`). `afterAll`: release locks, cancel left updates, disable own cities, block own accounts. Nothing else is deleted.

**Cached marks.** `identity-service` keeps names and marks for 5 minutes. A refused or accepted save for a city refreshes it, so D gets its refused save before D's controller reads the mark, and no test asserts that the mark is gone after the opening.

| # | Title (after `stage3-new-city-staff`) | What it holds |
|---|---|---|
| 1 | `AC-03 AC-04 ADM-01 STF-01: nobody outside the staff service learns of a city that waits` | Form without a session, four roles, W (executor with a real unit of W) and an unknown ID: pairs equal in status, `code` and field errors, `cityId` `INVALID`; no `access_request` row, no email. `expectHidden(W)`. Prepared list with the identity token has W, not N, not D. `units` of W for identity 200, every unit `active: true`; complaint and notification 404. D: `units` 200 all `active: false`, the other internal reads as before, not in the prepared list |
| 2 | `AC-01 STF-02 STF-03 ADM-01: requests of an open city are approved into the waiting one` | Before approval a sign-in is 401. Approve executor (one unit), controller, portal admin with W: 200, role, city, unit `ACTIVE`; approval email, one audit row and the events for each; each sets a password, signs in with 2FA |
| 3 | `AC-02 ROLE-02 STF-03 D-02: before the opening only a platform admin gives roles there` | PA-W: change CT to executor, change units of EX: 403 `FORBIDDEN`, account, audit and outbox unchanged. PA-W list holds only executors and controllers of W; block, unblock, reset of EX 200 (then `enrol` again). PA of `CITY_A` and CT: 403. **Repeat in the transaction:** a second platform admin of the test changes the units of EX while the test holds the advisory lock `platform-admins` in the identity database; once it waits, set that admin by SQL to portal admin of W, release: 403, nothing saved |
| 4 | `AC-05 STF-03 STF-06 D-03 D-07: a move into the city, and what cannot be saved` | Platform admin moves the executor of `CITY_A` to W: 200, poll until the complaint is open with no executor in `CITY_A`. N and D: 400 `cityId` `INVALID`. Executor of W with a unit of `CITY_A`: 400 `unitIds` `INVALID`. After each refusal the account and audit are unchanged |
| 5 | `AC-08 ADM-01 D-04 D-05: staff sign in and see nothing of other cities` | EX, CT, PA-W: `/staff/me` with `enabled: false`, `awaitsOpening: true`, unit names; D's controller: `enabled: false`, no `awaitsOpening`. Complaint lists and "Unrouted" empty, filters three empty lists, a complaint of `CITY_A` answers as an unknown ID. CT and PA-W statistics 200, zeros, `breakdown` null. Platform admin's account list: unit names of W |
| 6 | `AC-07 AC-02 ADM-04 ADM-06 D-05: roles outlast a second map and the opening` | EX gets units in both districts. Publish an edition without East, with a third district; poll the unit pages. East unit `INACTIVE`, EX keeps it, giving it to another person 400; a unit of the new district is given (200). Record roles and units. Hold the catalog row; enable; platform admin saves another new unit for EX: 200; release; poll public categories. Roles and units as recorded plus that change. PA-W changes the units of EX: 200. Resident sends a complaint for a house of the new district: assigned to that unit, EX takes it |

No fixed sleeps: every wait is `expect.poll`, also the one for the waiting lock (`pg_locks` or `pg_stat_activity`).

## 4. Harness and fixtures

No new setting, credential or stand-in: `GEO_IDENTITY_TOKEN` and `CATALOG_IDENTITY_TOKEN` are in `stack/env.ts`, and the Overpass stand-in is unchanged. `inner()` may take an extra token so that notification is asked too.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `API/gateway-bypass.spec.ts` | Identity token: 200 on `/internal/prepared-cities`; it leaves the list of refused | Every other refusal stays, also identity on the 8 admin operations |
| `API/fixtures/hidden-city.ts` | `units` with the identity token: 200 for the hidden city, 404 for unknown | The other four reads stay 404. Assert the status only: `new-city-catalog.spec.ts` uses it also after a district vanished |
| `API/playwright.config.ts` | One project | Additive |
| `GEO/src/api/access.spec.ts` | `preparedCities` admits `catalog` and `identity` | Exact list; all others still 401 |
| `GEO/test/contract/provider.spec.ts` | Token per consumer | A real credential per consumer |
| `IDS/test/contract/geo.consumer.spec.ts`, disabled city | The name of a city that is not enabled now asks the prepared list: add that interaction (empty list) to this test | Same asserts; without it the unexpected request fails the pact |
| `IDS/src/infrastructure/geo-directory.spec.ts` | The stub answers the prepared list; counts of questions are per address | "One question for several cities" stays exact for each list |
| `CAT/src/infrastructure/city-refusal.spec.ts` | `allUnits` takes the caller | Without identity the expectation is the present one |
| `complaint-texts.spec.ts` | Unit 11 | Approved table replaces approved table |
| `scripts/help.spec.mjs` | Apply spec 4.11 over the 12b-2b article and its sentences for `panel-first-steps`, `departments`, `map-update`, and over the 12a-2 last sentence of `staff-management` | Each old expectation is replaced by an approved one; none is removed |
| Fakes of `GeoDirectory`, `CatalogReader` (also in `test/integration`) | The new member only | Typecheck |

`disabled-city-*` stories and `disabled-city.spec.ts` stay unchanged and green. Any other red test is a finding, not an edit. The permission matrix is unchanged (no new endpoint, and its project has no waiting city); the cases of spec 4.3 are API 3.

## 6. Deliberate breaks

Each once by hand, seen red, reverted.

| AC / gap | Break | Must turn red |
|---|---|---|
| AC-03 / G-1 | The public path also asks the waiting list | unit 3; API 1 |
| AC-02 / G-2 | The portal admin of a waiting city is judged by `canManage` only | unit 5; API 3 |
| AC-02 / G-2 | No check inside the transaction | API 3 (held lock) |
| AC-04 / G-3 | Identity's `active` condition is used for every caller | unit 7; API 1 |
| AC-04 / G-3 | Every caller of `units` gets the identity audience | units 6, 8; complaint pact; API 1 |
| AC-04 / G-3 | Identity keeps the present `ACTIVE` | unit 7; catalog provider pact; API 1, 2 |
| AC-04 / G-4 | The waiting route also allows `complaint` | unit 9; bypass |
| AC-06 / G-4 | `redirect: 'error'` removed | unit 1 |
| AC-06 / G-5 | A failed waiting read counts as an empty list | units 1, 3 |
| AC-06 / G-5 | The common time budget is removed | unit 4 |
| AC-05 | Any unpublished city is accepted for a platform admin | unit 3; API 4; `disabled-city.spec.ts` |
| AC-07 | Units of vanished districts stay active for identity | unit 7; API 6 |
| AC-08 / G-10 | The mark is set for every city that is not enabled | unit 2; API 5 |
| AC-08 / G-5 | A failed prepared read fails `/staff/me` | unit 2 |
| AC-09 / G-8 | Waiting cities are put into the `['cities']` query | `AccessRequestOfGuest` |
| AC-09 / G-8 | `hasMap` is not checked; hidden districts are not dropped | unit 10; `RoleByPlatformAdmin` |
| AC-09 / G-10 | A waiting city reads "(disabled)" | unit 10; names stories |
| AC-NFR-01 | The reason is not tied to the unavailable button | `RoleByPortalAdmin` |
| Harness | The catalog row or the advisory lock is not held | API 6 or 3 fails on its own wait assert |

AC-10 is P3: no break required.

## 7. Risk gaps and what stays unproven

| Gap | Tests | Left without a test |
|---|---|---|
| G-1 blocker | unit 3; API 1 | A later public route that reuses the staff reading |
| G-2 blocker | unit 5; API 3 | The repeat on approval: no request for W can exist, so an approver demoted meanwhile is refused by the request's city first |
| G-3 blocker | units 6 to 8; pacts; API 1, 6 | A new caller of `units` added later; SQL of `active` is real only in API and pact |
| G-4 | units 1, 9; pacts; bypass | The token in real logs beyond `log-scan` |
| G-5 | units 1, 2, 4 | **A failed, slow or invalid reading against real services, and the 5 s of the gateway** |
| G-6 | pacts; API 2, 6 | **Update order against older services** (by reading and `ROLLBACK.md`) |
| G-7 | unit 3; API 6; stories | The real minute, a true opening between the two readings, the 5-minute lag of the mark |
| G-8 | unit 10; stories | none |
| G-9 | API 4, 5 | Cards and actions of the old city in a session already open |
| G-10 | units 2, 10, 11; stories | A disabled city read while the waiting list fails (no mark claim, unit only) |
| G-11 | present `staff-units.spec.ts` | **Going back**: the older version refusing changes and dropping nothing |
| G-12 | none | A stale mark from older code on a later disabled city: the spec adds no filter on status. Backlog |

Also unproven: true races, backup and restore (integration; `tools/backup` by reading), a real second city, the real Overpass server, a screen reader, the look pictures. The picture `help--staff-access` is in the look list and its article changes: it will be out of date and is not compared here.

## 8. Commands and regression scope

Mains power, `caffeinate -u -i -s`, `pnpm infra:up`, `pnpm dev` stopped before an API run. A, B and C can run together; D alone.

```bash
# A: no services
pnpm turbo run test:unit --filter=identity-service --filter=catalog-service --filter=geo-service \
  --filter=service-portal --filter=admin-panel --filter=@msrp/i18n --filter=@msrp/ui
node --test scripts/help.spec.mjs
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm lint && pnpm typecheck
# B
pnpm test:contract
# C
pnpm test:storybook
# D: affected files
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=new-city-staff --no-deps --workers=1 root.setup new-city-staff
pnpm --filter api-tests exec playwright test --project=setup --project=new-city-catalog --no-deps --workers=1 root.setup new-city-catalog
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup disabled-city
```

Before review (critical lane), once: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:storybook`, then `test:api` alone. A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Regression scope:** staff and access-request API files, permissions, `disabled-city`, `new-city-catalog`, bypass, log-scan; all service-portal stories; new-city and departments stories; all consumers of the `geo-service` and `catalog-service` pacts; help and help search of both portals.

**Specialist passes** (`risk.md` 2), by reading: security. Accessibility stays "no": no new control, form or dialog.

## 9. What the criteria ask that tests cannot fully prove

The criteria are locked; these are for the human. None needs a change before the build.

1. **AC-06 "nothing is saved, audited, mailed or published and the request stays pending"** for a failed reading: a unit test shows that the reading throws, and the code reads before the transaction. No allowed test shows the stored state after such a failure, because the API stack cannot make a reading fail.
2. **AC-02 "also an approval by PA-W":** no pending request can carry W, so only a unit test with a made-up row reaches it.
3. **AC-05 "without units ... the executor is refused with 400 `unitIds` `INVALID`":** holds when the request names a unit ID; with none the answer is `REQUIRED`. The tests send an ID. "While the catalog does not yet know W" is unit only, as the criterion allows.
4. **AC-NFR-01 "no state is told by colour alone":** axe does not check it; the stories assert the text of each state.

## 10. Counts

Local disposable stack only (`*_api` databases), Docker with `msrp-tippecanoe`, object storage, the Overpass stand-in.

- Primary layer per criterion (11): api 7 (AC-01 to 05, 07, 08), unit 2 (AC-06, 10), storybook 2 (AC-09, NFR-01); contract, integration, e2e, acceptance-only 0.
- New, about: 12 unit entries (1 new spec file for certain), 2 pact interactions, 6 API tests in 1 new file, 17 stories.
- Acceptance check: `ui` 0, `automated` 11 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
