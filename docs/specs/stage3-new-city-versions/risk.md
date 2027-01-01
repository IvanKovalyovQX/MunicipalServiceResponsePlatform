# Risk: stage3-new-city-versions, slice 12b-2d (2027-01-01)

Basis: `reviews/reconcile.stage3-new-city-versions.md` (D-1 to D-9), both BA reports, `docs/app-core/app.md`, the code in the working tree. The spec was not read. Nothing was run. `GEO` is `services/geo-service/src`, `IMP` is `GEO/map-import`, `CLI` is `tools/osm-import/src`. "New mode": the renewal of all outdated panel cities (D-3).

**Lane: standard.** No change of permissions, personal data or money, no migration, no breaking contract change. The weight is data integrity: live maps are replaced with no person's confirmation. It would become critical with a migration or a change of who may publish.

**Needs the human before approval: G-1.** D-9 as written cannot be carried out for a city whose data has not changed.

**Checked, no problem found:** `city-<v4 uuid>` cannot match a work folder that `removeDownloads` deletes (`IMP/job-process.ts:78-85`). A move replaces the whole folder, so no old layer stays (`IMP/saved-data.ts:107-135`). A mark is used only for its own city and the newest release (`IMP/command.ts:35-36`). The command and a publication take the same `osm-import` lock, and `decidedOn` refuses a map published meanwhile (`IMP/import-city.ts:96-104`). Downloaded values, district IDs included, are checked before they are saved (`IMP/source-check.ts`, `download.ts`).

## 1. Risk labels

| Label | Evidence |
|---|---|
| `data-integrity` | Unattended publication for every panel city (D-1, D-3); folders moved and marks written outside the database transaction |
| `external-input` | Saved OpenStreetMap files are read again later and build further file names (`buildings-<id>`, `IMP/overpass.ts:122`) |
| `perf` | Renewals one after another inside `env:start`; up to 256 MiB of layers for each city (`IMP/download.ts:24`) |
| `ui` | "Map update": a report without changes can be published (D-5), one sentence about search (D-6) |
| `public-contract` | A new mode of `pnpm map:import` and changed `env:start`; D-6 needs a new response field (G-9) |

Not marked: `auth`, `pii`, `money`. The renewal writes no audit entry (D-8) and changes no existing one.

## 2. Specialist passes (by reading only)

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **yes** | `external-input`, and two server refusals that change (D-5, D-7) | Paths built from data; no route from the new mode to a download or to unreviewed files; D-5 decided on the server from the live release; warnings and logs carry no source text or secrets |
| performance | no | none | Nothing can be measured by reading. Memory, lock and duration are G-7 and G-12 |
| accessibility | no | none | Existing buttons in a new state and one sentence; stories with the axe check prove them. Becomes **yes** if the spec adds a control or dialog |

## 3. NFR criteria needed

1. The new mode sends no request to the map source, whatever is missing or broken, and changes no file of another city's folder.
2. With any one city failing, every other outdated city is renewed, the command ends with 0, and each failed city is named once with advice that works for a panel city.
3. The changed "Map update" states: `uk` and `en`, keyboard, 360 px and 1280 px, no axe A or AA violation.

## 4. Gaps the spec and tests must cover

