# Test plan: stage2-statistics-breakdown (slice 11c)

Base `e5af790`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`, [the reference dataset](../stage2-facts/reference-dataset.md). Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (their helpers only stay type-correct), no browser journey, no browser tester, no CI. E2E budget 0. No suite was run for this plan. The figures of AC-01 and AC-02 were recomputed from dataset sections 3 and 5.2 with a throwaway script and match.

Short paths: `AS` = `services/analytics-service`, `CS` = `services/catalog-service`, `GW` = `services/api-gateway`, `SP` = `apps/service-portal`, `API` = `tests/api/src`. `bd.spec` = the new `API/analytics-breakdown.spec.ts`; `stats.spec` = `API/analytics-statistics.spec.ts`; `bd.stories` = the new `SP/src/statistics-breakdown.stories.tsx`; `bds.stories` = the new `SP/src/statistics-breakdown-states.stories.tsx`. New titles start with `stage2-statistics-breakdown AC-NN`.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Rows and filtered figures of the dataset | api | Only the real SQL shows which column each metric takes | `bd.spec`: `AC-01 ANL-01 S2-2: districts and departments of the reference dataset` | automated |
| AC-02 | Pairs, "No department", adding up; the further complaint (two behaviours, one layer) | api | Same | `bd.spec`: `AC-02 D-2 D-3: both filters and "No department"`; `AC-02: a complaint sent on to another district` | automated |
| AC-03 | Who reads a filtered answer; its fields and IDs | api | Session, gateway, assertion, guard | `stats.spec` AC-03, extended; row of `API/permissions/matrix.ts` (present, unchanged) | automated |
| AC-04 | Bad, foreign and unknown filter values | api | Status and body through the public address | `bd.spec`: `AC-04: refused districts and departments` | automated |
| AC-05 | Which rows exist; names and marks on the page; order (two behaviours: answer, page) | api; storybook | Hidden, deleted and renamed come from the real catalog; marks are what a person sees | `bd.spec`: `AC-05 ADM-04 ADM-06: hidden, deleted, renamed and unknown`; `bd.stories`: `SpecialRows` | automated |
| AC-06 | Names unavailable, hanging, unknown unit | unit | Needs failing stand-ins and a set clock; the API stack cannot stop `catalog-service` | `AS/src/application/city-structure.spec.ts`, `summary.spec.ts`, `city-zones.spec.ts`; boundary proof: pact `AS/test/contract/catalog.consumer.spec.ts` | automated |
| AC-07 | The internal read and its credential; settings (two behaviours) | api; unit | The route needs the real catalog; start refusals and the env line are pure | `bd.spec`: `AC-07 D-8: the structure of a city` and `API/gateway-bypass.spec.ts`; `AS/src/settings.spec.ts`, `CS/src/settings.spec.ts`, `scripts/env-file.spec.mjs` | automated |
| AC-08 | Fields, note, two tables, choosing | storybook | Page behaviour | `bd.stories`: `January`, `ChooseByRowThenField` | automated |
| AC-09 | Address, removal, sign-in, city and period change | storybook | Page behaviour | `bd.stories`: stories of section 3; `SP/src/statistics/periods.spec.ts`, `SP/src/access.spec.ts` | automated |
| AC-10 | Loading, preparing, unavailable, 503, failed refresh | storybook | Page behaviour | `bds.stories` | automated |
| AC-NFR-01 | Read time, with and without filters | api | Real SQL and volume through the gateway | `stats.spec` read-time test, extended | automated |
| AC-NFR-02 | Accessibility of tables and filters | storybook | axe, widths, forced colours and keyboard run there | parameters on `bd.stories` and `bds.stories`; `Phone`, `SpecialRowsPhone`, `Keyboard`, `KeyboardUnavailable` | automated |

## 2. Unit and contract

Unit (17 new tests; a `test.each` counts as one):

| # | Where | What |
|---|---|---|
| 3 | new `AS/src/domain/breakdown.spec.ts` | Parts from the dataset's pairs; both filters and adding up; listing rule of 4.3 (inactive with old data only, deleted without data, unknown never in `none`, chosen row kept), `resolutionSeconds` with milliseconds added before rounding |
| 4 | new `AS/src/application/city-structure.spec.ts` | AC-06 (a); (c) no new question for 30 s, then asked; (d) read again once a minute, not waited for; spec 5.4: filter value read again and waited for, one shared question **per city** |
| 2 | `AS/src/application/summary.spec.ts`, `city-zones.spec.ts` | AC-06 (b): 200 with `breakdown` `null`, 503 for each of the three filters, both questions sent before either ends; (c) 30 s memory of `geo-service` |
| 1 | new `AS/src/infrastructure/http-catalog.spec.ts` | Invalid body and other status are no answer; a hanging one is given up after 2 s |
| 1 | `AS/src/api/access.spec.ts` | AC-04 parameters: each refusal, order (period before membership), upper case |
| 1 | `AS/src/settings.spec.ts` | Three tokens differ; `readSources` needs neither new setting |
| 1 | new `CS/src/api/access.spec.ts` | Caller `analytics` admitted by its token only |
| 1 | `scripts/env-file.spec.mjs` | The line is added to an older `.env`, no other changes |
| 1 | `AS/src/application/reference-figures.spec.ts` | Parsed district, department, pair and 5.8 rows equal rows typed from AC-01 and AC-02 |
| 1 | `packages/contracts/src/statistics.spec.ts` | Order of rows in `uk` and `en` (AC-05) |
| 1 | `SP/src/statistics/periods.spec.ts` | Address of both filters: `none`, malformed, city change |

Extended, not counted: `CS/src/settings.spec.ts` (fifth caller), `SP/src/access.spec.ts` (`toPortalPath` with both filters), `SP/src/queries.spec.ts` (district and department in the key).

Contract (6 new interactions):

| Pact | New | State |
|---|---|---|
| `AS/test/contract/catalog.consumer.spec.ts` (new), verified by `CS/test/contract/provider.spec.ts` | 2: structure; unknown city 404 | Hidden district, deleted department, a second city. Add the dependency of `catalog-service#test:contract` on `analytics-service#test:contract` in `turbo.json` |
| `GW/test/contract/analytics.consumer.spec.ts`, verified by `AS/test/contract/provider.spec.ts` | 2: filtered answer with `breakdown`; 400 with `errors[].field` | Stand-in store and structure |
| `SP/test/contract/statistics.spec.ts` to the gateway (`GW/test/contract/analytics-stub.ts`) | 2: the same two | The page now reads `errors[].field`, so the 400 pact must require it |

