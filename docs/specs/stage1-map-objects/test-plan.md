# Test plan: stage1-map-objects

Tier: critical. Inputs: `acceptance-criteria.md` (62 criteria: AC-01 to AC-50, AC-NFR-01 to AC-NFR-12), `spec.md`, `risk.md`, `docs/app-core/TESTING.md` and the existing tests. Planned only: nothing here has been run. Section 7 lists criteria to correct before approval.

## 1. Layer map

Each AC appears once, at the layer that carries its proof. "Split:" marks a second behaviour proved elsewhere. All paths are planned unless marked "exists".

| Key | Path | Runs against |
|---|---|---|
| `U-GEO` | `services/geo-service/src/domain/` | Nothing external |
| `U-OSM` | `tools/osm-import/src/domain/` | Nothing external |
| `U-MAP` | `packages/map/src/` | Nothing external (no DOM, no WebGL) |
| `U-WEB` | `apps/citizen-web/src/` | Nothing external |
| `I-OSM` | `tools/osm-import/test/` | Real PostGIS `geo_test`; tile cases also Docker |
| `I-GEO` | `services/geo-service/test/integration/` | In-process geo app, own database, hand-written rows |
| `API` | `tests/api/src/` | Full stack through the gateway, seeded test cities |
| `SB` | `packages/ui/src/`, `apps/citizen-web/src/*.stories.tsx` | Built Storybook, axe, 360 and 1280 px, `uk` and `en` |
| `E2E` | `tests/e2e/src/` | Real browser, full stack |

### Map, window, link

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-01 | Click building, section, park: highlight and window | e2e (E2E-4) | An API test has no canvas; only a browser proves that a click on drawn tiles reaches `getObject` and opens the window. Split: title, type, district, `API` | `E2E/map-object.spec.ts`; `API/objects.spec.ts` |
| AC-02 | Building over park, stop over street | unit | Priority is a pure choice among the features under the point. Split: one real overlap click, E2E-4 | `U-MAP/pick-object.spec.ts` |
| AC-03 | Smaller object of one type wins | unit | Same function, by outline area | `U-MAP/pick-object.spec.ts` |
| AC-04 | Districts draw at 360 px, fully zoomed out | acceptance-only | Needs Kyiv data and real rendering. Split: tile minimum zoom 8 in the build arguments, checked by `I-OSM` | Acceptance on Kyiv |
| AC-05 | Below zoom 15 a click zooms, selects nothing | unit | Threshold rule: 14.99 and 15. Split: real district, acceptance | `U-MAP/pick-object.spec.ts` |
| AC-06 | Drag and pinch select nothing | acceptance-only | MapLibre gesture handling on touch emulation; a unit test would only mock it | Acceptance |
| AC-07 | Highlight after close, other click, leaving district | unit | Selection state transitions. Split: visual result, acceptance | `U-MAP/selection.spec.ts` |
| AC-08 | Outline width, contrast, not covered | acceptance-only | Judged on screenshots. Split: line width at least 3 and feature-state driven (extend `style.spec.ts`, exists) | Accessibility pass; `U-MAP/style.spec.ts` |
| AC-09 | Window content; no tabs or complaint controls | storybook | Props-driven window: building, street, area, guest and signed in | `SB` object window |
| AC-10 | Address, reload, new browser | e2e (E2E-4) | API cannot prove the SPA restores highlight and window from the address | `E2E/map-object.spec.ts` |
| AC-11 | Close, Escape, Back | e2e (E2E-4) | Browser history and dialog together; no API equivalent | `E2E/map-object.spec.ts` |
| AC-12 | Guest signs in from the window and returns | e2e (E2E-4) | SPA return path with cookies; API cannot prove the window reopens. Split: `?object=` kept, hostile values (extend `return-path.spec.ts`, exists) | `E2E/map-object.spec.ts`; `U-WEB/return-path.spec.ts` |
| AC-13 | Loading, error, retry | storybook | Component states with `play` on retry and close. Split: real delay and block, acceptance | `SB` object window |
| AC-14 | Invalid, unknown, hidden object | integration | Needs a `HIDDEN` row without disturbing shared API data. Split: two messages, `SB`; non-UUID value, `U-WEB` | `I-GEO/objects.spec.ts`; `SB`; `U-WEB/map-location.spec.ts` |
| AC-15 | Wrong district in the address is replaced | unit | Pure decision from path and object; result is a replace, not a push | `U-WEB/map-location.spec.ts` |
| AC-16 | Disabled city: 404 everywhere | integration | Disabling a city in the API stack would break parallel tests. Use a street section for `/segments` | `I-GEO/objects.spec.ts` |

