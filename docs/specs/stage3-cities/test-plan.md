# Test plan: stage3-cities (slice 12a-1)

Base `3c617f4`. Inputs: `spec.md`, `acceptance-criteria.md` (12, not locked yet), `risk.md`. Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`: helpers only stay type-correct), no browser journey, no `test:look`, no browser tester, no CI. E2E budget 0. No suite was run for this plan.

Short paths: `GEO` = `services/geo-service`, `GW` = `services/api-gateway`, `AP` = `apps/admin-panel`, `API` = `tests/api/src`, `CT` = `packages/contracts`, `BK` = `tools/backup`, `OSM` = `tools/osm-import`. `ci.spec` = the new `API/admin-cities.spec.ts`. New titles start with `stage3-cities AC-NN` and the requirement IDs. File names under "new" are proposals that follow the present structure.

## 1. Layer map

Where a row names two layers, they prove different behaviours of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Who may read and change; public reads stay open (access at the public and service address; guard rules) | api; unit, contract for the guard | Session, CSRF, gateway, assertion and direct calls need the stack; a wrong role at `GEO` itself needs a signed assertion | `ci.spec`; `API/permissions/matrix.ts`; `API/gateway-bypass.spec.ts`; new `GEO/src/api/access.spec.ts`; `GEO/test/contract/provider.spec.ts` | automated |
| AC-02 | The list with disabled cities (data; page) | api; storybook; contract for the shape | Real list; page behaviour | `ci.spec`; `AP/src/cities.stories.tsx`; pacts of section 2 | automated |
| AC-03 | Names: cleaned, refused, unique (server; dialog) | api; unit for the name rules; storybook | Uniqueness needs the real table | `ci.spec`; new `GEO/src/domain/city-texts.spec.ts`; new `AP/src/city-dialogs.stories.tsx` | automated |
| AC-04 | Time zone accepted and refused; complaint keeps its zone and `dueAt`; offered list | api; unit; storybook | Stored zone and `dueAt` live in three services | `ci.spec`; new `CT/src/time-zones.spec.ts`, `GEO/src/domain/city-change.spec.ts`; `city-dialogs.stories.tsx` | automated |
| AC-05 | Disable and enable, effect on residents | api | Effect crosses `GEO`, `catalog-service`, `complaint-service` | `ci.spec` | automated |
| AC-06 | Confirmations and messages | storybook | Page behaviour | `city-dialogs.stories.tsx` | automated |
| AC-07 | Six pages of a city that is not given | storybook | Page behaviour | new `AP/src/missing-city.stories.tsx` | automated |
| AC-08 | Version conflict and unchanged save; time limits and 503; panel reaction | api; unit; storybook | Three behaviours. See section 8 for the 4 seconds | `ci.spec`; `city-change.spec.ts`; new `GEO/src/infrastructure/admin-database.spec.ts`; `city-dialogs.stories.tsx` | automated |
| AC-09 | Audit rows; table refuses changes; one unit of work | api; unit | The trigger works only in the database; the clock and the fake store are unit matters | `ci.spec`; new `GEO/src/application/city-admin.spec.ts` | automated |
| AC-10 | Migration, demanded triggers, import statement | unit | Pure rules and texts; a real restore or import is not allowed | new `GEO/src/infrastructure/migrations.spec.ts`; `BK/src/domain/databases.spec.ts`; new `BK/src/prove.spec.ts`; new `OSM/src/publish.spec.ts` | automated |
| AC-11 | Help article | unit; storybook for the header | Files and article list | `scripts/help.spec.mjs`; `packages/ui/src/help/articles.spec.ts`; `cities.stories.tsx` | automated |
| AC-NFR-01 | 360 and 1280 px, axe, keyboard, both languages | storybook | axe, widths and focus run there | parameters on the three story files | automated |

**Placement rules applied:** rules and mappings in unit; API shape between consumer and provider in contract; access, uniqueness, stored state and effects across services in API; page behaviour in Storybook. No check is planned twice.

## 2. Unit and contract

**Unit.**

| Where | What |
|---|---|
| new `CT/src/time-zones.ts` and `.spec.ts` (export `./time-zones`) | `Europe/Kyiv` present, `Europe/Kiev` absent, no duplicate (a newer ICU may list both), every name `Area/...` and accepted by `Intl.DateTimeFormat`. Input is a stand-in list too, so the result does not depend on the Node of the machine |
| new `GEO/src/domain/city-texts.spec.ts` | AC-03: cleaning; 1, 2, 80, 81 characters counted as code points; control character; invisible characters; empty; reuse ignoring case and NFC; unchanged language not checked (O-12) |
| new `GEO/src/domain/city-change.spec.ts` | Order: stale, zone, names, same, set. Stored `Europe/Kiev` passes, a new one does not; `UTC`, `Etc/GMT+2`, `+02:00`, `EST`, `europe/kyiv`, `Mars/Base`, empty; action `updated`, `disabled`, `enabled` |
| new `GEO/src/application/city-admin.spec.ts` | AC-09: stand-in store and set clock. One record inside the unit of work for a saved change; none for same, stale, invalid, unknown; record carries `entityType`, `entityId`, `cityId`, actor, time, old and new value |
| new `GEO/src/infrastructure/admin-database.spec.ts` | AC-08: with a stand-in client, the pool settings (2, 1 s) and the three time limits are issued; city row lock, then advisory lock; `55P03`, `57014`, `25P04`, lost and failed connection become 503; another error stays 500 |
| new `GEO/src/api/access.spec.ts` | AC-01: no rule is refused; open routes pass; no token, wrong token, no assertion, other audience, expired: 401; other staff roles: 403. Also that each route of the two public controllers and the health controller declares itself open |
| new `GEO/src/api/city-requests.spec.ts` | Missing, extra and mistyped fields: `REQUIRED` or `INVALID` per spec 5.2 |
| new `GEO/src/infrastructure/migrations.spec.ts` | `when` rises strictly; every `.sql` has an entry; `0002_city_admin.sql` adds `version` with default 1, the table, the function and a trigger on `UPDATE OR DELETE OR TRUNCATE`; no `UPDATE`, `DELETE`, `DROP` of data |
| `BK/src/domain/databases.spec.ts` | AC-10: a set without the `geo` migration of `createdAt` `"1798243200000"` is asked for four triggers, with it for five; the number equals the journal |
| new `BK/src/prove.spec.ts` | AC-10: stand-in container: a missing or switched-off trigger is a problem. Needs the append-only proof to be exported from `prove.ts` |
| new `OSM/src/publish.spec.ts` | AC-10: stand-in client records the statements of `mergeCity`; the city conflict sets only `boundary` |
| `GEO/src/settings.spec.ts`, `GW/src/app.spec.ts` | Extended for the new option and upstream; the gateway forwards only `GET` and `PUT` of the two listed routes and refuses a non-UUID ID |
| `scripts/connections.spec.mjs` | Pool row `openAdminPool`, 1, 2; sum 122 |
| `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | AC-11 (section 5) |
| `packages/i18n/src/complaint-texts.spec.ts` | Entry for `admin.cityEdit` against spec 4.5 (21 rows) |

