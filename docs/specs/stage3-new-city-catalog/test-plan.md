# Test plan: stage3-new-city-catalog (slice 12b-2b)

Base: the working tree with 12b-2a. Inputs: `spec.md`, `acceptance-criteria.md` (12, locked), `risk.md` (critical). Layers: unit, contract, API, Storybook. **No integration, system, browser, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. Product code was being written while it was made: names taken from it may have moved.

Short paths: `GEO` = `services/geo-service/src`, `CAT` = `services/catalog-service/src`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. New titles start with `stage3-new-city-catalog AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. New file and title names are proposals.

## 1. Layer map

Where a row names several layers, each proves a different behaviour.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | One credential opens the list of prepared cities | api; contract; unit | Statuses and content need the stack; settings are pure | `API/gateway-bypass.spec.ts`, new `API/new-city-catalog.spec.ts`; geo pact; settings, guard, `env-file` specs | automated |
| AC-02 | A prepared city has its catalog and pages, no map has none | api; unit | Rows through the admin reads; migration and transaction are statements | `new-city-catalog.spec.ts`; `CAT/infrastructure/migrations.spec.ts`, new `postgres-catalog-writer.spec.ts` | automated |
| AC-03 | Every change, its log row, its refusals and roles | api | Session, roles, CSRF, log and six stores together | `new-city-catalog.spec.ts` | automated |
| AC-04 | Nine reads answer 404, not in lists, no role | api; unit; contract | Real answers; the table of audiences is pure | `new-city-catalog.spec.ts`; new `CAT/infrastructure/city-refusal.spec.ts`; consumer pacts | automated |
| AC-05 | No complaint before the catalog counts the city open | api; unit | A held row is real; one transaction is statements | `new-city-catalog.spec.ts`; writer and refusal specs | automated |
| AC-06 | Opening keeps every change, nothing comes back | api | Crosses geo, catalog and complaint services | `new-city-catalog.spec.ts` | automated |
| AC-07 | Opened then disabled: pages closed, other reads as before | api; unit | Real states; "disabled between two runs" only with fakes | `new-city-catalog.spec.ts`; new `CAT/application/synchronise.spec.ts` | automated |
| AC-08 | A second map before opening | api; unit | Publication is real; districts and marks are statements | `new-city-catalog.spec.ts`; writer spec | automated |
| AC-09 | A failure of the new reading harms nothing | unit; contract | Failures cannot be caused in the API stack | `synchronise.spec.ts`, new `CAT/infrastructure/http-published-cities.spec.ts`; geo pact | automated |
| AC-10 | Panel states, notice, texts | storybook | Page behaviour with mocked answers | new `AP/prepared-city.stories.tsx`, changed stories | automated |
| AC-11 | Texts and help word for word | unit | Pure | `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |
| AC-NFR-01 | axe, 360 and 1280 px, keyboard, notice as text | storybook | They run there | parameters and asserts of the AC-10 stories | automated |

**Placement rules applied:** audiences, order of the readings and statements in unit; shape between services in contract; access, stored state and the cross-service path in API; page behaviour in Storybook. Refusals of each field are already proven for open cities and are not repeated: AC-03 sends one success per operation and one refusal where the store has its own city condition.

## 2. Seams (present in the tree, to keep)

| Seam | Used by |
|---|---|
| `PublishedCities.preparedCities()`, `CatalogWriter.applyPreparedCity`, `keepPrepared` | AC-09 with fakes, no database |
| `cityRefusal(client, id, { audience })` and `IN_PANEL` | AC-04 with a fake client |
| The writer takes a pool (`PostgresWriterLock`) | statements recorded by a fake client |
| `HttpPublishedCities(url, token)`, `readPreparedCities` | AC-01, AC-09 against a local HTTP server |
| `readGeoSettings()` | AC-01 |

## 3. Titles and content

Titles are after `stage3-new-city-catalog `.

### Unit