### Generated texts, English, search

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-17 | "near" labels, both languages | integration | Nearest building is a geometry query at import. Split: text templates, no-address case, `U-OSM` | `I-OSM/names.spec.ts`; `U-OSM/labels.spec.ts` |
| AC-18 | Section details | integration | Crossings plus nearest building over the imported test city. Split: the four cases and "part N of M", `U-OSM` | `I-OSM/names.spec.ts`; `U-OSM/labels.spec.ts` |
| AC-19 | Numbering of identical titles | unit | Ordering rule north to south, west to east | `U-OSM/numbering.spec.ts` |
| AC-20 | English titles and district names | unit | Transliteration table of spec 5.9 and most-frequent OSM spelling. Split: stored `title.en` of the listed objects, `I-OSM`; window texts, `SB` | `U-OSM/transliterate.spec.ts`; `I-OSM/names.spec.ts` |
| AC-21 | First result and its district | api | Ranking needs stored search data. Split: opening and fitting the object, E2E-5 | `API/search.spec.ts` |
| AC-22 | Five spellings of one address | api | Normalisation plus ranking end to end. Split: equal forms table, `U-GEO` | `API/search.spec.ts`; `U-GEO/search-text.spec.ts` |
| AC-23 | Apostrophes, `ґ`, old name, one street result | api | Grouping and old names come from the database | `API/search.spec.ts` |
| AC-24 | House numbers with letter and slash | api | Token matching in the database. Split: `U-GEO` | `API/search.spec.ts` |
| AC-25 | Typos and wrong street type: empty | api | Absence over real data | `API/search.spec.ts` |
| AC-26 | Latin look-alikes | unit | Pure normalisation. Split: one real Kyiv name, read-only, acceptance | `U-GEO/search-text.spec.ts` |
| AC-27 | 25 results in pages of 10, order | api | Cursor and order across pages. Split: announced count, `SB` | `API/search.spec.ts`; `SB` search results |
| AC-28 | Order by house number | api | Same query path | `API/search.spec.ts` |
| AC-29 | Street view: sections west to east | api | `segments` order and details. Split: list and choose, `SB`; `?street=` address, `U-WEB`; highlight, reload, Back, acceptance | `API/search.spec.ts`; `SB` section list |
| AC-30 | One-section street opens its window | unit | Decision from `segmentCount`. Split: single result, `API` | `U-WEB/map-location.spec.ts` |
| AC-31 | Too-short query sends nothing | unit | Uses the exported normalisation; table of the five inputs. Split: hint and no call, `SB` | `U-GEO/search-text.spec.ts`; `SB` search field |
| AC-32 | No search while typing; loading, replace, retry | storybook | The search block takes a fake search function, so `play` controls delay, failure and call count | `SB` search block |
| AC-33 | Results only from the chosen city | api | Data scope with two seeded cities | `API/search.spec.ts` |

### Keyboard, cities, upgrade, import

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-34 | Keyboard-only search, nearby, Escape | e2e (E2E-5) | Focus across page, results and dialog; API has no focus | `E2E/keyboard-object.spec.ts` |
| AC-35 | Nearby list content and order | api | Distances from real geometry (expected set in section 4). Split: jump in the same window, Back, E2E-5 | `API/objects.spec.ts` |
| AC-36 | Nothing nearby; nearby failure | integration | The test city has no isolated object. Split: empty and retry states, `SB` | `I-GEO/objects.spec.ts`; `SB` object window |
| AC-37 | Focus goes to the search field | e2e (E2E-4) | Real focus after closing a window opened from a link | `E2E/map-object.spec.ts` |
| AC-38 | Map archive blocked: search and window work | acceptance-only | Needs a real blocked archive; kept out of the browser budget. Split: fatal versus tile error, see AC-NFR-12 | Acceptance |
| AC-39 | City list with two cities | storybook | Component: links, current mark, keyboard. Split: present on both pages and opens the map, acceptance | `SB` city list |
| AC-40 | No list with one city | storybook | Same component with one city | `SB` city list |
| AC-41 | Legend texts | storybook | Component text in both languages | `SB` map legend (extend) |
| AC-42 | Upgrade keeps IDs | integration | Migration and re-import over rows of the previous release. Split: real Kyiv, units, `env:start`, acceptance | `I-OSM/upgrade.spec.ts` |
| AC-43 | Repeat import changes nothing, no re-import | integration | Data version and change list | `I-OSM/upgrade.spec.ts` |
| AC-44 | Failed upgrade keeps the old map | integration | CLI with upload forced to fail: warning, exit 0, old release. Split: old rows give title from `address` and search 503, `I-GEO`; `env:start`, acceptance | `I-OSM/upgrade.spec.ts`; `I-GEO/old-data.spec.ts` |
| AC-45 | Failed `map:import` exits non-zero | integration | Exit status and unchanged release | `I-OSM/upgrade.spec.ts` |
| AC-46 | Renamed district keeps ID | integration | Matching in the database. Split: unit IDs on Kyiv, acceptance | `I-OSM/districts.spec.ts` |
| AC-47 | Swapped names | integration | Two-step rename inside the transaction | `I-OSM/districts.spec.ts` |
| AC-48 | Edited district, new objects join it | integration | Join by district ID (risk F1) | `I-OSM/districts.spec.ts` |
| AC-49 | City and district maps unchanged; totals 20/10/3 | api | `map.spec.ts` (exists) proves cities, districts and totals. Split: back link and attribution, acceptance | `API/map.spec.ts` |
| AC-50 | Zoom 15 holds every active object | integration | Decode built tiles with `tippecanoe-decode` from the existing image (no new package). Split: Kyiv, acceptance | `I-OSM/tiles.spec.ts` |