**Contract** (6 new interactions).

| Pact | New |
|---|---|
| `AP/test/contract/consumer.spec.ts`, verified by `GW/test/contract/provider.spec.ts` | list, `PUT` 200, `PUT` 409 `VERSION_CONFLICT` |
| `GW/test/contract/consumer.spec.ts`, verified by `GEO/test/contract/provider.spec.ts` | the same three |

- `GEO` provider: guard on; a request filter adds the test gateway token and a signed assertion, as `catalog-service` does; a stand-in admin store with one state for the 409. The present public interactions of all five consumers must pass with the guard on.
- `GW` provider: `geoAnswer` needs a branch for `/admin/cities` **before** `endsWith('/cities')`, which would answer the public list; the geo stub needs `send`.

## 3. Storybook

Each story is played in `uk` and `en`; the runner takes axe A and AA and overflow at 360 and 1280.

| File | Stories |
|---|---|
| `AP/src/cities.stories.tsx` (rewritten) | `Several` (order by language, state texts, zone, button names, only the enabled name is a link, 44 px), `Loading`, `Failed`, `None`, `LongNames`, `Keyboard`; header help link kept |
| new `AP/src/city-dialogs.stories.tsx` | Edit: each field error at its field, reused name, typed values kept, sent body; disable with and without the last-city warning, cancel sends nothing; enable at once; name change at once; zone confirmation, cancel and confirm; zone list for a Kyiv and a Kiev city; 409 version, 404, 503, 500 in the dialog and for "Enable"; busy; focus; long names in every window |
| new `AP/src/missing-city.stories.tsx` | Through `WholePanel`: disabled, not ready (public list lacks it, and catalog answers 404), unknown, loading, failed with retry; each walks the six addresses |

