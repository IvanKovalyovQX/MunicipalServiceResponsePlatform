# Test plan: stage3-map-prepare (slice 12b-1a)

Base `11bdc79`. Inputs: `spec.md`, `acceptance-criteria.md` (12, not locked), `risk.md`. Layers: unit, contract, API, Storybook. **No integration test is written or run at any stage** (`test:integration`, `test:system`, `test/integration`: only type-correct), no browser journey, look or speed run, no browser tester, no CI. E2E budget 0. No suite was run for this plan. **Nothing may reach the public Overpass server.**

Short paths: `GEO` = `services/geo-service/src`, `GW` = `services/api-gateway`, `AP` = `apps/admin-panel/src`, `CT` = `packages/contracts`, `API` = `tests/api/src`, `OSM` = `tools/osm-import`, `DBL` = `tools/overpass-double`. New titles start with `stage3-map-prepare AC-NN` and the requirement IDs. Names marked "new" are proposals.

**Read section 8 before locking the criteria.**

## 1. Layer map

Where a row names several layers, they prove different behaviours of the criterion.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | Who may call; no source, unknown city; nothing typed reaches the download | api; contract | Session, roles and saved rows need the stack | `API/permissions/matrix.ts`, `API/gateway-bypass.spec.ts`, new `API/map-update.spec.ts`; pacts | automated |
| AC-02 | One running, one waiting per city, who started, disabled city | unit; api | Rules are pure; the index and 202 need the database | new `GEO/application/map-update.spec.ts`, `GEO/infrastructure/migrations.spec.ts`; `API/map-update.spec.ts` | automated |
| AC-03 | Report figures equal what publishing does | api; unit | Only a real publication proves equality | `API/map-update.spec.ts`; `OSM`-moved `GEO/map-import/publish.spec.ts` | automated |
| AC-04 | District marks, moved, up to date, quality, dates | api; unit | Geometry needs PostGIS; `RETURNED` and hand-edited are a pure rule | `API/map-update.spec.ts`; new `GEO/domain/map-report.spec.ts` | automated |
| AC-05 | Failure codes, clean-up, limits, value check | unit; api | Limits and bad values need a fake `fetch`; rollback needs the database | new `GEO/map-import/{download,source-check,job}.spec.ts`; `API/map-update.spec.ts` | automated |
| AC-06 | Cancel, time limits, silent or dead process, kill | unit; api | Only `Clock` and a fake runner give these; a real kill is seen by the stand-in | new `GEO/domain/map-update.spec.ts`, `GEO/map-import/supervisor.spec.ts`; `API/map-update.spec.ts` | automated |
| AC-07 | Expired and out of date | unit; api | 168 h and the data version are pure; the command is real | `GEO/domain/map-update.spec.ts`; `API/map-update.spec.ts` | automated |
| AC-08 | Source columns: migration and command | unit; api | Text of the migration; a real publication | `GEO/infrastructure/migrations.spec.ts`, `GEO/map-import/source.spec.ts` (new); `API/map-update.spec.ts` | automated |
| AC-09 | The move changes nothing | unit; api | Counts, path and import graph are files | moved specs; new `GEO/http-entry.spec.ts`, `GEO/map-import/cache-dir.spec.ts`; present API tests | automated |
| AC-10 | Button, page, states, dialog, polling, help | storybook; unit | Page behaviour; paths and articles are pure | new `AP/map-update.stories.tsx`, `AP/cities.stories.tsx`; `AP/session.spec.ts`, `scripts/help.spec.mjs`, `packages/ui/src/help/articles.spec.ts` | automated |
| AC-NFR-01 | Nothing live changes; rights and connections of the processes | api; unit | Rows need the database; environment and pools are code | `API/map-update.spec.ts`; `GEO/map-import/supervisor.spec.ts`, `scripts/connections.spec.mjs`, new `scripts/map-update-starters.spec.mjs` | automated |
| AC-NFR-02 | axe, 360/1280, keyboard, tables, live text, focus | storybook | They run there | parameters and asserts of the AC-10 stories | automated |

