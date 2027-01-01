# Test plan: stage3-new-city (slice 12b-2a)

Base `e155089`. Inputs: `spec.md`, `acceptance-criteria.md` (12, not locked when this was written), `risk.md` (critical). Layers: unit, contract, API, Storybook. **No integration, system, browser, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. No test may reach the public Overpass server.

Short paths: `GEO` = `services/geo-service/src`, `GW` = `services/api-gateway`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. New titles start with `stage3-new-city AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. File and title names marked "new" are proposals.

**Read section 8 before locking the criteria.** SPEC-ISSUE 1 makes a present test red as the spec is written.

## 1. Layer map

Where a row names several layers, each proves a different behaviour of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Only a platform admin with CSRF adds or changes a source | api; contract | Session, roles, credentials need the stack | `API/permissions/matrix.ts`, `API/gateway-bypass.spec.ts`, new `API/new-city.spec.ts`; `GW/src/app.spec.ts`, pacts | automated |
| AC-02 | The new city, its flags, lists and log | api; unit; contract | Stored rows and lists; the migration is text | `new-city.spec.ts`; `GEO/infrastructure/migrations.spec.ts`; pacts | automated |
| AC-03 | Input is checked, nothing typed is fetched | unit; api; contract | Link and bounds are pure; one call proves the answers | new `GEO/domain/city-source.spec.ts`, `GEO/api/city-requests.spec.ts`, `GEO/http-entry.spec.ts`; `new-city.spec.ts` | automated |
| AC-04 | Relation and names are never shared, also at once | unit; api | Lock order is statements; the race needs the database | new `GEO/infrastructure/postgres-city-store.spec.ts`; `new-city.spec.ts` | automated |
| AC-05 | When the source can change, and what goes with it | unit; api | Each state and `Clock` are pure; 409, 404 and the deleted update are real | `GEO/domain/city-change.spec.ts`, `application/city-admin.spec.ts`, store spec; new `API/new-city-map.spec.ts` | automated |
| AC-06 | First report, the tick, publication leaves it closed, two failures | unit; api; contract | `warningsOf`, name and failure order are pure; publication is real | `GEO/domain/map-report.spec.ts`, `map-import/{download,job}.spec.ts`, `application/map-update.spec.ts`; `new-city-map.spec.ts`; pacts | automated |
| AC-07 | No opening without a map, also during publication | api; unit | A held row is real; the order of the read is a statement | `new-city-map.spec.ts`; store and `city-change` specs. A present city with a map: `admin-cities.spec.ts` as it is | automated |
| AC-08 | Opening and the first complaint | api | Crosses geo, catalog and complaint services | `new-city-map.spec.ts` | automated |
| AC-09 | Panel: rows, add, edit, open, closed page | storybook | Page behaviour with mocked answers | new `AP/new-city.stories.tsx` | automated |
| AC-10 | Map update page for a city not open | storybook | Page behaviour | new `AP/map-first.stories.tsx` | automated |
| AC-11 | Help articles and bold names | unit | Articles are pure | `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |
| AC-NFR-01 | axe, 360 and 1280 px, keyboard, focus, notices | storybook | They run there | parameters and asserts of the AC-09 and AC-10 stories | automated |

**Placement rules applied:** rules, bounds and order of statements in unit; shape between services in contract; access, stored state, locks and the cross-service path in API; page behaviour in Storybook. Roles are proven by the matrix and bypass tests, not repeated. Each bad input value is tried in unit; the API sends the list of AC-03 once, as the criterion asks.

## 2. Seams the build must give

