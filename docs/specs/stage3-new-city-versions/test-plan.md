# Test plan: stage3-new-city-versions (slice 12b-2d)

Base: `main` at `3f3a99f` with the uncommitted 12b-2c. Inputs: `spec.md`, `acceptance-criteria.md` (11, locked), `risk.md` (standard). O-1 to O-7 are approved as recommended. Layers: unit, contract, API, Storybook. **No integration, system, browser journey, WebKit, look or speed test is written or run** (`test/integration` stays type-correct only), no browser tester, no CI. E2E budget 0. Nothing was run for this plan. It is planned from the spec, so function, parameter and file names may differ.

Short paths: `GEO` = `services/geo-service/src`, `IMP` = `GEO/map-import`, `CLI` = `tools/osm-import`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`. New titles start with `stage3-new-city-versions AC-NN` and the requirement IDs; where a test proves only a part, the title says which in brackets. "Renewal" is `pnpm map:import --panel-cities`.

## 1. Layer map

Where a row names several layers, each proves a different behaviour.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Acceptance check |
|---|---|---|---|---|---|
| AC-01 | A publication from the panel saves its data in `city-<id>` | api; unit | The import process and real folders; name and move rules | new `API/new-city-versions.spec.ts`; `IMP/publication.spec.ts`, `saved-data.spec.ts` | automated |
| AC-02 | Renewal of open, waiting and disabled cities, twice | api; unit | IDs, search, catalog and staff need the stack; what is passed on is a call | same API file; new `IMP/panel-cities.spec.ts` | automated |
| AC-03 | Who is not renewed; nothing to do; usage | api; unit | The choice of cities is SQL; other flags are a rule | same | automated |
| AC-04 | Missing, broken, insufficient data | unit; api | Every case is a file rule; "map and search as before" needs the stack | `panel-cities.spec.ts`; API file | automated |
| AC-05 | One failure leaves the others; refusals of O-7; `env:start` | unit; api | Failures are faked; the district counts are SQL; script text | `panel-cities.spec.ts`; API file; `scripts/map-update-starters.spec.mjs` | automated |
| AC-06 | A report without changes, current and outdated | api; unit; storybook | Publication and audit are real; the rule; the buttons | API file; `GEO/domain/map-report.spec.ts`, `IMP/job.spec.ts`; `AP` stories | automated |
| AC-07 | The command refuses a taken boundary | api; unit | Real command against a panel city; city states need fakes | API file; `IMP/import-city.spec.ts`, `command.spec.ts` | automated |
| AC-08 | With `--if-missing`; the repeat under the lock | api; unit | Exit status is real; a race only as order of statements | same | automated |
| AC-09 | The notice and `mapOutdated` | storybook; api | Page behaviour; the field from the real release | new `AP/map-outdated.stories.tsx`; API file | automated |
| AC-10 | Help | unit | Pure text | `scripts/help.spec.mjs` | automated |
| AC-NFR-01 | axe, 360 and 1280 px, keyboard | storybook | They run there | AC-09 and AC-06 stories | automated |

**Placement rules applied:** file, choice, failure and message rules in unit; SQL-dependent behaviour, the real command and what is stored in API; page behaviour in Storybook. The five data cases of AC-04 are all unit; the API repeats three broken folders in one run and a missing one once, because each run is slow.

## 2. Tests below the API

Titles are after `stage3-new-city-versions`.

### Unit

The developer keeps the mode a function that takes the list of cities, the work for one city, the "is it still outdated" read and the output, and keeps the cities' own database connections outside it. Without that, AC-05 has no unit layer.

| # | File | Title | Content |
|---|---|---|---|
| 1 | `IMP/saved-data.spec.ts` | `AC-01 (folders) ADM-01 D-02: a city without a name is saved by its ID` | Real folders: `city-<uuid v4>` is accepted by the move, old layers gone, mark last; `.next`, `.old`; a download name wins over the ID; `../x` and a bare UUID still refused; the stop-after-each-step loop also for the ID folder |
| 2 | `IMP/publication.spec.ts` | `AC-01 (statements only) ADM-01: every panel publication writes the mark` | Without a download name `mark` is a step and `isSaved` true; removed download still gives `isSaved: false` |
| 3 | new `IMP/panel-cities.spec.ts` | `AC-02 (what is passed on) ADM-01 D-01 D-08: saved data, the old origin, no name` | Temp folders, fake publisher, `fetch` stubbed to count: elements from the files only; `updateId`, `dataDate` kept; **no `downloadName`**; `decidedOn` is the release read for this city; mark then names the new release; a second run on the result does the same; no audit statement |
| 4 | same | `AC-04 (every case) ADM-01 D-04: nothing is asked for and nothing changes` | Table: no folder, no mark, mark of another city, of another release, each layer missing, one unreadable, data still only in the work folder; and one extra layer asked by a mocked `cityLayers` (the "later version" case). Each: exact WARNING of spec 4.2, publisher not called, `fetch` not called, folder listing and bytes unchanged |
| 5 | same | `AC-05 (one failure) ADM-01 D-03: the next city goes on` | First city throws in turn: no districts, district gone, district emptied, no object, lost connection, tiles, storage, "published while waited". Second is renewed; second warning text with `({error})` and the repeat; run resolves; summary holds both numbers; each city named **before** its work; a city no longer outdated at the re-read gets no warning; a failed list read rejects |
| 6 | same | `AC-03 (the rule of the choice and the words) ADM-01: nothing to do, and no other flag` | Empty list: the one line. Flags with a name, `--publish`, `--refresh`, `--if-missing`: refused before any read. The list statement asks for no download name, `update_id` set and the old version, in no state filter |
| 7 | `GEO/domain/map-report.spec.ts`, `IMP/job.spec.ts` | `AC-06 (the rule only) ADM-01 D-05: an outdated map is never up to date` | Zero changes: current release `upToDate: true`; release below `MAP_DATA_VERSION` false; no release as now. The job reads the version of the newest release. A city with a download name gives the same (AC-06 for K) |
| 8 | `GEO/application/map-update.spec.ts`, `api/map-update.controller.spec.ts` | `AC-09 (the answer only) ADM-01: the field is there only for an outdated map` | Outdated `true`; current and no map: property absent, not `false` |
| 9 | `IMP/import-city.spec.ts` | `AC-07 AC-08 (statements only) ADM-01 D-07: a first map is refused under the city-admin lock` | Fake client: no release and another city has the relation: refused; lock `city-admin` taken before the check and inside the transaction, no `COMMIT`/`release` before it; no `map_release` insert. Added between the first check and the commit (first answer empty, second one not): refused. A city with a map, and a city without a relation: no refusal. Every state and level of the other city refuses |
| 10 | `IMP/command.spec.ts` | `AC-07 AC-08 (the command) ADM-01 D-07 O-2: a person gets an error, env:start a warning` | Refusal before `importCity` and before `fetch`, also without `--publish`; exact text with `{Other} ({id})`; with `--if-missing` `WARNING: ` and resolves; also when `importCity` throws the refusal on a first import; any other failure of a first import still rejects |
| 11 | `scripts/map-update-starters.spec.mjs` | `AC-05 (the text of env:start only) ADM-01 G-7: the renewal is between Kyiv and dev` | `&& pnpm map:import kyiv --if-missing --publish && pnpm map:import --panel-cities && pnpm dev`; the start of `CLI` has the 4 GB heap of `JOB_HEAP_MB` |
| 12 | `packages/i18n/src/complaint-texts.spec.ts` | `AC-09 (the text only) NFR-01` | Add the row of spec 4.5 to the "Map update" group. **The spec table is key, uk, en; the group expects key, en, uk: swap** |
| 13 | `scripts/help.spec.mjs` | `AC-10 (the help only) DOC-03 DOC-05: after a new version` | Both languages: the section of spec 4.9 word for word, right before the cancel section; the rest equals the present approved text. `packages/ui/src/help/articles.spec.ts` checks the bold names |

### Contract

No new pact: no other service reads the field. `api.yaml` 0.24.0 with optional `mapOutdated`; `check:generated`; `CityMapUpdate` is closed, so `expectSchema` in the API tests fails on an undeclared field. The present pacts stay unchanged.

### Storybook (`AP/map-outdated.stories.tsx`, `uk` and `en`)

Uses `map-update-story-kit.tsx`. Notice texts are written out in the story, not taken from `t()` alone.

| Story | Criteria | Asserts |
|---|---|---|
| `OutdatedOpen`, `OutdatedWaiting`, `OutdatedDisabled` | AC-09 | The sentence of spec 4.5 beside the other notices |
| `OutdatedWithoutSource`, `Current` | AC-09 (O-3) | No sentence |
| `GoneAfterPublication` | AC-09 | Notice, then a `PUBLISHED` reading without the field: gone |
| `ReportWithoutChanges` | AC-06, AC-NFR-01 | `upToDate: false`, all figures 0, no marks: buttons exactly publish and cancel; "Publish map" reached by Tab, dialog opened by keyboard, publish called once; no "nothing has changed" |
| `CurrentReportWithoutChanges` | AC-06 | "The map is up to date", only start (extend `UpToDate` if simpler) |
| `LongNotice`, `LongReportWithoutChanges` | AC-NFR-01 | 80 characters, 360 and 1280 px, no sideways scrolling; axe, no opt-out |

## 3. API tests

New `API/new-city-versions.spec.ts`, `mode: 'serial'`, timeout 300 s (`beforeAll` 600 s). New Playwright project `new-city-versions`, `fullyParallel: false`, **`dependencies: ['new-city-staff']`**; add the file to `testIgnore` of `api`; `log-scan` depends on it instead. Serial for two reasons: one map update on the platform, and the renewal takes **every** outdated panel city of the shared database.

**Fixtures**, new `fixtures/panel-renewal.ts`:
- `renew(flags)`: runs `pnpm --filter osm-import start --panel-cities` as `mapCity().run` does, with `stackEnv()`, and **throws unless the host of `OVERPASS_URL` is `127.0.0.1`**. Returns code and output.
- `age(id)`: sets `data_version = 1` on the newest release of an own city, asserts one row. `unage(ids)` puts `MAP_DATA_VERSION` back.
- `outdatedPanelCities()`: IDs by SQL. Asserted `[]` before the file ages anything, and equal to the aged own set before each run. Foreign cities are never changed: a difference fails the test.
- `removeSaved(id)`: waits until `test-results/map-updates/<updateId>/release.json` is gone (the move has ended), then removes only `.cache/osm/city-<id>`, its `.next`, `.old` and `tiles-<id>`. No pattern, no listing of `.cache/osm`.

**Data, made by the file only.** O: added, mapped, enabled, one resident complaint. W: added, mapped, not opened, an executor with units (`member` by the platform admin). D: mapped, enabled, then disabled. N: added without map. K: `mapCity()` imported by the command. M: `mapCity()` with no map. A sentinel folder `.cache/osm/city-<random uuid>` with a file and a mark, made and removed by the file. `afterAll`: cancel updates, **`unage` first** (the mode also renews disabled cities), disable, `removeSaved`, `K.close()`, `M.close()`, assert that the sentinel is unchanged, then remove it.

| # | Title | What it holds |
|---|---|---|
| 1 | `AC-01 ADM-01 D-02: each publication keeps its data` | Within 30 s, O, W, D: layer names and hashes equal what was served, mark = city and newest release, `osm_download_name` null. O publishes `secondEdition`: folder holds that one only. K's folder under its name. `geo-import.log` has no "No map data was saved" line with these city IDs |
| 2 | `AC-07 AC-08 ADM-01 D-07: no second city with the boundary` | M with O's relation: `--publish` and no flag: status 1, exact text; `--if-missing --publish`: 0, `WARNING: ` text. Request count unchanged; no city, district, object or release of M. K run with that relation (served K's data): imported, status 0 |
| 3 | `AC-03 ADM-01 D-03: nothing of others is renewed` | K aged: output is the one line, status 0, no release of K or N, no warning. Then O aged: `--panel-cities` with a name, `--publish`, `--refresh`, `--if-missing`: usage, status 1, no release |
| 4 | `AC-02 AC-09 ADM-01 ADM-10 D-01 D-08: open, waiting and disabled cities, and once more` | O, W, D aged: `mapOutdated: true`, search in O 503. Record live rows without releases, `panel.pagesOf`, accounts' units, complaint, audit rows of geo, catalog and identity for the cities, request count. Run: 0, new current release each with old `update_id` and `data_date`, mark on it, search 200 with the house found before, everything recorded equal, field absent, sentinel unchanged. Age and run again: the same |
| 5 | `AC-06 ADM-01 ADM-10 D-05: a report without changes` | O current, same data: `upToDate: true`, publish 409. O aged and its folder removed: report `upToDate: false`, all figures 0, publish **202** (see section 9), `PUBLISHED`, search 200, folder back with the new release, one more `MAP_PUBLISHED` entry naming the admin. Request count rose (the counter works) |
| 6 | `AC-04 ADM-01 D-04: data that cannot be used changes nothing` | O, W, D aged; copies kept. O no `release.json`, W mark of another release, D `streets.json` cut: run: 0, three exact warnings, no request, no release, `liveRows` and an object window as before, search 503, folders byte for byte as left |
| 7 | `AC-05 AC-04 ADM-01 D-03 O-7: one city fails and the next is renewed` | From the copies: O `districts.json` with no element, D the buildings file of a district emptied (`DISTRICT_EMPTIED`, real counts), W intact. Run: 0, W renewed, O and D "Repeat with pnpm map:import --panel-cities", maps kept, summary 1 and 2. Then O folder removed, D restored: O gets the "not saved" warning, D renewed |

Assert warnings as whole lines with the city's own name. Output of the command may name no other city: assert that in test 4.

## 4. Present tests that change by design

| File | Change | Why it is not weakening |
|---|---|---|
| `IMP/publication.spec.ts` "a city that the command does not know is published, and nothing is saved" | Replaced by unit 2 | D-02 replaces the rule; commit and order stay asserted |
| `IMP/saved-data.spec.ts`, the `downloadName: null` case and the `newestOf` answers | `null` now moves to `city-<id>`; `../beta` and wrong releases stay refused | The refused list stays, plus bare UUID |
| `GEO/application/map-update.spec.ts`, `api/map-update.controller.spec.ts`, `domain/map-report.spec.ts` | The new fact or parameter in fixtures | Same asserts for a current map |
| `complaint-texts.spec.ts`, `scripts/help.spec.mjs` (map-update blocks) | Units 12, 13 | An addition; no expectation removed |
| `API/fixtures/waiting-city.ts` `closeAll`; `afterAll` of `new-city-map`, `new-city-catalog`, and of `new-city-staff` through `closeAll` | Call `removeSaved` for their own cities | Their publications now leave folders in the developer's repository |
| `tests/api/playwright.config.ts` | One project | Additive |

`map-publish.spec.ts`, `command.spec.ts`, the map-update and map-publish stories and the pacts stay unchanged and green. Any other red test is a finding. No new endpoint: the permission matrix is unchanged.

## 5. Deliberate breaks

Each once by hand, seen red, reverted.

| AC / gap | Break | Must turn red |
|---|---|---|
| AC-01 | A panel city gets no mark or no move | units 1, 2; API 1 |
| AC-01 | The move copies over the old folder | unit 1; API 1 |
| AC-02 / G-3 | `downloadName: city-<id>` passed to the publication | unit 3; API 4 |
| AC-02 / G-3 | `origin` dropped | unit 3; API 4 (second run) |
| AC-02 | No mark after the renewal | API 4 (second run) |
| AC-03 / G-2 | The list takes cities with a download name, or without a map | unit 6; API 3 |
| AC-04 / G-2 | Missing data falls through to `downloadCity` | unit 4; API 6 |
| AC-04 | The mark's release is not compared | unit 4; API 6 |
| AC-05 / G-4 | The catch is around the loop, not around one city | unit 5; API 7 |
| AC-05 / G-6 | The emptied-district refusal is removed | unit 5; API 7 |
| AC-05 / G-11 | No second read before a warning | unit 5 |
| AC-05 | `;` in place of `&&`, or the heap flag removed | unit 11 |
| AC-06 / G-8 | `upToDate` ignores the version | unit 7; API 5 |
| AC-06 / G-8 | `upToDate` false for every zero report | unit 7; API 5 |
| AC-07 | Boundary check only before the download | unit 9 |
| AC-07 | Check applied to a city with a map | unit 9; API 2 |
| AC-08 / G-5 | The refusal rethrows with `--if-missing` | unit 10; API 2 |
| AC-09 / G-9 | `mapOutdated` always sent, or never | unit 8; API 4 |
| AC-09 | Notice shown without a source | `OutdatedWithoutSource` |
| AC-NFR-01 | "Publish map" hidden for a zero report | `ReportWithoutChanges` |
| Harness | `OVERPASS_URL` of `.env` passed to `renew` | the guard throws before the command |
| Harness | `age` matches no row | its own assert; API 4 (503 before the run) |
| Harness | `removeSaved` removes `city-*` | the sentinel assert after the removals in `afterAll` |
| Harness | `unage` left out | a second run without `prepare:stack` fails on `outdatedPanelCities()` |

## 6. Risk gaps and what stays unproven

| Gap | Tests | Left without a test |
|---|---|---|
| G-1 (approved, O-1) | unit 13 | An operator following the advice |
| G-2, G-3 | units 3, 4, 6; API 3, 4, 6 | A real raise of the version: SQL stands in, no rule or layer really changes |
| G-4 | unit 5; API 7 | **A really lost connection, tile tool or storage failure**, and that each city has its own connection |
| G-5 | units 9, 10; API 2 | A true race of command and admin |
| G-6 | unit 5; API 7 | Data that a real new version reads differently |
| G-7 | unit 11 (text) | **Memory, disk and time for a city as large as Kyiv** |
| G-8, G-9 | units 7, 8; API 4, 5; stories | none |
| G-10 | unit 1, 4; API 5, 6 | A crash between the steps or between commit and move (O-6), a second computer, a restore |
| G-11, G-12 | unit 5 | Two runs at once; a panel change answering 503 during a renewal (same lock as a publication) |
| G-13 | mark rules (unit 4) | A damaged but readable file is not checked again; shared IDs between stacks |

Also unproven: `env:start` as a whole, the operator's production step, update order and going back, backups, the real Overpass server (guarded, never asked), a screen reader, look pictures (the help picture of `map-update`, if listed, is out of date).

## 7. Test data and environment

Local disposable stack only (`*_api` databases), Docker with `msrp-tippecanoe`, object storage, the Overpass stand-in. No new setting, credential or stub. The renewal writes in the repository's `.cache/osm`; only the folders of section 3 are removed.

## 8. Commands and regression scope

Mains power, `caffeinate -u -i -s`, `pnpm infra:up`, `pnpm dev` stopped before an API run. A, B, C can run together; D alone.

```bash
# A
pnpm turbo run test:unit --filter=geo-service --filter=admin-panel --filter=@msrp/i18n --filter=@msrp/ui
node --test scripts/*.spec.mjs
pnpm --filter @msrp/contracts test:unit && pnpm --filter @msrp/contracts check:generated
pnpm lint && pnpm typecheck
# B
pnpm test:contract
# C
pnpm test:storybook
# D
pnpm --filter api-tests prepare:stack
pnpm --filter api-tests exec playwright test --project=setup --project=new-city-versions --no-deps --workers=1 root.setup new-city-versions
```

Then in D, the same form for `map-publish`, `new-city`, `new-city-catalog`, `new-city-staff`. The gate before the hand-off is `pnpm test:api` alone, which also proves the project order and `log-scan`. A run with skipped tests is not a pass. Name as not run: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:speed`, `test:look`, CI.

**Regression scope:** `map-publish`, `map-update`, `new-city*`, search, `log-scan`; all geo-service unit tests; all admin-panel stories; help and help search.

**Specialist passes** (`risk.md` 2), by reading: security.

## 9. What the criteria ask that tests cannot prove as written

The criteria are locked; these are for the human.

1. **SPEC-ISSUE, AC-06 "publishing answers 200":** the route answers **202** (`api/map-update.controller.ts`, `api.yaml`, every present test), and the spec adds no change to it. The test asserts 202. The rest of AC-06 holds.
2. **AC-04 "a layer the present download never had":** the version is not raised, so only a unit test with a mocked layer list reaches it.
3. **AC-05 "its connection is lost, tiles or storage are unavailable" and "renewed by somebody else meanwhile":** unit fakes only.
4. **AC-06 "the same holds for K" and "the page offers":** K is the unit rule; the page is proven with mocked reports, not against the server.
5. **AC-08, second case:** the order of statements on a fake client, not a race.
6. **AC-09 "after the renewal the notice is gone":** the field (API) and the page (story) apart; no allowed test joins them.
7. The wording of the closing line of a run is not given by the spec: tests assert only the two numbers.

## 10. Counts

- Primary layer per criterion (11), the first one named in the table: api 6 (AC-01, 02, 03, 06, 07, 08), unit 3 (AC-04, 05, 10), storybook 2 (AC-09, NFR-01); contract, integration, e2e, acceptance-only 0.
- New, about: 13 unit entries (1 new spec file), 0 pacts, 7 API tests in 1 new file, 11 stories in 1 new file.
- Acceptance check: `ui` 0, `automated` 11 (owner's rule: no browser testers).
- **E2E budget: 0.** Nothing for the Playwright agents.