**Placement rules applied:** rules in unit; consumer and provider shape in contract; stored state and access in API; page behaviour in Storybook. No check is planned twice. Roles are proven by the matrix only; the new API file does not repeat them.

## 2. Seams the build must give

| Seam | Why |
|---|---|
| `GEO/domain/map-update.ts`: `stateOf(stored, facts, now)`, facts = lease, mark present, newest release, data version | AC-06, AC-07 without a database |
| `GEO/domain/map-report.ts`: pure `districtMarks(rows)` and `isUpToDate(report)`; SQL only gives the rows (`live?`, `staged?`, `manuallyEdited`, `status`, `sameOutline`) | `RETURNED` and hand-edited (AC-04) cannot be unit-tested inside SQL |
| `downloadCity` options: `fetch`, `wait`, layer and total limits, `check`, `redirect`, logger; it returns the data date besides the elements | Retries wait up to 390 s with `node:timers/promises`; 256 MiB cannot be built in a unit test, so the constants are asserted and small limits are injected |
| Supervisor with a store, a runner (`spawn`, `kill`), a session killer and `Clock` | AC-06 without processes |
| Job environment as a pure function `jobEnv(parentEnv)` | AC-NFR-01 |
| `publish.ts` exports the matching and predicate texts; counting imports them | AC-03 "one copy" |

**Stand-in** (`DBL`, port `PORTS.overpass` = 4098, `127.0.0.1` only). `POST /api/interpreter`, form field `data`. It knows the four queries of `overpass.ts`: districts (`rel(...)[boundary=administrative][admin_level=N]`), streets (`way(...)[highway~`), areas (`[leisure~`), buildings (`[building]`). The area ID is `3600000000 + relation`; **for buildings it is the district's relation, not the city's**, so a registration is `{ relation, level, date, districts, streets, areas, buildings: { [districtId]: [...] } }`. Every answer has `elements` and `osm3s.timestamp_osm_base`. An unknown query or ID is 400, never an empty answer. Test control: `PUT /control/{relation}` (data, or status, redirect, hold), release of a hold, `GET /control/requests` (queries in order, and whether the caller closed the connection).

## 3. Titles and content

### Unit