| Seam | Why |
|---|---|
| Source parsing is a pure function in `domain/` | AC-03 |
| `changeCity` gets `awaitsOpening`, `hasMap`, source and the derived update state as inputs | AC-05, AC-07 without a database |
| The city store takes a client, as the map update store does, so a fake records its statements | AC-04, AC-07, G-1 |
| Update state for the change is read with `stateOf` and the injected `Clock` | AC-05 expiry |
| The relation tags request goes through the same `fetch` and `wait` as the layers | AC-06, G-7 |
| Stand-in: answers `rel(<id>);out tags;` as a `tags` request, name set by the test, absent by default only if the test says so. `isHeld` holds layer requests only | AC-06; present request counts (section 5) |
| Panel texts of adding and opening in their own namespace (`admin.newCity`), of the first map in `admin.mapUpdate` | Exact-text checks of `packages/i18n` |

## 3. Titles and content

Titles are after `stage3-new-city `.

### Unit

| # | File | Title | Content |
|---|---|---|---|
| 1 | `domain/city-source.spec.ts` (new) | `AC-03 ADM-01: which boundary is accepted` | Table: number, `http`/`https`/none, `www.`, upper-case host, `/`, `?`, `#`, trimmed; 1, 999999999; refused: empty, 0, 1234567890, 201 characters, `abc`, way, node, other host, look-alike host, userinfo before `@`, `-1`, `1e3`; level 1, 11, 0, 12, `"10"`, 10.5, 1e12 |
| 2 | `api/city-requests.spec.ts` | `AC-03 ADM-01: every wrong field is named at once` | Create body: each missing field, name 1 and 81, `Mars/Base`, `de`, extra field, several together; change body with and without `source`, half a source |
| 3 | `domain/city-change.spec.ts` | `AC-05 ADM-01 (rule only): when a source changes` | Same source is no change (also in every blocked state); no map and no update, `CANCELLED`, `FAILED`, `EXPIRED`, `OUT_OF_DATE` allowed; `QUEUED`, `PREPARING`, `CONFIRMED`, `PUBLISHING`, `READY` give `mapUpdate`; with a map `source` (before `mapUpdate`); stale version first; reused relation; action `updated` |
| 4 | same | `AC-07 AC-08 ADM-01 (rule only): what opens a city` | Not open without a map: enable refused `enabled`, name and zone edit keep `awaitsOpening`; with a map: `opened`, `awaitsOpening` false; disable then enable: `disabled`, `enabled`; an enabled or disabled old city **without** a map can still be edited, and cannot be enabled from disabled |
| 5 | `application/city-admin.spec.ts` | `AC-02 AC-05 ADM-10 (use case only): one entry, in the unit of the change` | `created` with `old_value` null and source; source change stores old and new source and deletes the update in the same unit; without a record nothing is kept or deleted; each refusal writes nothing; expiry at 1 ms before and exactly at the limit |
| 6 | `infrastructure/postgres-city-store.spec.ts` (new) | `AC-04 AC-07 ADM-01 (statements only): the order of the locks and reads` | Create: `city-admin` before names and relations are read. Change: city `FOR UPDATE`, `city-admin`, then for a changed source `map-update` lock and update rows `FOR UPDATE`, **then** the update is read and deleted (G-1); "has a map" is a statement after the city lock; no changed source takes no `map-update` lock; other relations include disabled and not-open cities and leave out the city itself |
| 7 | `infrastructure/migrations.spec.ts` | `AC-02 (text only) ADM-01 NFR-07: 0006 drops one NOT NULL and adds the mark` | Exactly these statements: `DROP NOT NULL`, column `NOT NULL DEFAULT false`, the check; no `UPDATE`, `DELETE`, `INSERT`; journal `when` after `0005` |
| 8 | `domain/map-report.spec.ts` | `AC-06 ADM-01 (rules only): a first map always needs a look, and the name of the boundary` | `FIRST_MAP` exactly when `mapPublishedAt` is absent, alone for an all-new report; `name:uk`, `name:en`, `name`, one side filled from the other, none gives `null`; control and invisible direction characters as `normaliseName` and the spec say |
| 9 | `map-import/download.spec.ts` | `AC-06 ADM-01 (the name request only): one more question, with the same limits` | Asked once, first, `out tags`, only to the configured URL; a tags-only relation passes the source check; not among the saved files; 256 characters `SOURCE_INVALID`; redirect, error and size limit `SOURCE_UNAVAILABLE` or the present code; not in the answer gives `null`; no log line holds the name |
| 10 | `map-import/job.spec.ts` | `AC-06 ADM-01 D-07 (statements only): a report needs districts with something in them` | `NO_OBJECTS` rolls back; order `NO_DISTRICTS`, `DISTRICT_EMPTIED`, `NO_OBJECTS`; one empty district of two for a new city is `READY`; `sourceName` is in the saved report |
| 11 | `application/map-update.spec.ts` | `AC-06 ADM-01 (rule only): a first map is not confirmed without the tick` | `reviewed` absent and false 409, nothing saved; true accepted |
| 12 | `http-entry.spec.ts` | `AC-03 ADM-01 (imports only): the API cannot open what an admin typed` | The API entry does not reach `download.ts` or `overpass.ts` |
| 13 | `packages/i18n/src/complaint-texts.spec.ts` | `AC-09 AC-10 (texts only) ADM-01 NFR-01` | The panel has exactly the texts of spec 4.9, both languages |
| 14 | `scripts/help.spec.mjs` | `AC-11 DOC-05 (the help only)` | `new-city` equals spec 4.10; the three changes of `panel-first-steps` |
| 15 | `packages/ui/src/help/articles.spec.ts` | `AC-11 DOC-05: its names in bold are interface texts` | `new-city`; order, `see`, and the new bold names of first steps |