## 3. Storybook (17 new stories, each played in `uk` and `en`)

`bd.stories` (10): `January`, `ChooseByRowThenField`, `SpecialRows`, `ChoiceSurvivesSignIn` (also `departmentId=none`), `MalformedFilter`, `RefusedDistrict`, `RefusedDepartment`, `ChangeCity` (both filters go, period stays; periods back to `firstDay` while filtered), `Phone`, `SpecialRowsPhone`.

`bds.stories` (7): `LoadingFilter` (no old rows, focus stays), `PreparingWithFilter`, `WithoutBreakdown` (`Try again` reads again), `UnavailableWithFilter` (503 removes nothing), `RefreshFailsFiltered`, `Keyboard`, `KeyboardUnavailable`.

- Story names and districts are localised `{uk, en}` objects, or the runner's "other language" check fails.
- January figures of North, South, the departments and North with Roads are typed from AC-08 and the dataset into `SP/src/statistics/story-data.ts`. The `refusal` helper of `story-kit.tsx` takes `errors`.
- AC-NFR-02: each new story sets `forced: true` and `windows: [[320, 800]]` (`axeAt: [320]` for axe there); `packages/ui/.storybook/look-checks.ts` then runs text spacing. Keyboard stories assert focus and a visible outline on each field, row button, `Try again`, `Refresh`.