| File | Title (after `stage3-map-prepare `) | Content |
|---|---|---|
| `domain/map-update.spec.ts` | `AC-06 ADM-01: time, lease and order of the rules` | 60 min minus 1 s / exactly, `QUEUED` and `PREPARING`; expired lease; timed out wins over interrupted; stored end states unchanged; silent after 30 s |
| | `AC-07 ADM-01: a report expires at 168 hours and goes out of date` | 168 h minus 1 s / exactly; mark gone; newer release; data version raised; failed and cancelled never become either |
| `application/map-update.spec.ts` | `AC-02 AC-01 ADM-01: when a start is refused` | Order 404, no source, running (same and other city), waiting report with changes; up to date, expired, out of date do not block; a dead one is stored as failed first |
| | `AC-06 ADM-01: which update can be cancelled` | `QUEUED`, `PREPARING`, `READY` with no process; other ID 404; other state, derived ones too, 409 |
| `map-import/supervisor.spec.ts` | `AC-06 AC-NFR-01 ADM-01: the parent ends a job` | Guarded take (second process gets nothing); sign and lease each poll; cancel, 60 min and stop kill and end sessions by `application_name`; stop writes `INTERRUPTED`; no result is `INTERNAL`; nothing restarts; `--max-old-space-size=4096`; job settings 10 min, 60 min, 5 s; `jobEnv` has exactly database, `OVERPASS_URL`, folder, `PATH` |
| | `AC-06 ADM-01: only the holder makes a report` | Text of the update: holder, `PREPARING`, live lease, 60 minutes |
| `map-import/job.spec.ts` | `AC-05 ADM-01: staging, refusal and report are one transaction` | Fake client: `try` lock loop sets "waiting"; `DISTRICT_EMPTIED` and `NO_DISTRICTS` roll back; no `district` with a boundary after staging is `NO_DISTRICTS`; logs and state hold codes only |
| `map-import/download.spec.ts` (all URLs `.invalid`) | `AC-05 ADM-01: which source gives which code` | 500, 302 with `manual` (one call), `remark` and broken JSON after the retries with a fake `wait`, 101 districts before any building query, one layer over, all layers over, abort without retry; without the options the old behaviour |
| `map-import/source-check.spec.ts` | `AC-05 ADM-01: values of the source` | Non-numeric, zero, unsafe ID; tag of 255 passes, 256 fails; non-string tag; lat and lon out of range |
| `domain/map-report.spec.ts` | `AC-04 ADM-04: marks of a district` | `NEW`, `RENAMED` by `uk` or `en`, `RETURNED`, `DISAPPEARING`, `BOUNDARY`; a hand-edited one never disappears; up to date |
| moved `publish.spec.ts` | `AC-03 ADM-01: the count and the merge use one matching and one predicate` | The present test stays; counting statements contain the exported texts and write no live table |
| `map-import/source.spec.ts` | `AC-08 ADM-01: the command fills an empty source only` | Statement ends `AND osm_relation_id IS NULL`; a city without the fields (seed) writes nothing |
| `infrastructure/migrations.spec.ts` | `AC-08 AC-02 NFR-07: 0004 only adds` | Text: both-or-neither and positive check, Kyiv 421866 and 10, no `version`, unique index for `QUEUED` and `PREPARING`, nothing dropped; `when` 1798416000000 |
| `http-entry.spec.ts` | `AC-09 AC-NFR-01 ADM-01: the HTTP process reaches no import code` | Walk the imports from `main.ts`: no `map-import/`, `@aws-sdk/*`, `node:child_process`. From the job entry: no `tiles.ts`, no `@aws-sdk/*` (so no map file can be written). The walker must find a known import, so it cannot pass empty |
| `map-import/cache-dir.spec.ts` | `AC-09: the download folder is where it was` | `<repo>/.cache/osm/<name>` |
| `api` specs beside the controller | `AC-01 ADM-01: IDs and the answer` | Bad IDs 400; `no-store`; `startedByMe` false for another actor |
| `AP/session.spec.ts` | `AC-10 ADM-01: the address of the page is kept through sign-in` | `/cities/{id}/map-update`; a longer path gives `/` |
| `scripts/map-update-starters.spec.mjs` | `AC-NFR-01: every starter runs the import process, none with the public server` | `geo-service` `dev`, API `services.ts`, backup test services, perf, human name it; the last three give a loopback `OVERPASS_URL` (or the usual one) and their own folder |
| `scripts/connections.spec.mjs` | present title plus `AC-NFR-01` | `openImportPool` 2, the job's `pg.Client` 1 as a constant, sum **125** |
| `scripts/help.spec.mjs` | `AC-10 DOC-03 DOC-05: the map update article` | Both languages, spec 4.9 sentences, bullet in "Cities" / "Міста" |

`tools/backup/src/domain/content-types.spec.ts` reads `tiles.ts` at its new place.

### Contract

`CT/openapi/api.yaml` 0.20.0, additions only; `internal.yaml` unchanged.

| Pact | Interactions |
|---|---|
| `admin-panel` to `api-gateway` | state with report and failure; start 202 and 409; cancel 200 and 409 |
| `api-gateway` to `geo-service` | the three routes |
| Providers | `GEO` `test/contract/provider.spec.ts`; `GW` `provider.spec.ts`; `GW` `app.spec.ts` with the three routes in `CITY_ADMIN_ROUTES` and a bad `updateId` |

### Storybook (`AP/map-update.stories.tsx`, new `map-update-story-kit.tsx`)

Mocked answers only. Each story runs in `uk` and `en`; the runner already does axe and overflow at 360 and 1280.