### Contract

`api.yaml` 0.22.0, additions only; `internal.yaml` unchanged; `check:generated`.

| Pact | Interactions (new) |
|---|---|
| `admin-panel` to `api-gateway` | add 201, 400 with fields, 409 `source.boundary` `REUSED`; list with a not-open city (`awaitsOpening`, `hasMap`, `source`); change with `source` 200; 409 `enabled`; 409 `mapUpdate`; report with `sourceName` (object and `null`) and `FIRST_MAP` |
| `api-gateway` to `geo-service` | `POST /admin/cities` 201 (body and assertion passed on), 409; `PUT` with `source` 200 |
| Providers and gateway | `GEO/../test/contract/provider.spec.ts`, `GW` provider spec and `app.spec.ts` (new route: staff session, forwarded body, `no-store`) |

### Storybook

Mocked answers, `uk` and `en`; the runner does axe and overflow at 360 and 1280. No `a11y` opt-out.

| Story (`new-city.stories.tsx`) | Asserts |
|---|---|
| `List` (the four kinds) | State text, exact buttons per row, no "Open" without a map and the reason in the row, no link on a city that is not open; state as text |
| `EmptyAdd` | "There are no cities yet.", "Add city" present |
| `Add` | Start values (`uk`, empty zone and level), labels and hints tied, body sent, `added` announced, list read again, focus back; keyboard only |
| `AddWrong`, `AddUsedName`, `AddUsedBoundary`, `AddUsedUnknown`, `AddBusy` | Each error at its field and tied, dialog stays, the other city is named or not |
| `AddDismissed` | Nothing sent, focus on "Add city" |
| `EditNoMap`, `EditWithMap` | Boundary and level only without a map, filled, `sourceHint`; with a map a line |
| `SourceFixed`, `SourceBusy` | The 409 texts |
| `Open`, `OpenDismissed` | Nothing sent before "Open city"; dialog named, `openText`; `opened`; focus on the heading after the button goes, on "Open" after cancel |
| `OpenRefusedNoMap`, `OpenBusy` | `noMapRefused` and a new read; busy text |
| `OpenAppears` | Opening the page reads the list again, so "Open" shows |
| `ClosedNewPage` | `closedNewTitle`, `closedNewText`, "All cities" |
| `LongNamesNew` | 360 px |