- Fixtures: `story-kit.tsx` gets admin cities and a `listAdminCities` mock in `answerAs`.
- `longName` (80 characters, no spaces) is used for both names.
- Parameters on new stories: `header` (dialogs also `window`), `forced`, `windows: SIZES`, `focusAt: [[360, 800], [1280, 800]]` on `Keyboard` and the long-name dialogs.
- **Focus.** Assert it after Cancel, after Escape, and after a save that replaces "Disable" with "Enable" (to the heading).

## 4. API tests

**Project.** `ci.spec` goes into `CHANGE_CATALOG` of `tests/api/playwright.config.ts`, so into `catalog-sync`, after `api`. It moves no clock and stops no service.

**Data: own cities only.** Every city that a test changes, disables or renames is made by `ownCity()` and closed in `afterAll`. A seeded city is never changed. The seeded `CITY_A` appears only in calls that must be refused (matrix with `{}`, gateway bypass) and in reads.

**The rule of unique names.** `API/fixtures/own-city.ts` inserts every own city by SQL as "Власне місто" / "Own City", so many cities share one name. This does not break the rule (D-08) because it is checked in the write, only for a language whose name changes (O-12), and no unique index exists. So:

- a change of zone or state of an own city keeps its name and passes;
- every new name carries a run marker (`randomUUID().slice(0, 8)`), so it collides only when a test means it to;
- an index added by the build would break the fixture on the second city: that would be a defect against spec 5.4;
- the 2-character boundary of AC-03 cannot carry a marker: use two random letters, and rename the city to a marked name afterwards. The 80-character name is the marker padded to 80.

**City B** of AC-02 and AC-03: a second own city, renamed through the API to "Бета `<marker>`" / "Beta `<marker>`", then disabled. AC-03 sends "beta `<marker>`" for A.

**Helpers** (extend `own-city.ts`): read `geo_audit_log` rows of one city; try `UPDATE`, `DELETE`, `TRUNCATE` inside a transaction that is rolled back. `ownCity('Europe/Kiev')` gives the city of AC-04 as it is.

**Actors.** `Visitor.open('adminPanel')`, `signedInResident`, `member(...)` of city A for the three staff roles, `rootVisitor('adminPanel')`; the actor ID of AC-09 from `/staff/me`. Direct calls go to `PORTS.geo` with the `send` of `gateway-bypass.spec.ts`.

**Synchronisation.** After `ownCity()`, `expect.poll(() => unitCount(id))` = 10. Effects of disable and enable: assert at once what the criterion says is at once, poll the rest. No fixed waits. The list is read with `listAll` (other files add cities). Answers go through `expectSchema`.