| Story | Asserts |
|---|---|
| `NoSource`, `NoUpdate`, `OtherCityRuns`, `OtherCityRunsWithReport`, `Queued`, `Silent`, `Preparing`, `OtherImport`, `Ready`, `UpToDate`, `Cancelled`, `Expired`, `OutOfDate` | Text of spec 4.8 and exactly the buttons of spec 4.7; "by you" / "by another"; never a "Publish" button |
| `Failed` (one story per code) | The reason; `DISTRICT_EMPTIED` names the districts |
| `Disabled` | Note, Start works |
| `Report` | Named tables with column and row headers; every mark as text; unknown data date; old name "{{uk}} / {{en}}" |
| `Start`, `CancelByKeyboard`, `DialogDismissed` | Request without body; dialog first; focus on heading after a used button goes, on the opener after dismissal |
| `StartRefused`, `CancelRefused409`, `CancelGone404`, `Unavailable503`, `ReadFails` | Text, new read of the state, "Try again" |
| `Polls`, `StopsPolling` | Reads every 5 s while queued or preparing, none after; state text in a live region; focus does not move on a change. Fake timers or an injected interval, **no 5 s waits** |
| `AP/cities.stories.tsx` | A "Map update" link for enabled and disabled; tabs unchanged |

## 4. API tests

New `API/map-update.spec.ts`, in `CHANGE_CATALOG` (project `catalog-sync`), `mode: 'serial'`, helper `API/fixtures/map-update.ts`.

**Stack changes** (`tests/api/stack`): `OVERPASS_URL=http://127.0.0.1:4098/api/interpreter`, `MAP_UPDATE_DIR=tests/api/test-results/map-updates` (emptied by `prepare.ts`), `MAP_UPDATE_POLL_SECONDS=1`; services `overpass-double` and `geo-import`. `geo-import` has no `url` (Playwright 1.66 starts such a server and does not wait), so `beforeAll` polls until `processAnswers`.

**No public server** (three guards): `env.spec.ts` requires `stack.OVERPASS_URL` to be a loopback address with the stand-in's port and different from `.env.example`, and the folder to be under `test-results`; the helper that runs the command passes `{...process.env, ...stackEnv()}` and throws unless the URL is loopback (the workers have loaded `.env`, which names the public server; `--env-file` does not override a set variable); every unit URL is `.invalid`.

**Own cities and the one running update.** Only this file starts an update, and it is serial, so the platform slot has one user; every test ends its update (cancel, fail or publish). The permission matrix runs earlier, in project `api`, and its calls start no job (seeded city, 409 and 404). City M is made per run by the command: UUIDs, relation and OSM IDs at random, **name of letters only**, `OSM_CITIES_DIR` in a temporary folder. The second city is `ownCity()` with the two source columns set by SQL; its update is always cancelled at once. `afterAll` cancels, disables both cities and removes `.cache/osm/<name>` and `.cache/osm/tiles-<id>`. No other city is written.

**Data.** Edition 1 = `testCityElements(random)` split by district for the stand-in. Edition 2 as in the criteria (new house 10 at about 300..330 east, 340..358 north: off every street and outside the park).

| # | Title (after `stage3-map-prepare `) | Content | Jobs / commands |
|---|---|---|---|
| 0 | `beforeAll` | Stand-in data, publish M, second city, second platform admin (`activeStaff`) | 0 / 1 |
| 1 | `AC-01 ADM-01: a city without a source` | Seeded `hasSource` false, start 409, no row; unknown city 404 | none |
| 2 | `AC-02 AC-06 AC-NFR-01: one update, and cancel stops it` | M disabled; hold; start with a body `{url}` (202 within 5 s, stand-in is the one asked); both 409; other admin `startedByMe` false; `runningElsewhere`; cancel 200; connection closed and no new request in 10 s; second cancel 409, random ID 404; live rows and public answers equal | 1 / 0 |
| 3 | `AC-04: the same data is up to date` | Edition 1: `upToDate`, zeros, five quality figures, both dates; the next start is 202 | 1 / 0 |
| 4 | `AC-04: a renamed and a new district` | One edition: East "Eastern District" and "Північний район"; `RENAMED`, `NEW`; cancel | 1 / 0 |
| 5 | `AC-04: a moved border` | 250 m: both `BOUNDARY`, moved at least 3 (four West buildings move); cancel | 1 / 0 |
| 6 | `AC-04 AC-07: a district that is gone, then another import` | East absent: `DISAPPEARING`, buildings now 10, hidden 10. Then the command without `--publish`: `OUT_OF_DATE`, no report; the next start is 202 | 1 / 1 |
| 7 | `AC-05: failures leave nothing behind` | 500; redirect to a path with a marker (no request there); no districts; no buildings of East (`DISTRICT_EMPTIED` names East). Each: code, staged and live rows equal, folder gone within a poll, marker in no answer or log. Then no streets: `READY`, streets hidden 10; cancel | 5 / 0 |
| 8 | `AC-03 AC-02 AC-07 AC-08: the report is what publishing does` | SQL: one East building `HIDDEN`, another hand-edited. Edition 2: buildings now 19, added 1, returned 1, hidden 1, changed at least 1, kept 1, after 20; the equation for three types; staged rows marked. M's start 409, second city 202 (cancel it). Publish edition 2 with **another relation** in the city file (same data registered for it). Compare rows before and after: created, updated, hidden totals equal the report; the hand-edited row untouched; stayed objects keep IDs, house 1А too; `OUT_OF_DATE`; stored relation and level unchanged | 2 / 1 |