| Story (`map-first.stories.tsx`) | Asserts |
|---|---|
| `NewNoUpdate` | `sourceLine`, `notOpen`, `introNew` |
| `FirstReport`, `FirstReportNoName`, `FirstReportOldShape` | `sourceName`, `sourceNoName`, neither |
| `FirstDialog` | `publishTextNew`, `FIRST_MAP`, tick needed and error tied, no "stays disabled" line, body `reviewed: true`, focus |
| `NewPublishing`, `NewPublished`, `PublishedFirstOpen` | `publishingNew`; `publishedNew` and `next`, no "New districts"; `publishedFirst` |
| `NewNoDistricts`, `NewNoObjects`, `OpenCityNoObjects` | Reason with the hint only without a map |

A disabled city keeps its present texts: `map-publish.stories.tsx` `DialogDisabledCity` and `map-update.stories.tsx` `Disabled`, unchanged. Their fixtures have no `awaitsOpening`, which also covers an older service.

## 4. API tests

| File | Playwright project | Why there |
|---|---|---|
| `API/new-city.spec.ts` (AC-01 to AC-04) | `catalog-sync` (add to `CHANGE_CATALOG`) | Adds cities; starts no update |
| `API/new-city-map.spec.ts` (AC-05 to AC-08), `mode: 'serial'` | new project `new-city`, `dependencies: ['map-publish']`; `log-scan` then depends on it | One update runs on the platform, and a hold on `map_release` blocks every other insert, so nothing may run beside it |

**Helper** (new `fixtures/new-city.ts`, reusing `firstEdition`, `report`, `publish`): adds city N through the API with names `Місто <8 hex>` / `City <8 hex>` and a relation `randomInt(100_000_000, 1_000_000_000)` (the limit is 999999999; `mapCity()` draws larger numbers and cannot be reused for this), and tells the stand-in what to answer.

**Independence, as cities cannot be deleted:** every test makes its own names and relation; assertions look a city up by ID and never compare a whole city list; a city that was not opened is on no public list; `afterAll` cancels any update that is left and disables each opened city (also after a failure). `prepare:stack` drops the databases, so nothing piles up between runs. Local `*_api` databases only.

### `new-city.spec.ts` (fast, no map update)

| # | Title | Content |
|---|---|---|
| 1 | `AC-01 ADM-01 ROLE-02 D-04: only a platform admin adds a city or changes its source` | Guest, resident, executor, controller, portal admin: add and change refused 401 or 403; platform admin without CSRF 403; then the list has no city of that name, N is equal, no log row. Admin: 201 and 200 |
| 2 | `AC-02 ADM-01 ADM-10 D-02 D-09: an added city waits to be opened` | All facts of AC-02; seeded cities `awaitsOpening` false and enabled; `UPDATE city SET status = 'ACTIVE'` on N is refused by the database (G-3) |
| 3 | `AC-03 ADM-01 D-03: wrong input saves nothing and nothing typed is fetched` | The list of AC-03 plus `http://127.0.0.1:<stand-in>/relation/5`; each 400 names all fields; no city, no row; the stand-in has no request with that path, relation 5 or an accepted R; number form and `#map=` form 201 |
| 4 | `AC-04 ADM-01: no two cities share a boundary or a name` | 409 on add and change, another level too, also after N was opened and disabled (SQL: release row and status); two adds at once with one relation, then with one name: 201 and 409, one city |

### `new-city-map.spec.ts` (slow: four tests, two publications, no import command)