| # | File | Title | Content |
|---|---|---|---|
| 1 | `CAT/settings.spec.ts` | `AC-01 (settings only): the catalog does not start without its own credential of geo-service` | Missing `GEO_CATALOG_TOKEN`: error names it. Equal to each of the six `CATALOG_*_TOKEN` and `COMPLAINT_CATALOG_TOKEN`: refused, and the message does not contain the value (use a marker value) |
| 2 | `GEO/settings.spec.ts` | present test, five names | See section 5; add the marker check for the value |
| 3 | `GEO/api/access.spec.ts` | `AC-01 (guard only): only the catalog reads the prepared cities` | `preparedCities`: catalog token passes; none, guess, gateway with assertion, analytics, identity, complaint 401. Catalog token on `allCities` and on every admin handler 401 |
| 4 | `scripts/env-file.spec.mjs` | `AC-01 (the example only): it asks for the new credential` | The comment of spec 5.2 and `GEO_CATALOG_TOKEN=<generate>` right after `GEO_COMPLAINT_TOKEN`; a completed old file has five different `GEO_*` values |
| 5 | `CAT/infrastructure/migrations.spec.ts` | `AC-02 (journal and text only) NFR-07: 0006 adds the mark and writes no row` | Exactly `ALTER TABLE city ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false;`; no CHECK, `UPDATE`, `DELETE`, `INSERT`; `when` after `0005` |
| 6 | new `CAT/infrastructure/postgres-catalog-writer.spec.ts` | `AC-02 AC-05 AC-08 (statements only): one transaction for a city` | Recording client. `applyCity`: one `BEGIN`..`COMMIT` holds `published = true, awaits_opening = false` and all inserts; a failing insert rolls back all of it. `applyPreparedCity`: one transaction, no statement sets `published` true, mark set, both city statements guarded so that an unchanged row is not written. `keepPrepared` changes only marked rows outside the list. Initial data is skipped when its mark is taken; routes only for districts without `initial_routes_at`; vanished districts are set inactive, never deleted |
| 7 | new `CAT/infrastructure/city-refusal.spec.ts` | `AC-04 AC-07 (audiences, statements with a fake client) D-03 D-04: who sees which city` | `it.each` of the nine reads of another reader and the admin reads through the real reader and stores with a fake client that evaluates the asked audience; states: prepared, open, disabled, not yet read, unknown. Public `categories`, `units`, `limits` use residents; `rejection-reasons` and five internal use services; panel reads and `inCity` use the panel. Refusal comes before `NOT_READY`. If a fake cannot evaluate the SQL, assert the expression of each audience and which one each method sends |
| 8 | new `CAT/application/synchronise.spec.ts` | `AC-09 D-01: prepared cities are read first and decide nothing about the open ones` | Fakes with a call record. Order prepared, list. Table: `IncompleteReadError` of each kind and a plain error: open city applied, `APPLIED`, `markSynced`, no `applyPreparedCity`, no `keepPrepared`, failure has `prepared: true`. Only prepared succeed and every open city fails: `FAILED`, no `markSynced` |
| 9 | same | `AC-09 AC-07 D-04: the moment of opening` | Both lists: `applyCity` only. Public city whose districts fail: not applied as prepared, ID kept by `keepPrepared`. Neither list, both read: left out of `keepPrepared`. Public list fails: no writer call. Save of one prepared city fails: the other applied, its ID kept, readiness as before |
| 10 | same | `AC-09 (the log only): counts, IDs and kinds` | Outcome with a district name and a token in the thrown error: neither is in `JSON.stringify`; `prepared` absent at 0, counts applied ones, `cities`/`applied` count open only |
| 11 | new `CAT/infrastructure/http-published-cities.spec.ts` | `AC-01 AC-09 D-01: one wrong answer is a failure, never an empty list` | Local server: token header sent; 401, 404, 500, not JSON, no `items`, no `districts`, one name language, city twice, district twice in one city and in two, cut connection; no answer gives `TIMEOUT` (one 3 s case); 302 to a second local server gives a failure and **that server gets no request**; empty `items` is valid |
| 12 | `packages/i18n/src/complaint-texts.spec.ts` | `AC-11 (texts only) NFR-01: the texts of the second slice` | Rows of spec 4.7 replace the 12b-2a rows of the same use; `pageNotice` joins the group `admin.newCity`, `addedNotOpen` the group `admin.departments`. Sets stay exact |
| 13 | `scripts/help.spec.mjs` | `AC-11 DOC-05 (the help only): the articles of the second slice` | `new-city` equals spec 4.8 in both languages; every sentence of changes 1 to 6 is there, at its place, and the replaced sentences are gone |