Also: matrix gets the three operations (platform admin: read 200, start 409 on `CITY_A`, cancel 404); bypass gets the paths, counts 2 to 5 (two places), and replaces every `{...}` in the geo block.

**Never `503`, `429`, `502`, `504` or a `remark` in the stand-in during API tests:** the present retries would wait minutes.

**Added run time (estimate, not measured):** 12 jobs at 3 to 5 s, two publications at about 12 s and one staging at about 4 s, setup about 5 s: **70 to 90 s** for the new file, a few seconds for the matrix. Other `catalog-sync` files run beside it, so the suite should grow from about 6 minutes by **1 to 1.5 minutes at most**. If the file takes more than 2 minutes, move "redirect" and "no districts" to unit only (needs an AC-05 wording change).

## 5. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `scripts/connections.spec.mjs` | 125; new opener and the job client | Replaced by the criteria; still exact |
| `API/gateway-bypass.spec.ts`, `permissions/matrix.ts` | New paths and counts | Additive |
| `API/log-scan.spec.ts` | `geo-import.log`, `overpass-double.log` in the exact list | Two new processes are scanned too |
| `tests/api/stack/env.spec.ts`, `env.ts`, `services.ts` | Section 4 | Stronger |
| `packages/ui/src/help/articles.spec.ts` | Article list and `see` of `panel-first-steps` | Replaces the two help criteria |
| `scripts/help.spec.mjs` `stage1-help-admin AC-06` | The expected `see` line gets `map-update` | Still compares the whole text |
| `scripts/help.spec.mjs` `stage3-cities AC-11` | Only if SPEC-ISSUE 10 is not accepted | See section 8 |
| `AP/cities.stories.tsx`, its kit | One more button | Additive |
| `tools/backup` `content-types.spec.ts`; `OSM/test/*` imports | New path | Paths only; integration files type-checked only |

Any other red test is a finding, not an edit.

## 6. Build order

| Step | Work | Parallel |
|---|---|---|
| 0 | Record the list of unit cases of `osm-import` (`pnpm --filter osm-import exec vitest list src`) | Before any edit |
| 1 | The move, **own commit**: compare the list in `geo-service`, paths, `exports`, remove the empty `test:unit` of `OSM`; lint, typecheck, unit | Alone |
| 2 | `CT` 0.20.0 and types | Alone |
| 3A | `GEO` domain and migration tests first, migration, store, API, gateway routes | 3A, 3B, 3C together |
| 3B | Download options and check, job, supervisor, counting, `DBL` | |
| 3C | Help, texts, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `README.md`, `BACKUP.md` | |
| 4 | Panel stories red, then the page; pacts and providers | One owner of the panel |
| 5 | Stack changes (`env.spec.ts` first), starters, then the API file | One API run at a time |
| 6 | Full gate | Last |

## 7. Commands

Mains power, `caffeinate -u -i -s`, `pnpm infra:up` once, `pnpm dev` stopped before any API run. Never two API runs or two Storybook builds at once.