### Non-functional

| AC-ID | Behavior (short) | Layer | Why this layer | Test location (planned) |
|---|---|---|---|---|
| AC-NFR-01 | p95 under 500 ms | acceptance-only | Load on Kyiv; noisy as a PR gate | Performance pass, `tests/perf/map-reads.mjs` |
| AC-NFR-02 | Interactive within 3 s | acceptance-only | Throttled production build | Performance pass |
| AC-NFR-03 | No overflow or clipping at 360 px | storybook | Runner fails on overflow; fixtures with long titles. Split: clipping and real Kyiv titles, accessibility pass | `SB` all new blocks |
| AC-NFR-04 | axe, keyboard, announcements | acceptance-only | Whole screens and screen reader. Split: axe on every story | Accessibility pass |
| AC-NFR-05 | Unnamed objects reachable by keyboard | acceptance-only | Random Kyiv sample. Split: title search for test city objects, `API` | Accessibility pass; `API/search.spec.ts` |
| AC-NFR-06 | Language switch with window and results open | storybook | Both languages from one data set. Split: responses carry `uk` and `en`, `API` | `SB` window and results |
| AC-NFR-07 | Bounds and 400/404 codes | api | Public error contract. Split: limit values, `U-GEO` | `API/search-input.spec.ts` |
| AC-NFR-08 | Hostile input; markup as text | api | Through gateway, pipe and SQL. Split: markup in a stored **title**, `I-GEO` and `SB` | `API/search-input.spec.ts` |
| AC-NFR-09 | No query text in logs or addresses | integration | Forced lock and database outage need an own database. Split: marker added to `log-scan.spec.ts` (exists); PostgreSQL log and `returnTo`, security pass | `I-GEO/leaks.spec.ts`; `API/log-scan.spec.ts` |
| AC-NFR-10 | Locked table: 503, pool survives | integration | `LOCK TABLE` would stall the shared API stack; real pool and `pg_stat_activity`. Split: 503 passes the gateway (extend `upstream.spec.ts`) | `I-GEO/search-timeout.spec.ts` |
| AC-NFR-11 | Kyiv update within 60 minutes | acceptance-only | Full data; nightly job limit also shows it | Acceptance, timed |
| AC-NFR-12 | One failed tile keeps map and selection | unit | Classify map errors: cannot open versus tile. Split: real failed range request, acceptance | `U-MAP/map-error.spec.ts` |

## 2. Placement rules and supporting tests

- Text rules, ordering, priority, routing decisions: `unit`. Geometry, matching, migration, locks: `integration`. Search and public errors over seeded data: `api`. Component states: `storybook`.
- `U-WEB/map-location.spec.ts` and `U-MAP` need those decisions as pure functions; the Storybook blocks need data and search function as props. This is a design requirement on the implementation.
- Contract (no AC of its own): extend `citizen-web` to gateway and gateway to geo pacts with the four operations; extend the `MapCatalog` stubs in both provider specs; `check:generated`; OpenAPI diff shows additions only.
- Permission matrix: four `PUBLIC` rows in `tests/api/src/permissions/matrix.ts`; `completeness.spec.ts` (exists) fails without them.
- Gateway: extend `app.spec.ts` or `upstream.spec.ts` so only the four routes are forwarded, `search` is not read as an ID and encoded `..` reaches nothing.
- SQL safety: `U-GEO` table for the text-query builder (`&!():*`, `%`, `_`, NUL, empty after normalisation).
- Titles start with the AC-ID and requirement ID.

## 3. E2E budget

Two new journeys, Chromium only. Only these go to `playwright-test-planner` and `playwright-test-generator`.

| ID | Journey | Carries |
|---|---|---|
| E2E-4 | Guest on district W: click house 4, a street section, the park and house 7; reload and reopen the link; close by button, Escape, Back; sign in from the window and return | AC-01, 10, 11, 12, 37 |
| E2E-5 | Keyboard only from the city page: search, open house 6, jump to the nearby building, Escape; once more with Back | AC-34 |