| # | Title | Content |
|---|---|---|
| 5 | `AC-05 AC-07 (before the first map) ADM-01 ADM-10 D-04: the source changes only between updates` | One city N. No update: source change 200. Stand-in held: preparing, change 409 `mapUpdate`, name change with the stored source 200, enable 409 `enabled`. Released, `READY`: the same. Then cancelled, expired (`finished_at` back by SQL), out of date (`data_version = 0`): each 200, version grows, update gone, earlier ID publish 404, no report on the page, one log row with both sources. **Held `map-update` advisory lock:** source change 503 within 4 s and nothing saved, name change 200 (G-1) |
| 6 | `AC-06 ADM-01 D-06 D-07: a city without districts or objects publishes nothing` | Stand-in with no districts: `FAILED` `NO_DISTRICTS`; districts only: `NO_OBJECTS`; no release, no boundary |
| 7 | `AC-06 AC-07 AC-05 ADM-01 D-05: the first map, and no opening while it is published` | Full data with name: `sourceName`, no `mapPublishedAt`, districts `NEW`, all added, warnings exactly `FIRST_MAP`; publish without tick 409, still `READY`; hold on `map_release` (as in `map-publish.spec.ts`), publish with `reviewed: true`, enable 503 within 4 s, no log row; `ROLLBACK` of the holder; `PUBLISHED`; still not open, absent from public list and search; source change 409 `source`, name change 200 |
| 8 | `AC-08 ADM-01 ADM-06 ADM-10 D-01: the opened city takes its first complaint` | Enable 200 with the current version; public list at once; `expect.poll` for units; resident submits on house 1: 201; the card shows the unit of the category's main department in that district, not unrouted; one `opened` row with source; disable: `awaitsOpening` false |

The hold is ended in `finally` and `afterEach`. No fixed sleeps; the stack syncs every second.

**Also:** matrix `op('POST /admin/cities', { any: PLATFORM_ONLY }, {}, 400)` (creates nothing). Bypass: new path in `GEO_ADMIN_PATHS`, both counts 7 to 8, which covers the direct calls of AC-01.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `GW/src/app.spec.ts` | In "no other way to change a city exists" the row `POST /admin/cities` leaves; it joins the session test of the cities | The route now exists (ADM-01). DELETE, PATCH, GET of one and `PUT /cities` stay 404; the new route gets the same session checks |
| `API/gateway-bypass.spec.ts` | 7 to 8, one path | Still exact counts |
| `API/permissions/matrix.ts` | One operation | Additive |
| `API/admin-cities.spec.ts` AC-02 | The two exact objects get `awaitsOpening: false`, `hasMap: true` | Still `toEqual`; stricter |
| `API/map-update.spec.ts` AC-02 | `asked + 1` becomes `asked + 2` (two places), with an added assert that the earlier one is `tags` | The name request is new (spec 4.4); last layer and cut-off asserts stay |
| `tools/overpass-double` | `tags` answer | Test tool; unknown queries stay 400 |
| `GEO/map-import/download.spec.ts` | Call counts of the panel download rise by one | Counts stay exact; the saved files are the same four. The command download does not change |
| `GEO/domain/map-report.spec.ts`, `application/map-update.spec.ts`, `api/map-update.controller.spec.ts`, provider spec | Reports of a city with a map get `mapPublishedAt`; new constructor and city fields | Spec 5.5; every present expectation stays |
| `GEO/domain/city-change.spec.ts`, `application/city-admin.spec.ts` | New inputs and `CityChange` members | Same expected results |
| `GEO/map-import/job.spec.ts` | Only if the new object check needs an answer from the fake | Same asserts |
| `packages/i18n/src/complaint-texts.spec.ts` | Rows of spec 4.9 join the map group; a new group for `admin.newCity`, excluded from the group of the remaining admin texts; `noCities` takes the replaced row | Texts stay an exact set, now against two approved tables |
| `scripts/help.spec.mjs` (`stage1-help-admin AC-06`, `stage3-map-prepare AC-10`) | The approved texts get the three changes of spec 4.10; `see` pattern becomes `staff-management, new-city, map-update, ` | Same sentence-by-sentence comparison |
| `packages/ui/src/help/articles.spec.ts` | 14 articles, `see` of `map-update` and first steps, bold names **Add city**, **Not open yet**, **Open** | Still exact lists and sets |
| `AP/help-pages.stories.tsx`, `apps/service-portal/src/help-pages.stories.tsx` | `new-city` in the platform admin's article list | Still the exact list |
| `AP` story kits (`cities-story-kit.tsx`, map kit), `AP/api.ts` fakes | `createCity`, new fields | Present stories keep their asserts |
| `tests/api/playwright.config.ts` | One file in `CHANGE_CATALOG`, project `new-city`, `log-scan` after it | Logs of the new scenarios are scanned |