```bash
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm turbo run test:unit --filter=geo-service --filter=api-gateway --filter=@msrp/i18n \
  --filter=admin-panel --filter=@msrp/ui --filter=backup --filter=api-tests
node --test scripts/*.spec.mjs
pnpm test:contract
pnpm test:storybook map-update      # also: cities
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=catalog-sync --no-deps --workers=1 root.setup map-update
# after the move: the present tests on data seeded by the moved code
pnpm --filter api-tests exec playwright test --project=setup --project=api --project=catalog-sync --no-deps map.spec objects search disabled-city
```

Before the review (critical lane), once:

```bash
pnpm lint && pnpm typecheck
pnpm test:unit
pnpm test:contract & c=$!; pnpm test:storybook & s=$!; wait $c; rc=$?; wait $s; echo "contract $rc storybook $?"
pnpm test:api                        # alone
```

A run with skipped tests is not a pass. Not run, to name in the hand-off: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Deliberate breaks** (each once by hand, seen red, reverted):

| AC | Break | Must turn red |
|---|---|---|
| AC-01 | A start reads a URL from the body | API 2 |
| AC-02 | The running check looks at this city only | unit; API 2 |
| AC-03 | Counting of hidden ignores `manually_edited_at` | API 8 |
| AC-03 | `returned` also counted in `changed` | API 8 |
| AC-04 | A hand-edited district is marked `DISAPPEARING` | `map-report.spec` |
| AC-05 | `redirect` is followed | `download.spec`; API 7 |
| AC-05 | A failed job commits the staging | API 7 |
| AC-06 | Cancel writes the state and does not kill | `supervisor.spec`; API 2 |
| AC-06 | The `READY` write drops the holder guard | `supervisor.spec` |
| AC-07 | `>` instead of `>=` at 168 h | domain test |
| AC-08 | The source statement drops `IS NULL` | `source.spec`; API 8 |
| AC-09 | `main.ts` imports `map-import` | `http-entry.spec` |
| AC-10 | Polling continues in `READY` | `StopsPolling` |
| AC-NFR-01 | `jobEnv` copies the whole environment | `supervisor.spec` |
| AC-NFR-02 | Focus is lost after cancel | `CancelByKeyboard` |
| Harness | `OVERPASS_URL` removed from `stackEnv` | `env.spec.ts` |

**Regression scope:** map, object, search, disabled-city, admin-city, matrix, bypass and log-scan API tests; import unit tests; backup content types; help; cities stories; connections; the seed (every API and first start).

**Specialist passes** (`risk.md` 2), by reading code and tests: security, performance, accessibility.

## 8. SPEC-ISSUES and what stays unproven

**All 15 were settled in `spec.md` and `acceptance-criteria.md` before the lock, as worded here (2 as O-14).** They are kept as the reasons. 1 to 4 change behaviour or a figure and should be settled before locking.