| Test | Content |
|---|---|
| AC-01 | All actors, CSRF, unknown ID, direct calls (no token; own token without assertion; own token with invented one), public reads and both health checks on `GEO` without credentials, city unchanged |
| AC-02 | Both cities with all five fields |
| AC-03 | Cleaned name visible in both reads; five refusals; 2 and 80 |
| AC-04 | Zone change, both reads; author `timeZone` and staff `dueAt` unchanged; eight refused values; name change of the Kiev city |
| AC-05 | Disable, four effects; enable; same unit IDs; new complaint accepted |
| AC-08 | Two sessions, two stale bodies, unchanged body with the present version |
| AC-09 | Four rows with all columns; three silent requests; the three statements refused |

Supporting, not required by a criterion: two own cities renamed to one marked name at once, one 200 and one 409. It shows nothing about the lock when the two do not overlap.

**Present suites.** `matrix.ts`: `GET /admin/cities` (200) and `PUT /admin/cities/{cityId}` (`{}`, 400), `PLATFORM_ONLY`. `permissions.spec.ts`: a label line for `/admin/cities` without a further segment, before the general `/admin/` line. `gateway-bypass.spec.ts`: a list `GEO_ADMIN_PATHS`, excluded from the identity test (it would answer 404, not 401) and checked against `GEO`. `log-scan.spec.ts`: `GEO_GATEWAY_TOKEN` among the secrets. `stack/env.ts`: the token.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `AP/src/cities.stories.tsx` | Block of links becomes the standard list | Spec O-8 replaces that part of `stage1-look-admin` AC-03; link height and states stay |
| Stories of the six city pages, `city-tabs.stories.tsx`, `story-kit.tsx` | Admin list mock; "unknown city" now comes from the admin list | Same result asserted |
| `scripts/help.spec.mjs` `stage1-help-admin AC-06` | Expected text gets the new introduction, "Choose a city" sentence and section, written out in the test | Still an exact comparison |
| `articles.spec.ts` | Bold names of first steps, only if the new section adds some | List of articles unchanged |
| `complaint-texts.spec.ts` | `cityEdit: {}` in the `admin-categories` entry; the new entry splits the cell "A / B" of the state row | Every text is still compared |
| `connections.spec.mjs` | 122 | O-6 |
| `GEO/test/integration/harness.ts`, `BK/test/support/system-env.ts` | New option and token. **Type-checked only, never run** | Helpers of unrun tests |

Any other red test is a finding, not an edit.

## 6. Order of the build

1. `CT`: `api.yaml` 0.17.0, generated types, time zone list and its test.
2. `GEO/src/domain` tests, then rules.
3. Use case and its test; migration, journal and `migrations.spec`; admin database, store.
4. Guard and request reader with tests; controller; `GEO_GATEWAY_TOKEN` in `.env.example`, `tests/api/stack/env.ts` and `system-env.ts`; `connections.spec`.
5. Contract `GW` to `GEO` and its provider verification.
6. `GW` upstream, routes, assertion; pacts of the panel; `GW` provider.
7. API tests and the present suites of section 4.
8. `AP` with stories; i18n texts and their test. `EntryList` must be able to render a linked name, and the state needs the texts of spec 4.5 ("Увімкнене", not `admin.enabled`).
9. `BK` and `OSM` tests; help and its tests; the documents of spec 5.8.

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before any API run, `pnpm infra:up` once before contract and API. Never two API runs at the same time.