Any other red test is a finding, not an edit. No change expected in backup, connections, env files, perf lists or `map-publish.spec.ts`.

## 6. Build order

| Step | Work | Check before the next |
|---|---|---|
| 1 | `packages/contracts`: `api.yaml`, types | contracts unit, `check:generated` |
| 2 | `GEO` domain: source, city change, `FIRST_MAP`, name, `NO_OBJECTS` (units red first) | geo unit |
| 3 | Migration `0006`, store with lock order, create and change, controller | geo unit |
| 4 | Tags request, stand-in, job | geo unit, `http-entry` |
| 5 | Gateway route, pacts | `pnpm test:contract` |
| 6 | Texts and help | i18n unit, help specs |
| 7 | Panel: stories red, then pages (one owner) | Storybook |
| 8 | API: `new-city.spec.ts`, then `new-city-map.spec.ts` one test at a time | section 7 |
| 9 | Documents of spec 9; full gate once | section 7 |

Steps 2, 4 and 6 can go in parallel after 1.

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm infra:up` once, `pnpm dev` stopped before an API run. Never two API runs or two Storybook builds at once.

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm turbo run test:unit --filter=geo-service --filter=api-gateway --filter=@msrp/i18n \
  --filter=admin-panel --filter=service-portal --filter=@msrp/ui --filter=api-tests
node --test scripts/help.spec.mjs
pnpm test:contract
pnpm test:storybook cities          # then: map, help
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup new-city.spec admin-cities map-update
pnpm --filter api-tests exec playwright test --project=setup --project=new-city --no-deps --workers=1 root.setup new-city-map
```

Before review (critical lane), once, `pnpm test:api` alone:

