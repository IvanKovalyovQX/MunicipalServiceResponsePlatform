# Specification: stage3-new-city-versions (slice 12b-2d)

Stage 3, "A new version keeps the map data of cities added in the panel" (ADM-01). Base: `main` at `3f3a99f` with the working tree, which holds the accepted, uncommitted slice 12b-2c. Sources: `reviews/reconcile.stage3-new-city-versions.md` (decisions D-1 to D-9, which win over both analyses), `reviews/ba-business.stage3-new-city-versions.md`, `reviews/ba-technical.stage3-new-city-versions.md`, the [stage3-map-publish](../stage3-map-publish/spec.md) and [12b-2a](../stage3-new-city/spec.md) specifications, `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: standard.

`GEO` is `services/geo-service/src`, `CLI` is `tools/osm-import/src`, `AP` is `apps/admin-panel/src`. A **panel city** is a city added in the panel: it has no download name (`osm_download_name`). A map is **outdated** when its newest release has a `data_version` below `MAP_DATA_VERSION`; search of that city then answers 503. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

After a new version of the application that needs newer map data, search works again in cities added in the panel without an admin, and with the data that an admin has already published. Where that data is not there, the map stays as it was, the operator and the platform admin are told, and an update in the panel always repairs the city. The import command no longer creates a second city with a boundary that a city already has.

## 2. Scope

**In scope:** keeping the data of every panel publication; a mode of `pnpm map:import` for outdated panel cities, run by `env:start`; missing, broken or insufficient data; publishing a report without changes when the map is outdated; one sentence on "Map update"; the boundary check of the command; help and documents.

**Out of scope:** raising `MAP_DATA_VERSION`; automatic downloads; shared storage or backup of saved data; undo; deleting cities or old map files; merging cities that already share a boundary; a check of names in the command; the opening dialog (12b-2e); real runs (12j-1). No migration, setting, dependency, service, route or event.

## 3. Decisions

"go with your recommendations for 12b-2d", 2027-01-01.

| ID | Decision | Here |
|---|---|---|
| D-01 | (D-1) A new version renews the map of a panel city without a report, as for Kyiv, and only from data that an admin has published | 4.2 |
| D-02 | (D-2) The data of a panel publication is kept in `.cache/osm/city-<cityId>` on the computer of the import process, with the present mark. Outside backups; the documents say the folder must survive an update | 4.1, 9 |
| D-03 | (D-3) `map:import` gets a mode for all outdated panel cities; `env:start` runs it, in production the operator. Open, waiting and disabled cities with a map are renewed; a city without a map is skipped. State, catalog and staff stay. One failure warns and the next city goes on; `env:start` does not stop | 4.2 |
| D-04 | (D-4) Data missing, broken or without a needed layer: nothing is downloaded, the map stays, search stays off, the operator is warned with advice to update the map in the panel. ADM-01 keeps a short exception | 4.3, 9.1 |
| D-05 | (D-5) A report without changes can be published when the live map is outdated, for every city; otherwise not, as now | 4.4 |
| D-06 | (D-6) "Map update" says in one sentence that the search of the city is off until its map is renewed. First to cut | 4.5 |
| D-07 | (D-7) The command refuses only when it would create a city, or give one its first map, and another city has that boundary; checked before the download and again under the lock. By hand: an error naming the other city. In `env:start`: a message, and the start goes on. Cities with a map are updated as before. No unique index | 4.6 |
| D-08 | (D-8) The automatic renewal writes no audit entry; ADM-10 says so | 4.2, 9.1 |
| D-09 | (D-9) Cities published in the panel before this slice need one update in the panel before the next raise; documented | 4.7, 7 (O-1) |

## 4. Functional behavior

### 4.1. Keeping the data

- Every publication from the panel, first or later, of an open, waiting or disabled panel city saves its data: the folder `.cache/osm/city-<cityId>` holds the layers of exactly that publication and `release.json` naming the new release and the city. No layer of an older publication stays.
- A city with a download name keeps `.cache/osm/<name>`, as now. The column `osm_download_name` of a panel city stays empty.
- The move after the commit follows the present rules (`ARCHITECTURE.md`, "Publishing a report"): it is repeated until complete, and a failed publication leaves the saved folder as it was.
- The log "No map data was saved" remains only for a publication whose download holds no data (a person removed it).
- The folder lies beside the code of the import process, also when `MAP_UPDATE_DIR` points elsewhere.

### 4.2. The renewal: `pnpm map:import --panel-cities`

- **Which cities:** every panel city whose map is outdated and came from a publication in the panel (`update_id` set), whatever its state: open, waiting or disabled. Skipped silently: a city without a map, a city with a current map, a city with a download name, a city whose map did not come from the panel.
- **What it does for each:** reads the saved folder; uses it only when the mark names this city and its newest release and every layer of the city can be read. It then publishes a new release through the path of the command, with the update ID and data date of the old release, and writes the mark for the new release, so that the next raise finds it again. It asks OpenStreetMap for nothing.
- **Unchanged:** IDs of the city, districts and objects that are in the data; the city's names, time zone, language, state (open, waiting, disabled), source and version; its catalog, routes, settings and staff; complaints keep unit and deadline. The rules of the new version can change objects without a report, as for Kyiv (D-01).
- **No audit entry** (D-08).
- **Failure of one city** (no data, unreadable data, data without districts, tiles or storage unavailable, a publication in between): a warning, its map stays, the next city is handled. The exit status is 0. It is not 0 only when the command cannot start at all, such as without the database.
- The mode takes no city name and no other flag; with one it prints the usage and ends with status 1.
- **The refusals of the panel hold here too** (O-7): saved data in which a district of the live map would be gone or without objects, or without any object at all, is not published; the city gets the warning of a failure.
- Each city has its own database connection, so that a lost one does not fail the next. Each is named in the output before its work starts, and the run ends with how many were renewed and how many were not.
- Before a warning the state is read again: a city that another run or an admin has renewed meanwhile gets none.
- The command gets the memory limit that a publication from the panel has (4 GB), so that a city that could be published can be renewed.
- It waits for a running import or publication as the command does now. While it publishes a city, a change of that city in the panel answers 503, as during a publication.
- `env:start` runs it after the Kyiv step and before `pnpm dev`. In production the operator runs it on the computer of the import process after `pnpm db:migrate`.

Messages (operator console, English only; `{City}` is the English name):

| Case | Text |
|---|---|
| A city is renewed | `{City}: updating the published map from its saved data` followed by the present report and `Published …` lines |
| Nothing to do | `No map of a city added in the panel needs an update.` |
| No usable data (4.3) | `WARNING: {City} was not updated. The data of its map is not saved here, or is not enough for this version. Search in this city does not work until a platform admin updates its map in the admin panel ("Map update").` |
| Any other failure | `WARNING: {City} was not updated ({error}). Search in this city does not work. Repeat with pnpm map:import --panel-cities, or update its map in the admin panel.` |

### 4.3. Missing, broken or insufficient data

Cases: no folder; no mark; a mark of another city or release (restore, another computer); a missing layer, also one that only the new version needs; an unreadable layer; the data still in the work folder after an interrupted move. In each: no request to the source, no new release, the map, districts, object windows and complaints work as before, search answers 503, the warning of 4.2 is printed. The repair is an update in the panel (4.4). The saved folder is not deleted.

Cities with a download name (Kyiv) keep their present messages.

### 4.4. A report without changes

- When the live map of the city is outdated, a report is not "up to date", also with all change figures 0 and no district mark. The page then shows the report, **Publish map** and **Cancel update**; publishing it makes a release of the current version, saves the data (4.1), writes the usual `MAP_PUBLISHED` entry and search works. Permissions, the warnings of a report and "one update at a time" apply as now. Applies to every city with a source, Kyiv included.
- When the live map is current, nothing changes: "The map is up to date: nothing has changed.", no publish button, the server answers 409.
- A report made before a new version is out of date after it, as now.

### 4.5. "Map update"

While the city's map is outdated and the city has a source, the page shows this notice, for open, waiting and disabled cities. It is gone after a publication or a renewal, at the next reading of the page.

| Key | `uk` | `en` |
|---|---|---|
| `admin.mapUpdate.outdated` | Пошук у цьому місті не працює, доки його мапу не оновлено: почніть оновлення та опублікуйте мапу, навіть якщо змін немає. | Search does not work in this city until its map is renewed: start an update and publish the map, even if nothing has changed. |

No email and no mark in the list of cities. Opening a waiting city is not affected (O-4).

### 4.6. The boundary check of the command

- Applies to `pnpm map:import <name>` when the city of the city file has **no map yet** (no release, whether or not the city exists) and **another city** has its relation, whatever that city's state, level or map.
- A city that has a map is imported, updated and renewed as before, also when a duplicate already exists. The seed cities have no relation and are not affected.
- Checked before any download, and again in the publication transaction under the `city-admin` lock, which is held until the commit, so that the command and an admin adding a city cannot both succeed.
- Without `--if-missing` (a person): an error, status 1, nothing imported, also for a run that only prints the report (O-2).
- With `--if-missing` (`env:start`): the same text as a warning, status 0, so the start goes on.

Text: `{City} was not imported: another city has the same boundary, {Other} ({otherId}). Manage that city in the admin panel; if residents must see it first, set VITE_DEFAULT_CITY_ID to its ID.` With `--if-missing` it begins with `WARNING: `.

A consequence of D-07: when the panel holds Kyiv's boundary in a city without a map, `env:start` imports no Kyiv, and residents see it only after a platform admin publishes the first map and opens the city.

### 4.7. Cities published before this slice

Their data was deleted, so nothing can be renewed. One publication from the panel saves it. While the map is current, a report without changes cannot be published (D-05); such a city gets the warning at the next raise and is repaired then by 4.4 (O-1).

### 4.8. Permissions, logs, personal data

No change of roles or permissions; no endpoint is new. Messages hold city names and city IDs only, no person's data.

### 4.9. Help (DOC-05)

Article `map-update`, both languages, a new section before "Cancel, expiry and failure" / "Скасування, прострочення та помилки". The help checks that compare this article with earlier approved texts apply the addition on top; no expectation is removed.

en:

> ## After a new version of the application
>
> A new version can need newer map data. Search in a city then does not work until its map is renewed. Whoever runs the server renews the cities from the data saved at their last publication: nothing is downloaded, and a city stays open, not open or disabled. If that data is missing or not enough, this page says that search does not work: choose **Start update**, then **Publish map**, also when nothing has changed.
>
> For a city added in the panel whose map was published before this data was kept, publish one update. If the report finds no changes, there is nothing to publish yet: do it after the new version.

uk:

> ## Після нової версії застосунку
>
> Новій версії можуть знадобитися новіші дані мапи. Тоді пошук у місті не працює, доки його мапу не оновлено. Той, хто керує сервером, оновлює міста з даних, збережених під час їхньої останньої публікації: нічого не завантажується, а місто залишається відкритим, ще не відкритим або вимкненим. Якщо цих даних немає або їх недостатньо, ця сторінка повідомляє, що пошук не працює: натисніть **Почати оновлення**, а потім **Опублікувати мапу**, навіть якщо змін немає.
>
> Для доданого в панелі міста, мапу якого опубліковано ще до того, як ці дані почали зберігати, опублікуйте одне оновлення. Якщо звіт не знаходить змін, публікувати ще нічого: зробіть це після нової версії.

## 5. Technical design

### 5.1. Decision (ADR, short)

The saved data stays a folder on the computer of the import process, and the command applies it. Rejected: object storage (needs a key with more rights or a private bucket, and a backup change); a table in `geo` (migration, larger backups); a download at the raise (publishes unseen data); the import process applying it at its start (needs leases, limits and a confirming admin). Consequence: the folder is the only copy, on one computer.

### 5.2. Changes by module

| Where | Change |
|---|---|
| `GEO/map-import` saved data | One shared function names the folder: the download name, else `city-<cityId>`. `moveDownloads` must accept it: the present pattern `^[a-z-]+$` rejects the digits of an ID. The prefix keeps the folder apart from work folders with a bare ID, which `removeDownloads` deletes |
| `GEO/map-import` publication, `update-queue` | The mark is saved also without a download name; the newest-release read gives what the folder name needs |
| `GEO/map-import` command | The new mode: lists the cities of 4.2, builds the city from the database (ID, names, zone, relation, level), reads with the present `readSaved`, publishes with `importCity` without a download name. The boundary check of 4.6, before `ensureImported` so that a refused first import does not stop `env:start` |
| `GEO/map-import` report (`job.ts`, `count.ts`) | `upToDate` is false while the live release is outdated. The refusals in `application/map-update.ts` stay |
| `GEO` map-update read | Answers `mapOutdated: true` (4.5), from the rule that search uses |
| `CLI/cli.ts` | Parses `--panel-cities`; reads a city file only for a named city |
| Root `package.json` | `env:start`: `… && pnpm map:import kyiv --if-missing --publish && pnpm map:import --panel-cities && pnpm dev` |
| `AP/map-update.tsx`, `packages/i18n` | The notice of 4.5, with its story |
| `docs/help` | 4.9 |

Data model and migrations: none. Other services, the portal and `citizen-web`: unchanged.

### 5.3. Contracts

`packages/contracts` first. `api.yaml` 0.23.0 to 0.24.0, compatible: `CityMapUpdate` gets the optional boolean `mapOutdated`, "True while the published map was made for an older version and search does not work. Absent otherwise"; the description of `MapReport.upToDate` becomes "Nothing would change, and the published map was made for the current version". `internal.yaml` unchanged. Needed only for D-06 (O-5).

### 5.4. Update, going back, backup

- **Update:** no migration or variable. The panel and `geo-service` with its import process can be updated in this order: `geo-service`, then the admin panel.
- **Going back:** an older import process ignores `city-<cityId>` folders; if it publishes the city again, the old mark no longer matches and the data is not used.
- **Backup and restore:** the folders are not in a backup. After a restore the mark matches only if the restored release is the one of the folder; otherwise 4.3.
- **Disk:** up to 256 MiB of saved layers for each city, and two or three copies for a moment during the move. Cities cannot be deleted, so nothing is cleaned.

### 5.5. Tests

Unit, contract, API and Storybook only.

- **Unit:** folder name, mark and move for a city without a name; which cities the mode picks; one failure does not stop the others; message texts; the boundary rule and its order of statements (fake client); `upToDate` with an outdated release; `mapOutdated`; the text of `env:start` in `scripts/`.
- Changed on purpose: `publication.spec.ts` "a city that the command does not know is published, and nothing is saved", and the `downloadName: null` case of `saved-data.spec.ts`.
- **Contract:** the present ones stay green; the new field is in the schema that the API tests check.
- **API:** publish a panel city from the stand-in source; imitate an old version with `data_version = 1` by SQL; run the real command. The fixtures remove the `.cache/osm/city-<id>` and `tiles-<id>` folders they made, which lie in the developer's repository. The mode acts on every outdated panel city of the shared test database, so these tests must not run beside others that set an old version.
- **Storybook:** the notice and the zero-change report.

**What these tests cannot prove:** a real raise of `MAP_DATA_VERSION` (SQL stands in, so a changed rule or a new layer is never exercised for real); `env:start` as a whole (only its text); a crash during a move or between commit and mark; a second computer (only a removed folder); restore, update order and going back; a true race of the command and an admin (only the order of statements); time, memory and disk for cities as large as Kyiv; production.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Accessibility (NFR-02, NFR-03) | The notice at 360 px and 1280 px without sideways scrolling, no axe A or AA violation | AC-NFR-01 |
| Reliability and data integrity | No request to the source and no publication without matching saved data; one city's failure leaves the others and the start working | AC-04, AC-05 |

No performance target: the renewal runs one city after another and `env:start` gets longer by each; not measured.

## 7. Open items

The decisions do not settle these. The criteria are written with the recommendation.

| ID | Point for the human | Recommendation |
|---|---|---|
| O-1 | D-09 asks for one update before the next raise, but D-05 keeps a report without changes unpublishable while the map is current. For a city whose map has not changed, its data cannot be saved before the raise | Accept: that city gets the warning and is repaired after the raise (4.7, help of 4.9). Do not widen D-05 |
| O-2 | A run that only prints the report creates no city. Refuse it too (D-07 says "would create", and "checked before the download") | Refuse: it is the first step to publishing and saves a large download. Used in 4.6 and AC-07 |
| O-3 | A city without a source cannot be updated in the panel; the sentence of D-06 would advise what cannot be done | Do not show it there (4.5). Only old or seeded cities have no source |
| O-4 | A waiting city can be opened while its search is off | Allow, as now; the notice tells the admin |
| O-5 | The reconciliation says no contract change is needed, but D-06 cannot be built without one: `CityMapUpdate` has no field about the version | Accept the optional field of 5.3. If not wanted, cut D-06 (AC-09, AC-NFR-01) |
| O-7 | The rules of a new version can read the saved data so that a district loses all its objects or is gone, and staff units belong to it. The panel refuses such a map; the command for Kyiv does not | Refuse it in the renewal as the panel does: the map stays, search stays off and the operator is warned. Kyiv's command is not changed |
| O-6 | A process stopped between commit and move leaves the data in the work folder; a renewal at that moment warns | Accept as a known limit: the next start of the import process moves it and the command can be repeated |

## 8. As built

- The mode is in `GEO/map-import/renewal.ts`, its arguments in `arguments.ts`, the boundary check in `boundary.ts`; `CLI/cli.ts` joins them. A run ends with `Cities added in the panel: N updated, M not updated`.
- The boundary check under the lock runs only for a city without a map. It locks the row of the city first, then takes `city-admin`, in the order of the panel.
- A renewal without a person refuses data without districts or objects, and a district that would be gone or empty. A report that a person confirms is not affected.
- `mapOutdated` is sent only when it is `true`.
- A database connection lost during a renewal fails that city only: `withDatabase` listens for the error, so the process goes on.
- Publishing a report answers 202, as before this slice. AC-06 says 200: a SPEC-ISSUE for the human.

**Not proven** by the allowed tests: a real rise of `MAP_DATA_VERSION` (the tests lower the version of a release in the database); a lost connection, or a failure of the tile tool or the storage, during a renewal (stand-ins only); true races; two runs at once; a crash between the commit and the move of the data; memory, disk and time for a city as large as Kyiv; `env:start` as a whole; the production step; the update order and going back; backup and restore; a screen reader. Integration tests, browser journeys, look and speed runs were not run.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md`