`TESTING.md` recommends 2 to 3 scenarios and the three sign-in journeys already exist, so this makes five: **the human decides at plan approval**. If refused, AC-01, 10, 11, 12, 34 and 37 become acceptance-only.

Canvas clicks use no test hook: open the object by its link (the map centres on it), close, click where its `bbox` centre is drawn. Verify this on the first object before writing the rest.

## 4. Test data and environment

- **Test city** (spec 5.10): totals stay 20 / 10 / 3, 33 active objects. Existing elements keep their OSM IDs; the builder numbers elements in sequence, so new ones need explicit new IDs. Second Test City uses the same data.
- **Hand-computed expectations**, all confirmed against spec 5.10: labels of AC-17; details of AC-18; 25 results for "центральна" (18 addressed buildings, 2 streets, 1 stop, 4 labels); 8 for "центральна 4"; 3 for "центральна 1".
- **Nearby list of house 6** (AC-35), nine objects, approximate metres: unaddressed building 23, Центральна section between x 200 and 400 23, вулиця Західна 76, house 3 77, the other "вулиця Центральна, 2" at (280, 250) 77, unnamed street 81, house 5 80, Центральна western section 83, Центральна section between x 400 and 600 93 (in district E). Houses 2 and 8 are at 111 m. Ties have no defined order: assert non-decreasing distance.
- **Upgrade fixture:** before the test city or schema changes, save the previous release's rows as `tools/osm-import/test/fixtures/release-1.sql`. Nulling new columns after a new import does not prove the upgrade.
- **Databases:** `I-GEO` uses a new `geo_objects_test` (add to database setup and a `test:integration` script in `geo-service`), never `geo_test`, which the import suite truncates. `API` and `E2E` use `geo_api`, recreated by `prepare.ts`. API tests change no city, object or table lock.
- **Forced failure (AC-44, 45):** run the CLI with `S3_ENDPOINT` pointing to a closed port.
- **Kyiv, read-only** (local installation, `SELECT` only): AC-26 name with a Latin letter; AC-NFR-05 sample; AC-50 active IDs per district; AC-42 ID lists before and after. AC-46 to 48 edit a copy of the cached download, restored afterwards.
- **No** e2e run against a shared environment. No new npm package.

## 5. Regression scope

Rerun before hand-off: `pnpm lint`, `typecheck`, `test:unit`, `test:contract`, `test:integration`, `test:api`, `test:e2e`, `test:storybook`, `build`, contracts `check:generated`, plus one manual Kyiv upgrade.

| Existing test | How this change can break it |
|---|---|
| `tools/osm-import/test/import.spec.ts` (all cases) | District matching by ID, new columns, overlapping areas (playground in park) affecting ID matching. Extend; do not edit assertions |
| `tests/api/src/map.spec.ts` | Tile zoom, data version, release filter; totals must stay |
| `apps/citizen-web/src/map-screen.stories.tsx` | `getByRole('navigation')` fails once a city list adds a second one; name the landmarks |
| `tests/e2e/src/sign-in.spec.ts`, `return-path.spec.ts` | City list and window on the district page; `?object=` in `returnTo` |
| `packages/map/src/style.spec.ts` | Highlight paint, layer order |
| Geo and gateway contract specs, `upstream.spec.ts`, `app.spec.ts` | New routes and catalog methods |
| `staff.spec.ts`, identity `geo.consumer.spec.ts` | District and unit IDs |
| `completeness.spec.ts`, `permissions.spec.ts` | Matrix rows |

## 6. Proven only at acceptance or by specialist passes

| Where | Items |
|---|---|
| Acceptance | AC-04, 06, 38; AC-NFR-11; real-data and visual halves of the splits above (AC-05, 07, 13, 26, 29, 39, 42, 44, 46, 49, 50, NFR-12) |
| Accessibility pass | AC-08, AC-NFR-04, AC-NFR-05, clipping of AC-NFR-03, screen reader on search and window |
| Performance pass | AC-NFR-01, 02; query plans, tile sizes, parallel aborted searches (risk 3.2) |
| Security pass | Forged cursor, repeated parameters, bidi and very long OSM strings, PostgreSQL log (risk 3.1) |

**Gaps:** screen reader output and visible focus quality are manual only; touch gestures on a real phone are not automated. OI-01 (rate limit) has no criterion and no test.

## 7. SPEC-ISSUEs

SI-1 to SI-9, found while writing this plan, were settled in the spec and the criteria on 2026-12-24, before approval. None is open.

## 8. Totals

| Layer | Criteria |
|---|---|
| unit | 11 |
| integration | 15 |
| contract | 0 |
| api | 13 |
| storybook | 8 |
| e2e | 6 |
| acceptance-only | 9 |
| **Total** | **62** |

E2E budget: 2 new journeys (E2E-4, E2E-5), five in the repository.