```bash
pnpm lint && pnpm typecheck
pnpm test:unit
pnpm test:contract
pnpm test:storybook
pnpm test:api
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI. The committed picture of `admin-cities--several` will be out of date after the new button; updating it needs a look run, which is not allowed now.

**Deliberate breaks** (each once by hand, seen red, reverted):

| AC / gap | Break | Must turn red |
|---|---|---|
| AC-01 | The new route allows a portal admin | matrix; API 1 |
| AC-02 | The new city is listed as published, or `awaits_opening` is false | API 2 |
| AC-03 | The host is matched with `endsWith('openstreetmap.org')` | unit 1 |
| AC-03 | The first wrong field ends the check | unit 2; API 3 |
| AC-04 | Relations are read before `city-admin` | unit 6 |
| AC-04 | Only enabled cities are compared | unit 6; API 4 |
| AC-05 / G-1 | The change does not take the `map-update` lock | unit 6; API 5 |
| G-1 | The state is read before that lock | unit 6 |
| AC-05 / G-2 | The stored update is not deleted | unit 5; API 5 |
| AC-06 | `warningsOf` without `FIRST_MAP` | units 8, 11; API 7 |
| AC-06 / G-8 | The `NO_OBJECTS` check is removed | unit 10; API 6 |
| AC-07 | Opening does not look for a map | unit 4; API 5 |
| AC-07 | "Has a map" is joined into the locking statement | unit 6 |
| G-3 | `save` writes `awaits_opening` false on every edit | unit 4 |
| AC-08 | Opening leaves `awaits_opening` true | API 8 (the database refuses) |
| AC-09 | "Open" sends at once | story `Open` |
| AC-10 | The dialog keeps "stays disabled" for a city not open | story `FirstDialog` |
| AC-11 | One bold name is changed | `articles.spec` |
| AC-NFR-01 | Level error not tied to its field | story `AddWrong` |
| G-7 | The name is taken without cleaning | unit 8 |
| Harness | The hold on `map_release` is not taken | API 7 fails at the wait, not passes |

**Regression scope:** `admin-cities`, `map-update`, `map-publish`, `disabled-city`, `catalog-sync`, matrix, bypass and log-scan API tests; the import command and seed (`publish.ts` inserts cities); all admin-panel stories; help of both portals.

**Specialist passes** (`risk.md` 2), by reading code and tests: security, accessibility.

## 8. SPEC-ISSUES

Nothing is locked yet.

1. **Blocker, spec 4.9 `noMapRefused` (used by AC-09).** The English text "The city has no published map yet." matches `/no published map/`, which the present test `stage3-city-language AC-05 (texts only): nothing says any more that a city has no map yet` (`packages/i18n/src/complaint-texts.spec.ts`) forbids in every interface text. AC-09 cannot pass beside it without narrowing that test. Proposed en: "The map of this city is not published yet." (Ukrainian stays.)
2. **Major, criteria miss `risk.md` G-1 and G-2 in part.** No criterion says what happens when a source change and a start meet. The plan tests it (unit 6, API 5), but it can be dropped without breaking a criterion. Proposed addition to AC-05: "a source change takes the lock of a start and looks at the update after it, so no report of the old source is ever stored or shown".
3. **Minor, AC-03.** "Neither the stand-in nor any other address receives a request" cannot be proven for any address. Proven: the stand-in gets none, also when the typed link points at it, and the API process does not reach the download code. Proposed: "the server sends no request to a typed address or to the map source during these calls".

## 9. Risk gaps and what stays unproven

| Gap | Severity | Test | Left without a test |
|---|---|---|---|
| G-1 | blocker | unit 6, API 5 | A true simultaneous start and change; order is proven, not a race |
| G-2 | blocker | units 3, 5; API 5 | Staged rows stay, as the spec allows (it differs from the risk note) |
| G-3 | major | units 4, 7; API 2, 5 | Backfill on a copy of real data |
| G-4 | major | units 4, 6; API 5, 7 | An older, not reloaded panel |
| G-5 | major | `openText` story; help | **The window itself**: nothing submits before the catalog has read the city, or opens the complaint page before `complaint-service` has. Accepted behaviour, unchanged code |
| G-6 | major | units 1, 2, 3; API 3, 4 | none |
| G-7 | major | units 8, 9; API 7 | The real Overpass answer to `out tags` |
| G-8 | major | units 8, 10, 11; API 6, 7 | none |
| G-9 | major | unit 7 (text only) | **Update order, going back, older code on the new schema, migration on real data** |

Also unproven: a real second city (size, time, district level); a screen reader; backup and restore of a city without a map (G-10; integration tests are not run); first publication without the tiles bucket (G-11); a second city made by the import command (G-12, open item H-2); the look pictures.

## 10. Data, environment, counts

Local disposable stack only, Docker with `msrp-tippecanoe`, object storage, the Overpass stand-in. No new setting, role, flag or secret. Synthetic data; no credentials in code.

- Primary layer per criterion (12): api 6 (AC-01, 02, 04, 05, 07, 08), unit 3 (AC-03, 06, 11), storybook 3 (AC-09, 10, NFR-01); contract, integration, e2e, acceptance-only 0.
- New, about: 15 unit titles (3 new spec files); 10 new pact interactions; 8 API tests in 2 new files plus 1 matrix row and 1 bypass path; 35 stories in 2 new files.
- Changed present tests: the rows of section 5.
- Acceptance check: `ui` 0, `automated` 12 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