## 4. API tests against real units and districts

**Mapping (fixture `API/fixtures/statistics.ts`).**
- After `ownCity`, poll `unitCount` = 10, then read units from `GET /internal/cities/{id}/structure` on port 4005 with `CATALOG_ANALYTICS_TOKEN` (new helper).
- North = `places[0]`, South = `places[1]`. Roads, Lighting, Parks = three fixed departments of the five, chosen by name through `unitNamed` of that city. RN is the Roads unit of `places[0]`, RS of `places[1]`, and so on. City B: `places[0]` and any unit.
- `loadDataset` replaces `d0…` and `b0…` IDs as it does `a0…`, `cc…`, `e0…`, and returns the mapping.
- Expected rows of sections 5.3 to 5.8 and the pairs come from `analytics-service/test-dataset`, guarded by the hand-typed unit test.
- The rows of spec section 9 go into `reference-dataset.md` first. A new table must not start with `| City |`, or `CITY_FIGURES` picks it up.

**Which reads prove which row.**

| Data | Request (city A, platform admin) | Compared with |
|---|---|---|
| District and department rows | no filter, each of six periods: `breakdown.current` | rows of 5.3 to 5.7, overdue 5.8 |
| Filtered figures | `districtId` N, S; `departmentId` R, L, P; the six periods | `current`, `previous`, `overdueNow` |
| Pairs | both filters, `2026-01` and `2026-03`, N and S with R, L, P, `none` | section 9 |
| `none` | `departmentId=none`: `2025-Q4`, `2026-03`, `2026-01` | section 9 and AC-02 |
| Adding up | each filtered answer: sum of each list | the answer with only the other filter (counts, overdue, active) |

**Own cities.** The further complaint of AC-02 is published into its own city D, so city A stays the dataset. AC-05 uses city E: publish facts for South, `Snow`, Roads and one random unit and district; then through the admin API add `Snow`, add and delete `Empty`, delete the first `Snow`, add `Snow` again, rename Roads to `Streets`; then `showDistrict(South, false)`. Poll the internal structure until all of it shows, and only then make the first analytics read of city E. The random unit gives AC-05 its `unknown` rows (`risk.md` R-5 says the API cannot do this; it can, by publishing). AC-07 then closes city E and reads its structure again.

**Clock.** The analytics test clock keeps running but is set back nine months (`2026-03-30`). A structure remembered before that move never ages. So change the catalog before the first read of a city, or move the clock forward. Reset in `afterAll`.

**Project.** New `analytics-breakdown` (`bd.spec`, `fullyParallel: false`, added to `testIgnore` of `api`): `catalog-sync` → `analytics-breakdown` → `analytics-statistics` → `analytics-outage`. It runs before `stats.spec`, which leaves the history `INCOMPLETE`. A separate file keeps each under 500 lines. `TESTING.md` section 4 must then name both files that move the clock.

**Read time.** `fillCity` takes the ten real units and their districts from the structure (today one random unit). After the unfiltered series, 100 reads with one district and one department; assert non-zero filtered counts, all 200, 95th of each series under 500 ms.

**Route (AC-07).** 200 with hidden and deleted items, only that city's IDs; 401 without a token and with each of the four others; unknown city 404. In `gateway-bypass.spec.ts`: the new token gets 401 on `units`, `file-limits`, `submission-rules`, a public list and one admin route, and the gateway has no path to the structure.

6 new API tests, all in `bd.spec`.

## 5. Present tests that change by design

None loses an assertion; each follows a changed contract.