`articles.spec.ts` stays as it is (no new bold name); it must pass over the new text.

### Contract

`internal.yaml` 0.13.0, additions only; `api.yaml` unchanged; `check:generated`.

| Pact | Interaction (new), title after the slug | Provider state |
|---|---|---|
| `catalog-service` to `geo-service` (`CAT/../test/contract/geo.consumer.spec.ts`) | `AC-01 AC-09 D-01: reads the prepared cities with its credential`: 200, one city, its districts, the token header in the request | `a prepared city exists`, in the geo provider's `MapCatalog` fake |
| `complaint-service` to `catalog-service` | `AC-04 D-03: nothing of a prepared city`: `submission-rules` 404, `filters` 404, `units` 404; each asserts what the client does now with an unknown city | `the city is prepared and not open` |
| `media-service`, `analytics-service` to `catalog-service` | the same: `file-limits` 404, `structure` 404 | same state |

The state inserts one city `(published false, awaits_opening true, synced_at set)` with a district and rows, so 404 cannot come from an empty city. Other consumers of `units` add nothing; the public reads are in units 7 and API.

### Storybook

Mocked answers, `uk` and `en`; the runner does axe and overflow at 360 and 1280. No `a11y` opt-out. Move `answers`, `walk`, `listed`, `goTo` of `missing-city.stories.tsx` to a kit that both files use.

| Story (`AP/prepared-city.stories.tsx`) | Title in the comment | Asserts |
|---|---|---|
| `Pages` | `AC-10 AC-NFR-01 D-09` | Not open, with map, **not on the public list**: all six addresses show their title, the tabs and `pageNotice`; the notice is a paragraph after the links with no `role` and no `aria-live` |
| `OpenCityNoNotice` | `AC-10` | Same walk, enabled: no `pageNotice` |
| `NotReadyThenOpens` | `AC-10` | Catalog mocked 404: `notReadyTitle`, "Try again"; mocks answer; retry opens the page with the notice, focus on its title |
| `LinkAndKeyboard` | `AC-10 AC-NFR-01` | List of four cities: links only for the enabled and the mapped one; Tab to the city link, Enter, Tab through six page links, Enter on one |
| `LinkAppearsAfterMap` | `AC-10` | As `OpenAppears`: after the first map the list is read again and the name is a link |
| `ClosedNoHasMap` | `AC-10 D-08` | `hasMap` absent: closed page |
| `LongNamePrepared` | `AC-NFR-01` | Long name, 360 and 1280 px |
| `departments.stories.tsx`: `AddedNotOpen` | `AC-10 D-09` | City not open: `addedNotOpen` with the name, not `added`. Present `Added` proves the open city |

`closedNewText`, `openText`, `opened`, `next` are read through keys by `ClosedNewPage`, `Open` and `FirstDialog`/`NewPublished`; their wording is proven by unit 12.

## 4. API tests

| File | Playwright project | Why there |
|---|---|---|
| new `API/new-city-catalog.spec.ts`, `mode: 'serial'`, timeout 180 s | **new project `new-city-catalog`, `dependencies: ['new-city']`**; add the file to `testIgnore` of `api`; `log-scan` depends on it | It runs map updates. Two files in one project can run in two workers at once, so adding it to `testMatch` of `new-city` is not enough |

**Fixtures.** `fixtures/new-city.ts` gets `preparedCity(admin, edition?)`: move `newCity` of `new-city-map.spec.ts` here, then `report`, `publish` with `{ reviewed: true }`, `ended` = `PUBLISHED` (all from `map-update.ts`), then poll `GET /admin/cities/{id}/categories` for 200. Local to the new file: `holdCatalogRow(id)` (`SELECT 1 FROM city WHERE id = $1 FOR UPDATE` on `CATALOG_DATABASE_URL`, released in `finally` and `afterEach`), `sixPages(id)` (the admin reads), `photoFor(visitor, id)`.