**ADM-01**, second paragraph, after "Two cities cannot have the same boundary.":

> The import command too does not give a city its first map when another city has its boundary.

**ADM-01**, last paragraph, the sentences from "A new version of the application keeps using the data published last." to the end become:

> A new version of the application keeps using the data published last, also for a city added in the panel. When it needs newer map data, the map is made again from the saved copy of that data, without a report, so objects can change; the state of the city, its catalog and its staff stay, and search in the city does not work until then. If the saved copy is missing or is not enough, nothing is downloaded, the map stays, and search does not work until a platform admin updates the map; while the map is older than the version needs, a report without changes can be published too. The map update page of such a city says that search does not work.

**ADM-10**, at the end:

> A map made again for a new version from its saved data has no entry: no person decided it.

### 9.2. `ARCHITECTURE.md`, "Repeated import"

The last two points become:

> - The saved download of a city has a mark (`release.json`) that names the release made from it. It is in `.cache/osm/<download name>`, and for a city added in the panel in `.cache/osm/city-<cityId>`, on the computer of the import process. A map published from the panel is only ever replaced by its own saved data or by a download that was asked for: without the mark, `--publish` refuses, and an automatic update prints a warning and keeps the map.
> - `MAP_DATA_VERSION` grows when an application version needs data that older imports lack. Until a city is imported again, its old map works and search answers `503`. `env:start` repeats the import of Kyiv and the seeded cities, then runs `pnpm map:import --panel-cities`, which renews every panel city with an outdated map, only from its saved data. A report of a map update is not "up to date" while the published map is outdated.
> - The command gives no city its first map when another city has the same boundary; it checks before the download and again under the `city-admin` lock.