| File | Change | Why it is not weakening |
|---|---|---|
| `stats.spec` AC-03 | `FIELDS` gains `breakdown`; "the only ID is the city" becomes "city, its districts and departments, and nothing else"; row fields listed exactly; filters added | D-6 replaces that sentence. Still an exact set |
| `stats.spec` AC-01, AC-07, NFR-01 | Load with mapped units; `PREPARING` also has `breakdown` `null` and refuses a wrong filter; real units | Same figures, more assertions |
| `statistics-pages.stories.tsx` `FuturePeriod`, `WrongPeriod`, `CityOfAController` | The 400 answer must carry `errors: [{ field: 'period' }]` | Spec 4.6: removal by named field, not by status. Without the field they would turn red, correctly |
| `statistics-states.stories.tsx` `Keyboard`, `KeyboardOnPhone` | New Tab stops: two fields and the row buttons before `Refresh` | Every old stop is still asserted, in order |
| `AS/src/settings.spec.ts` | `NAMES` gains two; the three tokens get distinct values instead of one `x` | The new rule refuses equal tokens |
| `CS/src/settings.spec.ts` | `CALLERS` five, pairs 6 to 10, title "four" to "five" | More pairs checked |
| `AS` `summary.spec.ts`, `test/contract/provider.spec.ts` | Store stand-in returns pairs, not city figures | Shape of the port |

Other exact lists, stand-ins and typed objects to touch (searched; the menu does not change, so `home`, `header`, `frame` and `help-pages` stories stay):

- Every `AnalyticsSummary` literal needs `breakdown`: `story-data.ts`, `GW/test/contract/analytics-stub.ts`, both consumer specs.
- `CS/test/integration/harness.ts` `TOKENS` and `createCatalogApp`: this harness **also runs the provider contract test**, so it must work, not only type-check.
- `API/gateway-bypass.spec.ts` (the list of catalog internal reads), `log-scan.spec.ts` (secret list gains `CATALOG_ANALYTICS_TOKEN`), `tests/api/stack/env.ts`, `.env.example`.
- `tools/backup/test/support/system-env.ts` `TOKENS` (also read by the speed tool).
- `AS/test/integration/history-stand-in.ts` `readerSettings` and `harness.ts`, `tools/backup/test/support/statistics.ts`: **type-checked only, never run**. Type checking does not see a missing variable.
- `packages/i18n` `uk` and `en` statistics files together; contracts generated types (`check:generated`).
- Unchanged: look pictures (none show `/statistics`; 11h), `tests/perf/speed/reads.ts`, `scripts/check-upgrade.mjs`, matrix.

Any other red test is a finding, not an edit.

## 6. May be claimed only in part

| AC | Claim only | Not shown |
|---|---|---|
| AC-06 | Rules with stand-ins and a set clock; shape by pact | A real `catalog-service` or `geo-service` stopped or hanging in a running system; the gateway's 5 s |
| AC-07 | Settings readers and `completeEnv` refuse or add; no token in the logs of one API run | A real process refusing to start; `pnpm env:start` on an existing installation; `facts:rebuild` run without the settings |
| AC-08, AC-05 (page) | The page with typed stand-in answers | That the server's answer and the page meet in a browser |
| AC-09 | Simulated sign-in, memory router | Real reload, return, back button |
| AC-10 | States in stories | Late answers of a real network arriving out of order |
| AC-NFR-01 | One run on one machine, 100,000 complaints, two query shapes | Other pairs, load mix, larger volume (11h) |
| AC-NFR-02 | axe, roles, names, widths, spacing, forced colours, focus | Screen reader speech; "no meaning by colour" beyond one text colour and words for marks |

## 7. Deliberate breaks (P1)

Each is made once by hand, seen red, reverted. No retries.

| AC | Break | Red in |
|---|---|---|
| AC-01 | Submitted by present unit; closing by present district; overdue by first unit; a unit without a match dropped from the city sum | `bd.spec` AC-01 (the last also `breakdown.spec`) |
| AC-02 | Filters joined by "or"; submitted district taken from the first unit's district; department filter not applied to district rows; `none` includes unknown units | `bd.spec` AC-02, `breakdown.spec`; the last `bd.spec` AC-05 |
| AC-03 | A unit ID left in the answer; executor admitted when `departmentId` is given | `stats.spec` AC-03, `access.spec` |
| AC-06 | Cache dropped after 5 minutes; failure remembered as an empty structure; filtered read falls back to city figures; questions asked one after the other; no 30 s pause; structure cache keyed for all cities | `city-structure.spec`, `summary.spec` |
| AC-08 | District table kept under the district filter; period-before column added; a dash drawn as `0.0%`; focus not moved after choosing by name | `January`, `ChooseByRowThenField` |