**`photoFor`:** no photo of a prepared city can be uploaded through the API (SPEC-ISSUE 1). Upload with `photoInCity(…, CITY_A, …)`, then `UPDATE media SET city_id = $1 WHERE id = $2` in `MEDIA_DATABASE_URL`, one own row.

**Independence:** own names and relation per city; lists are searched by ID, never compared whole (the route also returns prepared cities that earlier files left); `afterAll` cancels left updates and disables the cities, as `new-city-map.spec.ts` does. Two cities (P, R) and three publications.

| # | Title | Content |
|---|---|---|
| 1 | `AC-02 AC-01 (content) ADM-01 ADM-06 D-02 D-08: a published first map gives a city its catalog` | N without map, P prepared. P: 5 categories, 5 departments, 10 units, 10 routes to the main department, settings of the seed values, 4 reasons, every threshold 20; each of the six reads of N 404. Route with the catalog token: P with exactly its two district IDs and names, not N, not `CITY_A` |
| 2 | `AC-04 ADM-01 D-03: residents and other services learn nothing of it` | Four public reads through the gateway and five internal ones (`innerUrl('catalog')`, each with its caller's token): 404 `NOT_FOUND`, body equal in `code` to that for an unknown ID; P not in `/cities`, districts 404; a role request in P refused as for N |
| 3 | `AC-03 ADM-01 ADM-06 ADM-08 ADM-10 ROLE-02: a platform admin sets up the city, nobody else does` | First the refused: for guest, resident (401), executor, controller, portal admin (403) every read and one write of each of the six stores; admin without CSRF 403; log count unchanged, pages equal. Then: category add, edit, disable, enable, delete; department add, rename, delete; route change and remove; settings; reason add, rename, disable; one threshold. After each, exactly one new `catalog_audit_log` row of that city. One repeated with the old version: 409, no row |
| 4 | `AC-08 ADM-04 ADM-06 D-07: a second map before opening is followed` | Remove one route of the West district, rename a department. Publish an edition without East and with a third district (`reviewed: true`). Poll: new district has 5 units and 5 routes to the main departments; East and its units stay, `active: false` in units and routing rules; removed route still missing; name kept; still prepared, public 404 |
| 5 | `AC-05 AC-06 ADM-01 D-05 D-06: opening keeps everything, and no complaint comes before the catalog` | Delete one category, add one, remove one route, send another to a second department's unit, deadline 72 h, add a reason; record the six pages and counts. `photoFor`. Hold the catalog row; enable; resident sends (house of West, the category with the changed route): 502 `UPSTREAM_UNAVAILABLE`, no complaint row; six reads 200; release; poll public categories; send the same body with the same key: 201; the card has the unit of the changed route, deadline 72 h from `createdAt`. Six pages and counts equal to the record (the deleted category and removed route are not back) |
| 6 | `AC-07 ADM-01 D-03 D-04: opened and then disabled` | P, now open: change a category, disable, poll public categories 404. Six reads and one write per store 404, log unchanged; internal `units` and `filters` and public `rejection-reasons` 200; route of prepared cities does not list P. Enable: pages 200, change still there |
| 7 | `AC-06 (no enabled category) D-06: a city can be opened unready` | R: remove a route, disable every category; enable: 200; after the catalog reads, the route is still missing and categories still disabled |

No fixed sleeps: the stack synchronises every second, so every wait is `expect.poll`. The hold may make a run fail on the writer's 10 s statement limit; that is logged and retried.

**Also:** `gateway-bypass.spec.ts` (AC-01), in the present test about the internal list: `GET /internal/prepared-cities` on `PORTS.geo` is 401 without a credential, with `guess`, gateway, the three caller tokens and `CATALOG_COMPLAINT_TOKEN`, 200 with `GEO_CATALOG_TOKEN`; that token is 401 on `/internal/cities` and on all 8 admin operations; 404 through the gateway on both forms of the path. `stack/env.ts` gets `GEO_CATALOG_TOKEN: 'api-tests-geo-catalog'`; `log-scan.spec.ts` gets it in `serviceSecrets`.

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `GEO/settings.spec.ts` | Four names to five, `callerTokens.catalog` | Every pair is still refused, more pairs |
| `GEO/api/access.spec.ts` | `catalog` in `callerTokens`; handlers of `InternalCitiesController` are `allCities`, `preparedCities`; the loop over `allCities` takes the three former callers and **expects 401 for catalog** | Exact list stays; one refusal more |
| `GEO/../test/contract/provider.spec.ts` | Fake gets `preparedCities` and the state; `requestFilter` sets the catalog token for `/internal/prepared-cities` (now it sets the identity token for every internal path) | Real credential per route |
| `CAT/../test/contract/geo.consumer.spec.ts`, `test/integration/harness.ts` | Constructor takes a token | Same asserts; integration is typecheck only |
| `API/gateway-bypass.spec.ts` | `size` 4 to 5 | Still exact |
| `API/log-scan.spec.ts`, `stack/env.ts`, `playwright.config.ts` | One token, one project | Additive |
| `AP/missing-city.stories.tsx` `ClosedNewPage` | Mock `hasMap: true` to `false` (D-10) | Same asserts for the state that is still closed; with a map is `Pages` |
| `AP/new-city.stories.tsx` `List` | The mapped city has two links | Still the exact list of `href`s per row |
| Story kits that build `PanelCity` | `hasMap` | Present stories keep their asserts |
| `complaint-texts.spec.ts` | Unit 12 | Approved table replaces approved table |
| `scripts/help.spec.mjs` | `stage1-admin-settings` and `stage1-admin-reasons`: the sentence "A city that is not published has no such page" (both languages) becomes the sentences of 4.8, changes 3 and 4. `stage3-new-city AC-11`: compares with spec 4.8 of this slice and expects the new sentence of change 2. `stage1-help-admin AC-06`: the same new sentence. `stage3-map-prepare AC-10`: change 6 is added to the approved paragraph "After publishing". `departments`: change 5 is added to the expected sentences | Each old expectation is replaced by an approved one; none is removed |
| `new-city-map.spec.ts` | Only the helper moves to the fixture | Same steps and asserts |

Any other red test is a finding, not an edit. A type error in a fake of `PublishedCities`, `CatalogWriter` or `CallerTokens` gets the new member only.

## 6. Commands

Mains power, `caffeinate -u -i -s`, `pnpm infra:up` once (it adds the token to `.env`), `pnpm dev` stopped before an API run.

Groups A, B and C can run at the same time. D runs alone. Never two API runs or two Storybook builds at once.

```bash
# A: no services
pnpm turbo run test:unit --filter=geo-service --filter=catalog-service --filter=@msrp/i18n \
  --filter=@msrp/ui --filter=admin-panel --filter=api-tests
node --test scripts/help.spec.mjs scripts/env-file.spec.mjs
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm lint && pnpm typecheck
# B: needs pnpm infra:up
pnpm test:contract
# C
pnpm test:storybook cit        # then: departments, map, help
# D: API, affected files
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup new-city.spec admin-cities catalog-sync disabled-city
pnpm --filter api-tests exec playwright test --project=setup --project=new-city-catalog --no-deps --workers=1 root.setup new-city-catalog
```

`gateway-bypass` and `log-scan` run in the full run. Before review (critical lane), once: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:storybook`, then `test:api` alone. A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

## 7. Deliberate breaks

Each once by hand, seen red, reverted.

| AC / gap | Break | Must turn red |
|---|---|---|
| AC-01 | The route also allows `identity` | unit 3; bypass |
| AC-01 | Token equality is not checked in the catalog | unit 1 |
| AC-01 / G-7 | `redirect: 'error'` removed | unit 11 |
| AC-02 | `applyPreparedCity` runs without a transaction | unit 6 |
| AC-03 / G-6 | One store (try thresholds) asks for `c.published` again | API 3 |
| AC-04 / G-1 | `SERVICES` is `true` | unit 7; API 2; the four new 404 pacts' provider run |
| AC-04 | Public `rejection-reasons` asks as the panel | unit 7; API 2 |
| AC-05 / G-5 | The prepared write sets `published = true` | unit 6; API 5 |
| AC-06 / G-9 | Initial routes are given on every run | unit 6; API 4 or 5 |
| AC-07 / G-2 | `applyCity` keeps the mark | unit 6; API 6 |
| AC-07 / G-2 | `keepPrepared` is not called | unit 9 |
| AC-08 | Districts of a prepared city are saved only on the first run | unit 6; API 4 |
| AC-09 / G-4 | The new reading has no catch of its own | unit 8 |
| AC-09 / G-3 | The public list is read first | unit 8 |
| AC-09 / G-2 | A failed reading counts as an empty list | unit 8 |
| AC-09 | Prepared cities count in `applied` | unit 8 |
| AC-10 | Pages open only when the city is public | story `Pages` |
| AC-10 | `hasMap` is not checked | story `ClosedNewPage` |
| AC-NFR-01 | The city name with a map is not a link but a click handler | story `LinkAndKeyboard` |
| Harness | The hold is not taken | API 5 gets 201 at the first send and fails |

AC-11 is P3: no break required.

**Regression scope:** catalog admin API files, `catalog-sync`, `disabled-city`, `admin-cities`, `new-city`, `new-city-map`, `map-publish`, bypass, log-scan, matrix; all admin-panel stories; all consumers of the `catalog-service` and `geo-service` pacts; help of both portals.

**Specialist passes** (`risk.md` 2), by reading code and tests: security (nine reads, the token, the mark).

## 8. Risk gaps and what stays unproven

| Gap | Tests | Left without a test |
|---|---|---|
| G-1 blocker | unit 7; pacts; API 2 | A new read added later without an audience |
| G-2 blocker | units 6, 8, 9; API 5, 6 | Disabled between two real runs (unit only) |
| G-3 | units 8, 9; AC-01 content | Older `geo-service` code that enables without clearing its mark |
| G-4 | units 8, 10, 11 | **A failed, slow or invalid reading against real services** |
| G-5 | units 6, 7; API 5 | The real one-minute window (only a held row). A city enabled again can still give "Unrouted" (backlog, D-05) |
| G-6 | unit 7; API 3, 6 | none |
| G-7 | units 1, 3, 11; bypass; log-scan | none |
| G-8 | unit 5 (text only) | **Update order, going back, older code on the new schema, migration on real data** |
| G-9 | unit 6; API 4, 5 | **An admin change during a synchronisation run, and that an unchanged run takes no lock**: only guarded statements; race suites are integration tests |
| G-10 | stories | none |
| G-11 | help and dialog texts | Whether an admin reads them |

Also unproven: backup and restore of the new column (integration, by reading `tools/backup` only), a real second city, the real Overpass server, a screen reader, the look pictures.

## 9. SPEC-ISSUES

The criteria are locked; these are for the human.

1. **AC-05 "a resident with a ready photo" cannot arise in the product.** `media-service` refuses a resident's upload while `file-limits` answers 404, which is before the opening and during the first minute (spec 4.3 says so). The test moves the city of a stored photo by SQL. Proposed wording: "a ready photo stored for city P". For users it also means that in that first minute the refusal comes at the upload, before any send.

## 10. Data, environment, counts

Local disposable stack only (`*_api` databases), Docker with `msrp-tippecanoe`, object storage, the Overpass stand-in (no change to it). One new setting, `GEO_CATALOG_TOKEN`; no credentials in code beyond the stack's made-up values.

- Primary layer per criterion (12): api 8 (AC-01 to AC-08), unit 2 (AC-09, 11), storybook 2 (AC-10, NFR-01); contract, integration, e2e, acceptance-only 0.
- New, about: 11 unit titles (4 new spec files), 6 pact interactions, 7 API tests in 1 new file, 8 stories.
- Acceptance check: `ui` 0, `automated` 12 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