### 9.3. `README.md` (root)

Under "Map import", a fourth command line:

> `pnpm map:import --panel-cities             # after a new version: renew the panel cities from their saved data`

In the paragraph "A new city is added on **Cities** …", the last sentence ("A panel city has no saved download; …") becomes:

> A publication from the panel saves its data in `.cache/osm/city-<cityId>`. A city published before this was done needs one more publication from the panel before the next version with newer map data; without changes in the data, do it after that version.

After the paragraph "After a publication from the panel, …":

> After a version that needs newer map data, `pnpm env:start` renews the panel cities; in production run `pnpm map:import --panel-cities` on the computer of the import process. The folder `.cache/osm` of that computer must survive an update of the application: it is not in a backup. A city whose data is missing keeps its map, without search, until a platform admin updates it in the panel. The command does not add a city whose boundary another city already has.

### 9.4. `ROLLBACK.md`, section 6

A new point after the one about roles given in a city that is not open:

> - The saved data of cities added in the panel (`.cache/osm/city-<cityId>`) stays. The older version neither reads nor removes it. If it publishes such a city again, the data no longer matches the map and is not used.

### 9.5. `BACKUP.md`, section 4

A new point:

> - **Saved map downloads** (`.cache/osm`). The published map is saved. After a restore or a move to another computer, a new version that needs newer map data can renew a city only after its map has been published again.

`PROJECT-SPECIFICATION.md` (2.2, OP-38 and the sentence that the command does not check the boundary) is updated by `ba-spec-update`.