P2, cheap to try once: the removal rule back to "any 400 removes the period" (`RefusedDistrict` red).

## 8. Regression scope and commands

Mains power, `caffeinate -u -i -s`, `pnpm dev` stopped before any API run, `pnpm infra:up` once before contract and API. **Only one API run at a time** (fixed ports, one broker space). Durations are not measured here.

Build loop, each meant to stay near a minute:

```bash
pnpm --filter analytics-service test:unit
pnpm --filter catalog-service test:unit
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/i18n test:unit
pnpm --filter service-portal test:unit
node --test scripts/*.spec.mjs && pnpm --filter api-tests test:unit
pnpm --filter backup --filter perf-tests test:unit
pnpm test:contract
pnpm test:storybook statistics
```

Single API projects (11b ran one project alone this way):

```bash
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-breakdown --no-deps --workers=1
pnpm --filter api-tests exec playwright test --project=setup --project=analytics-statistics --no-deps --workers=1
pnpm --filter api-tests exec playwright test --project=setup --project=api --no-deps gateway-bypass permissions root.setup
```

Run `prepare:stack` again before each. `stats.spec` takes longer than a minute (the 5-minute chain and the volume test).

Gate, once before acceptance and again before sign-off only if code changed:

| Step | Together | Alone |
|---|---|---|
| 1 | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` | |
| 2 | `pnpm test:contract` beside `pnpm test:storybook` | |
| 3 | | `pnpm test:api` |

- A run with skipped tests (a red earlier project) is not a pass. A pair red only when paired is run singly and the cause recorded.
- Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.
- At risk: `stats.spec`, `analytics-outage` (dead-letter queue, order), catalog projects (new token), `gateway-bypass`, `log-scan`, statistics stories, `env.spec`.

Specialist passes, from `risk.md` section 2, no browser and no integration test: security (AC-03, AC-07 results, direct calls to 4005 and 4008, reading of guard, per-city cache and query key); performance, narrow (the NFR-01 data: `EXPLAIN (ANALYZE, BUFFERS)` of the grouped statement, one statement per request, both sources asked at once; no speed run); accessibility (code and Storybook only).

## 9. Problems, gaps and what stays unproven

**Problems in the criteria and spec (not edited).**

1. AC-NFR-02 asked for a value chosen by key, which a `play` cannot do in a native `select`. Reworded before approval: the fields are the browser's own lists and are reached by keyboard. No new check in `packages/ui/.storybook`. Choosing by key stays unproven (M-6 of the 11b backlog).
2. AC-09, wording of the removed value: corrected before approval.
3. Spec 5.6, the test clock: corrected before approval.
4. Spec behaviour with no criterion, proven by supporting unit tests only: re-read for an unknown filter value and one shared question per city (5.4, the second is a security point of `risk.md`), filter check during `PREPARING` (5.2).

**Unproven.** Section 6, and: 503 "not known yet" of the new route; upgrade of an existing installation; backup and restore with the new settings; figures of one moment (spec 4.4, code review); two inactive rows of one name; data shapes outside the dataset.

## 10. Counts

- New tests: unit 17, contract 6 interactions, API 6, Storybook 17 stories; integration 0, E2E 0.
- Primary layer per AC (12): api 6 (AC-01, 02, 03, 04, 05, NFR-01), api with unit 1 (AC-07), unit 1 (AC-06), storybook 4 (AC-08, 09, 10, NFR-02).
- Acceptance check: `ui` 0; `automated` 12.
- **E2E budget: 0.** Nothing for the Playwright agents.