1. **Spec 4.6 "returned"** lacks "not hand-edited". `mergeCity` never updates a hand-edited object, so a hidden hand-edited match would be counted and not returned. Wording: "Hidden, not hand-edited live objects that a placed staged object matches".
2. **Spec 4.5 / D-05, hand-edited district missing from the data.** It is not matched, so not "remaining", and not "disappearing"; publication keeps it and hides its buildings, unrefused. Proposed: "**Remaining district:** an `ACTIVE` district that publishing would leave `ACTIVE`: matched, or hand-edited." (Human's word: such a district would then always be refused, because its buildings are not downloaded.)
3. **AC-03 as written does not give its figures.** "one active object" and "another" may be any type. Wording: "one active **building** that edition 2 keeps is set `HIDDEN`, and another **building** is marked as edited by hand". "(house 1А included)" cannot be read from a report without objects: "changed at least 1; after publication house 1А has its old ID and the new address".
4. **`NO_DISTRICTS` is checked too early today.** `importCity` checks before staging, and `stageCity` silently drops a district whose outline cannot be built. Wording (spec 5.2): "no district has a boundary **after staging**". Also 5.5 "nothing is silently dropped" is false of `parseOverpassResponse`, which drops a malformed element: "the new check drops nothing".
5. **AC-06.** A `QUEUED` state lasts at most one poll, and the API stack cannot stop or silence the import process. Wording: "Observed by: unit (every state, `QUEUED` included; silent, lease, 60 minutes, no result, stopped); API (cancel while preparing, no further request)". "after each a start is 202 for any city with a source" needs "and no waiting report with changes".
6. **AC-NFR-01.** Expired and interrupted cannot be reached by API without writing the database, and rows cannot show that no file was written. The Then also reads "rows of the city's name, ...". Wording: "the `city` row (name, boundary, status, language, version) and the ... rows are equal. Observed by: API (report, cancelled, failed); unit (expired and interrupted are derived reads that write nothing; the job has no storage key and imports no tile code)".
7. **AC-08 "cities without a source in their file have none".** The command needs a relation in every file to download; only the seed has none. Wording: "the seeded cities have none". The fill of an existing Kyiv row is proven by the text of the migration only: say "Observed by: unit (text)".
8. **AC-01 "a start accepts no address or query"** does not say what a sent body does. Wording: "the operation has no request body, and a body that is sent changes nothing".
9. **AC-07 "the command stages or publishes".** After a staging the report is already out of date, so one report cannot show both. Wording: "each on a `READY` report"; the publication is observed in the AC-03 flow, a newer release alone by unit.
10. **Spec 4.9 turns a present test red.** `stage3-cities AC-11` requires the sentence "The pages of a disabled city are closed in the panel." Proposed: keep it and add the next sentence "The map update stays open for it." / "Оновлення мапи для нього доступне." The new bullet must be in the section "Cities" (list of buttons), not in "Choose a city", or `stage1-help-admin AC-06` fails. That test and `articles.spec.ts` still change for `see`.
11. **Spec 5.6, the command in the stack.** It can write into another database (`GEO_DATABASE_URL`) and read other city files, but **not into another folder**: `cacheDir` is fixed at `.cache/osm/<name>`, shared with development, and tiles go to the development `TILES_BUCKET`, which the stack does not override (the seed does this today). The name must match `^[a-z-]+$`. Proposed addition: "the name is letters only; the test removes its two cache folders; its tiles stay in the bucket".
12. **Spec 5.6 / G-2.** "differs from development" is too weak. Wording: "`env.spec.ts` demands a loopback address".
13. **Spec 5.2, an expired report keeps its download for ever:** `EXPIRED` is never stored, so the stored state stays `READY`. Proposed: "while its update is `QUEUED`, `PREPARING` or `READY` **and less than 7 days old**". Add a unit case if accepted.
14. **AC-04 "East `DISAPPEARING` with its objects counted as hidden".** A street section at the border may match one of West. Wording: "with all its buildings counted as hidden".
15. **Spec 4.7.** "Another city runs" and the state rows both apply. Wording: "while another city runs, there is no Start in any state; the state and its text stay".

Checked and correct: the database is PostgreSQL 18 (pinned image), so `transaction_timeout` exists (other services use it) and `client_connection_check_interval` too; `osm_import` tables stay after a restore (only their data is excluded); 122 + 2 + 1 = 125; a 500 and a redirect are not retried; the job takes no lock that a city change waits on (no foreign key to `city`).

**Cannot be proven with the allowed tests:** `risk.md` section 5 and spec 7.2 stand. In addition: `pg_terminate_backend` and the job's database settings on a real server; a real `QUEUED` cancel and a silent process; the heap limit; `pnpm dev` starting both processes; the start of the backup, perf and human systems (text checks only).

## 9. Test data and environment

Local disposable stack only (`*_api` databases), Docker for tiles. New settings: the three of section 4, not required outside tests. No new role or flag; the second platform admin is made by the test. No credentials in code. The stand-in data is synthetic.

## 10. Counts

- Primary layer per criterion (12): unit 3 (AC-05, AC-06, AC-09), api 6 (AC-01, AC-02, AC-03, AC-04, AC-08, AC-NFR-01), storybook 2 (AC-10, AC-NFR-02), unit 1 (AC-07); so **unit 4, api 6, storybook 2**; contract, integration, e2e, acceptance-only 0 as primary.
- Acceptance check: `ui` 0, `automated` 12 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