| # | Severity | Gap, scenario and what a test must show | Lowest layer | Evidence |
|---|---|---|---|---|
| G-1 | blocker (decision) | **D-9 against D-5.** A city published before this slice, with no change in OpenStreetMap: its report is "up to date" and its release is current, so nothing can be published and no data is saved. After the raise, search is off until the admin updates it. The same after a restore or a lost folder. D-5 helps only after the raise. The human must choose: document this, or add a way to save | unit; API | `GEO/application/map-update.ts:144`, `IMP/publication.ts:189` |
| G-2 | blocker | **A download by the back door.** The new mode reaches the download branch (no release, no `update_id`, a refresh flag, or a state other than outdated). `downloadCity` then publishes any files left in `city-<id>` and fetches the rest. Only the saved path may be used: marked, complete, or nothing. Refuse `--refresh`, a city name and `--if-missing` combined with the new mode. A city with no map is skipped | unit | `IMP/command.ts:54-78`, `IMP/overpass.ts:78-88` |
| G-3 | blocker | **The renewal works only once, or never.** Passing `downloadName: city-<id>` to `importCity` breaks the CHECK `^[a-z-]+$`, so every panel city fails. Dropping `origin` writes a release without `update_id`, so the next raise skips the city. Test two raises in a row: same object and district IDs, same state, `osm_download_name` still empty, `update_id` and data date kept, mark on the new release | unit; API | `IMP/import-city.ts:121-139`, `GEO` migration `0005_map_publish.sql:20` |
| G-4 | major | **One city stops the rest.** City 1 fails: lost lock or database connection, tile tool, storage, broken JSON, a name clash of districts. Each city needs its own connection and its own catch, so that the session lock is not held for the whole run and a dead connection does not fail all that follow. The present warning says "Repeat with: pnpm map:import <name>", which a panel city does not have. By hand, exit 0 hides failures: end with a summary | unit; API | `IMP/import-state.ts:41-48`, `command.ts:60-62`, `import-city.ts:95` |
| G-5 | major | **`env:start` stops on the boundary rule.** Kyiv added in the panel, then `env:start`: `ensureImported` rethrows for a first import. The refusal must end with 0 with `--if-missing`, also when it is found under the lock after the download, and with 1 by hand. Other failures of a first import still stop the start. Check: new city and city without a map are refused; a city with a map is updated though another has its boundary | unit; API | `IMP/import-state.ts:37-40` |
| G-6 | major | **An unattended renewal can empty a district.** A new version reads the same data differently: a district loses all objects or disappears, and staff units belong to it. The panel job refuses `DISTRICT_EMPTIED`, `NO_OBJECTS` and `NO_DISTRICTS`; the command checks only that the data has a district. Recommended: the new mode refuses the same, warns and keeps the map. If not, the spec accepts it in words | unit | `IMP/job.ts:73-75`, `import-city.ts:105-106` |
| G-7 | major | **Memory.** A large city that published with a 4 GB job heap is renewed by the command with the default heap. Running out kills the process: no warning for it, later cities are not renewed, `env:start` stops on every try. Give the command the same heap, or a process for each city. Size is not provable by tests | unit (script text) | `IMP/job-process.ts:9,37-39`, `tools/osm-import/package.json` |
| G-8 | major | **Publishing without changes (D-5).** Only when the live release is older than the current version: refused for a current map, and there is no such case before a first map. Decided in the transaction from the database. The buttons, cancel, "a report waits" on a new start and `OUT_OF_DATE` must agree with it. The publication succeeds with zero changes, writes one audit entry and saves the data, also for Kyiv | unit; API; Storybook | `GEO/application/map-update.ts:106-109,144`, `apps/admin-panel/src/map-update.tsx:45-49`, `IMP/count.ts:157` |
| G-9 | major | **D-6 has no data.** The page cannot know that the live map is old: `CityMapUpdate` is a closed schema with no such field. Both analyses say "no contract change". Add the field in `packages/contracts` first; state the update order. No sentence for a city without a map or with a current one | unit; contract or API; Storybook | `packages/contracts/openapi/api.yaml:2679-2700` |
| G-10 | major | **Data lost or not moved.** Folder deleted, new computer, restore, or a process stopped between commit and move: no download, map and IDs unchanged, warning with the panel advice, and the next panel publication saves the data again. A failed move must leave the work folder. Documents: keep `.cache/osm` over updates; a clean of ignored files removes it; it is not in backups | unit; API | `import-main.ts:17-31`, `IMP/saved-data.ts:80-104` |
| G-11 | minor | **Two runs, or a run beside the panel.** Two `env:start`: the second waits, then reports "not updated, search does not work" for a city the first has just renewed. Check the state again before warning. A panel publication during the run must win: its data stays, and the list read at the start is not used as the release of a later city | unit; API (sequential stand-in) | `IMP/import-city.ts:99-104` |
| G-12 | minor | **Long silent start.** The command waits for the lock without a message; search of each city is off until its turn. Print each city before its work; `README.md` says so | unit | `IMP/import-city.ts:96` |
| G-13 | minor | **One folder for each city ID and computer.** `saved` ignores `MAP_UPDATE_DIR`, so a restored copy or a test stack with the same ID overwrites it. The mark prevents wrong data; the result is only a warning. A damaged or edited file is read without `checkSource`: apply it on read or accept it | unit | `GEO/import-main.ts:18`, `IMP/command.ts:37-41` |
| G-14 | minor | **Present tests state the old behaviour** ("nothing is saved" for a city without a name). Replace only those, and name them in the spec | unit | `IMP/publication.spec.ts`, `saved-data.spec.ts` |

## 5. Testing with the allowed kinds

| Kind | Can prove |
|---|---|
| unit | Which cities are picked and skipped, never the download branch, folder and mark, `origin` kept, one failure among several, exit status and texts, boundary rule, D-5 rule, text of `env:start` |
| contract | Present ones stay green; the D-6 field where a contract covers it |
| API | Publish a panel city, age the release by SQL, run the new mode twice, search answers, IDs and state unchanged, no request to the stand-in; lost data; disabled and waiting city; refused boundary; publishing without changes |
| Storybook | Report without changes on an old and on a current map; the sentence; both languages |

API tests write `city-<id>` folders into the developer's real `.cache/osm` (G-13): fixtures remove only their own, and their `.next` and `.old`. The new mode renews every outdated city of the shared test database, so these specs run serially and age only their own cities.

**Not provable:** a real raise of the version, `env:start` as a whole, crashes between the steps, running out of memory or disk, true races, a second computer, a restore. Integration tests are not run.

## 6. Exploratory charters for the final human review

1. Explore the start of an installation with several panel cities (open, waiting, disabled, no map, one with its folder removed) to discover a stopped start or a warning nobody can act on.
2. Explore "Map update" with an old map, with and without changes, and two tabs, to discover buttons that disagree with the server or a sentence that stays after the repair.
3. Explore a renewed city with manually edited districts, staff units and complaints to discover moved, hidden or renamed things that no report showed.
4. Explore an update of the application into a new folder, and a clean of the old one, using only the documents, to discover how the saved data is lost unnoticed.