While building, narrowest first:

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm --filter geo-service test:unit && pnpm --filter api-gateway test:unit
pnpm --filter backup test:unit && pnpm --filter osm-import test:unit
pnpm --filter @msrp/i18n test:unit && pnpm --filter @msrp/ui test:unit && pnpm --filter admin-panel test:unit
node --test scripts/*.spec.mjs
pnpm test:contract
pnpm test:storybook cities        # also: city-dialogs, missing-city, city-tabs, help
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup admin-cities
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=api --no-deps root.setup gateway-bypass permissions cookies-csrf map search objects
```

Before the review (the change is critical: permissions and a migration), once, in full:

```bash
pnpm lint && pnpm typecheck && pnpm test:unit
pnpm test:contract      # may run beside test:storybook
pnpm test:storybook
pnpm test:api           # alone
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Deliberate breaks** (P1, each once by hand, seen red, reverted): AC-01: an admin route declared open; a public route left undeclared. AC-05: the store does not write `status`; the public list ignores it. AC-10: the fifth trigger always demanded; the import statement also sets `name`.

**Regression scope:** public geo reads and their five consumers, map and search API tests, complaint submission, catalog synchronisation, permission matrix, bypass, CSRF, help, i18n texts, pool sum, backup unit tests.

**Specialist passes** (`risk.md` section 2), by reading code and tests only, no attack run, browser or load run. Security: guard before any read, default refusal, role and audience, explicit gateway routes and ID parsing, CSRF, no unknown body field, parameterised SQL, no status or version in public answers, token and key settings, log content. Accessibility: labels, errors tied to fields, focus into and out of dialogs, state as text, long names at 360 px, no axe opt-out in the stories.

## 8. Cannot be proven as written, and what stays unproven

**Clauses that the named layer cannot prove** (criteria not edited):

1. **AC-08, "ends within 4 seconds and saves nothing".** The named layer is unit, with a stand-in client. It shows that the limits are sent and that the errors become 503, not how long a transaction lasts or what the database keeps. Not proven by this plan. An API test could hold a lock on the row of an own city and see 503 and no change; it would show the lock limit only, not the 4 seconds in the worst case. It is not planned: the owner decides whether to add it or to reword the clause.
2. **AC-09, "if recording fails, nothing is saved".** A stand-in store shows that save and record are asked for in one unit of work. The rollback in PostgreSQL is not proven by any allowed test without damaging the shared test database; read the adapter in review.
3. **AC-05, "within 2 minutes".** The test stack synchronises every second. The API test proves the effects, not the bound under the default of 60 seconds.
4. **AC-NFR-01, "the time zone list works by keyboard".** The stories send synthetic key events, which do not move the choice of a native select. Shown: a native `select`, reached by Tab, with visible focus. Choosing by arrow keys is browser behaviour and is not shown.
5. **AC-10, "a missing or switched-off one is a problem".** Provable in unit only with the small export named in section 2; the query of `pg_trigger` itself runs against a stand-in.

**Wording to check:**

- AC-04: "holds `Europe/Kyiv` and not `Europe/Kiev`, and always the present value" conflicts for a city stored as `Europe/Kiev`. Read as spec 4.3: the shared list never holds `Kiev`; a city that has it gets it added.
- AC-03 with "Test conditions": a name of exactly 2 characters cannot carry a run marker (section 4).

**Also unproven:** all of spec 7.2; the panel as a whole in a real browser; speech of a screen reader and 200% zoom; that PostgreSQL and each resident's browser know every listed zone; a lost database connection not stopping the process; the deployed token and key.

## 9. Test data and environment

Local test stack only (`*_api` databases). New setting `GEO_GATEWAY_TOKEN`; `GEO` also needs `ASSERTION_PUBLIC_KEY`. Run `pnpm infra:up` so that `.env` gets the token. Audit rows of own cities stay, as they cannot be deleted; `prepare:stack` recreates the databases. No credentials in code.

## 10. Counts

- Primary layer per criterion (12): api 7 (AC-01 to AC-05, AC-08, AC-09), storybook 3 (AC-06, AC-07, AC-NFR-01), unit 2 (AC-10, AC-11); contract, e2e, acceptance-only and integration 0.
- Acceptance check: `ui` 0, `automated` 12.
- New: 7 API tests, 6 contract interactions, 2 new story files and 1 rewritten.
- **E2E budget: 0.** Nothing for the Playwright agents.
