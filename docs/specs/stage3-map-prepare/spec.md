# Specification: stage3-map-prepare (slice 12b-1a)

Stage 3, "The platform admin starts a map update of a city and gets a report of what would change; nothing live changes" (ADM-01). Base: commit `11bdc79`. Sources: `reviews/reconcile.stage3-map-update.md` (D-1 to D-11, T-1 to T-8), `reviews/ba-business.stage3-map-update.md` (4, 5, 8), `reviews/ba-technical.stage3-map-update.md` (3, 5), [risk.md](risk.md) (**tier critical**; G-1 to G-14), `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `GW` is `services/api-gateway`, `AP` is `apps/admin-panel`, `OSM` is `tools/osm-import`. An **update** is one run started from the panel. The **import process** is the second process of `GEO` that runs updates; the **job** is the child process it starts for one update. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin starts a map update of a city in the panel and reads what it would change before anything is published, without a terminal and without residents noticing.

## 2. Scope

**In scope:** the move of the import code into `GEO`; the source of a city (migration 0004); the import process; start, states, report of objects and districts, cancel, expiry, out of date, failures; the page "Map update" and its help article; a stand-in for Overpass; documents.

**Out of scope, all 12b-1b:** confirmation, publication, any "Publish" button, affected complaints and units, the warning with an extra tick, the audit log entry, the saved data for a new version. **12b-2:** a new city, entering or changing a source.

**Release:** 12b-1a and 12b-1b are released together.

## 3. Decisions

| ID | Decision | Here |
|---|---|---|
| S3-1 | The import runs in a separate background process of `geo-service`, no new service | 5.2 |
| D-01 | The admin chooses only the city. Fresh data from `OVERPASS_URL`; no address, query or file from the panel. The production server goes to "Before launch" | 4.2, 5.4 |
| D-02 | Two nullable columns of `city`, filled for Kyiv by the migration. Other cities: "The map of this city cannot be updated from the panel." | 4.1 |
| D-03 | One running update on the platform; a second start is refused and names the city. One waiting report per city, which blocks no other city. A report expires after 7 days. Cancel until confirmation. Over 60 minutes, or a stopped process, ends as failed; nothing continues by itself | 4.3 |
| D-04 | A disabled city's map can be updated; it stays disabled. ADM-01 gets "except the update of its map" | 4.4, 9.1 |
| D-05 | Refused: no districts, or a remaining district loses all its buildings. The warning (district disappears, or more than 10% of a type hidden) is 12b-1b; the counts it needs are made here | 4.5, 4.6 |
| D-06 | No undo | 12b-1b |
| D-07 | Only publications are logged. Start, cancel and failure appear on the page only | No log entry here |
| D-08 | A new version uses the data last published | 12b-1b; a waiting report keeps its download |
| D-09 | Files of old maps are kept | Nothing here writes or deletes map files |
| D-10 | A stand-in for Overpass in the API stack; a city of its own | 5.6 |
| D-11 | A page of its own, opened from the list of cities, also for a disabled city. No seventh tab | 4.7 |

Technical points T-1 to T-8 are settled in 5. T-6 (containers) belongs to 12b-1b: preparation draws no tiles, so the import process here needs **no Docker and no storage keys**.

## 4. Functional behavior

### 4.1. Source of a city

A city has an OSM relation ID and an OSM level of its districts, both or neither. Only a city with them can be updated.

- The migration fills Kyiv (`7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01`): relation 421866, level 10. The fill changes no `version`.
- **A publication by the command writes them when they are empty** (G-1): on a fresh installation the migration runs before Kyiv exists. Values already there are never overwritten.
- The seeded test cities have none.

### 4.2. Who and from where

Only a platform admin, checked by `GEO` and through the gateway, as for other changes of cities. The request to start has no body; nothing an admin types reaches the download. No new role or permission.

### 4.3. States

One stored update per city; a new start replaces it.

| State | Meaning | Leaves to |
|---|---|---|
| `QUEUED` | Started, not yet taken | `PREPARING`, `CANCELLED`, `FAILED` |
| `PREPARING` | Download, check, compare | `READY`, `CANCELLED`, `FAILED` |
| `READY` | Report made | `CANCELLED`, `EXPIRED`, `OUT_OF_DATE` |
| `CANCELLED`, `FAILED` | Ended | A new start |
| `EXPIRED` | `READY` for 7 days (168 h from the end of preparation) | A new start |
| `OUT_OF_DATE` | `READY` whose data is gone or replaced | A new start |

- **Derived on every read, from `Clock`, in one domain function** (G-4, G-12), so that they are true also with the import process stopped: `QUEUED` or `PREPARING` 60 minutes after the start is `FAILED` `TIMED_OUT` (waiting counts); else `PREPARING` with an expired lease is `FAILED` `INTERRUPTED`; `READY` older than 7 days is `EXPIRED`; else `READY` is `OUT_OF_DATE` when the staged rows of the city no longer carry the mark of the update, the newest `map_release` of the city is another than at the report, or `MAP_DATA_VERSION` is another than at the report. `EXPIRED` and `OUT_OF_DATE` are never stored. A restore brings back no update at all.
- **One running.** At most one update on the platform is `QUEUED` or `PREPARING` (a unique index, not a read then a write). A start first stores as failed whatever the rules above already call failed.
- **Start is refused** with 409 `CONFLICT`, saving nothing, when: the city has no source; any city has a running update (the same city included); this city has a `READY` report with changes. A report without changes, an expired or an out-of-date one does not block.
- Order of checks: 401/403, shape of the IDs, 404 city, then the three 409 above.
- **Cancel** names the update. `QUEUED`, `PREPARING` and `READY` can be cancelled, also with the import process stopped. An ID that is not the city's present update: 404. Any other state: 409.
- Nothing is retried or resumed. Any platform admin may cancel an update of another; it goes on when its starter signs out or is blocked.
- A job writes `READY` only by an update guarded by its own holder token, state `PREPARING`, a live lease and the 60 minutes. A cancelled or replaced job can never write it; its transaction is rolled back.

### 4.4. Disabled city and edits meanwhile

A disabled city can be updated and stays disabled. Renaming, disabling or enabling a city while an update runs or waits is possible and changes neither.

### 4.5. Refusals and failures

The update ends `FAILED` with one code. Staged rows stay as before, its download is removed, the live map is untouched, a new start is possible.

| Code | When |
|---|---|
| `SOURCE_UNAVAILABLE` | The source cannot be reached, answers an error status, redirects, or its answer stays unreadable after the present retries |
| `SOURCE_INVALID` | A value fails the check of 5.5, or more than 100 districts |
| `SOURCE_TOO_LARGE` | A layer over 64 MiB, or all layers over 256 MiB |
| `NO_DISTRICTS` | No district has a boundary after staging |
| `DISTRICT_EMPTIED` | A **remaining** district would have no building and has one now. The districts are named |
| `TIMED_OUT` | 60 minutes after the start |
| `INTERRUPTED` | The import process or the server stopped |
| `INTERNAL` | Anything else, out of memory included |

**Remaining district** (G-9): an `ACTIVE` district that publishing would leave `ACTIVE`: a staged district was matched to it by `matchDistricts` (ID, not name), or it is hand-edited (O-14). **Buildings after:** staged buildings placed in it plus its hand-edited active ones. So it applies also when the building layer of the district answered empty. An empty answer for streets or areas is not refused: the report shows them as hidden. A district that disappears is not refused here.

### 4.6. The report

Figures count what publishing would do, with the same matching and predicates as `mergeCity`. Per type (buildings, street sections, other areas):

| Figure | Meaning |
|---|---|
| now | Active live objects |
| added | Placed staged objects with no match |
| returned | Hidden, not hand-edited live objects that a placed staged object matches |
| hidden | Active, not hand-edited live objects that no placed staged object matches |
| changed | Active, not hand-edited, matched, and district, outline or a copied field differs |
| after | now + added + returned − hidden |
| kept as edited | Active live objects with `manually_edited_at` (0 until 12c and 12d) |

Also:

- **Moved:** objects, not hand-edited, matched, whose district would change. They are also in changed or returned.
- **Districts:** every staged district and every active live one, by name, with its marks (`NEW`; `RENAMED` in `uk` or `en`, with the old name; `RETURNED`; `DISAPPEARING`, never for a hand-edited one; `BOUNDARY`, outlines not equal) and for each type "now" and "hidden"; and the number of hand-edited districts.
- **Quality:** the five figures of `buildReport` that are not counts of objects: buildings without an address, objects outside districts (not published), overlapping pairs of buildings and of districts, names from a distant address.
- **Dates:** the oldest `osm3s.timestamp_osm_base` of the answers (unknown if none), and the date of the published map.
- **Up to date:** nothing added, changed, hidden or returned, and no district mark.

Other titles that follow from a neighbour's change count as changed. The report holds no list of single objects.

### 4.7. The page

Route `/cities/:cityId/map-update`, reached by a button of each city in the list, enabled or disabled. It is not one of the city tabs and is not closed for a disabled city. The address is kept through sign-in (`paths.ts`). It links to the help article.

Shown: the heading; the intro; the date of the published map; the note on a disabled city; then by state:

| Case | Shown | Buttons |
|---|---|---|
| No source | "cannot be updated" | none |
| No update | | Start |
| Another city runs | its name, and the state and text of this city's update, if any | no Start in any state; Cancel stays where the state has it |
| `QUEUED` | waiting, or "does not answer" when the process gave no sign for 30 s | Cancel |
| `PREPARING` | preparing, or "another import is running" | Cancel |
| `READY` with changes | ready, report, "cannot be published yet" | Cancel |
| `READY` up to date | "up to date", report, "cannot be published yet" | Start |
| `CANCELLED`, `EXPIRED`, `OUT_OF_DATE` | its text, no report | Start |
| `FAILED` | its text with the reason | Start |

Every update shows when it was started, and "by you" or "by another platform administrator". While `QUEUED` or `PREPARING` the page reads the state every 5 s and stops afterwards. Cancel asks in a dialog. A 409 or 404 of start or cancel shows its text and reads the state again. A failed read or a 503 behaves as on the other pages (error, "Try again"). The state text is in a live region; focus does not move when it changes; when the button used is gone, focus goes to the heading.

### 4.8. Texts

Both languages together, in `packages/i18n`. Reasons for failure follow "failed".

| Use | `uk` | `en` |
|---|---|---|
| Button in the list, and page name | Оновлення мапи | Map update |
| Heading | Оновлення мапи: {{city}} | Map update: {{city}} |
| Intro | Свіжі дані OpenStreetMap порівнюються з мапою міста. Мешканці бачать мапу без змін. | Fresh OpenStreetMap data is compared with the map of the city. Residents see the map unchanged. |
| Published date / none | Опублікована мапа: {{date}} / Мапу ще не опубліковано. | Published map: {{date}} / No map is published yet. |
| Disabled | Місто вимкнене. Оновлення мапи його не вмикає. | The city is disabled. Updating its map does not enable it. |
| No source | Мапу цього міста не можна оновити з панелі. | The map of this city cannot be updated from the panel. |
| Start / Cancel | Почати оновлення / Скасувати оновлення | Start update / Cancel update |
| Dialog title | Скасувати оновлення? | Cancel the update? |
| Dialog text | {{city}}: результат оновлення буде відкинуто. Мапа не зміниться. | {{city}}: the result of the update is discarded. The map does not change. |
| Dialog buttons | `common.cancel`; Скасувати оновлення | `common.cancel`; Cancel update |
| Another city | Зараз оновлюється мапа іншого міста: {{city}}. Почніть, коли оновлення завершиться. | The map of another city is being updated: {{city}}. Start when it has finished. |
| Started | Розпочато: {{time}}, ви / Розпочато: {{time}}, інший адміністратор платформи | Started: {{time}}, by you / Started: {{time}}, by another platform administrator |
| `QUEUED` | Оновлення чекає на початок. | The update is waiting to start. |
| Silent process | Оновлення чекає: процес імпорту не відповідає. Зверніться до того, хто обслуговує сервер. | The update is waiting: the import process does not answer. Ask whoever runs the server. |
| `PREPARING` | Дані завантажуються та порівнюються. Це може тривати до години. Сторінку можна закрити. | The data is being downloaded and compared. This can take up to an hour. You may close the page. |
| Terminal import | Триває інший імпорт мапи. Оновлення продовжиться після нього. | Another map import is running. The update goes on after it. |
| `READY` / up to date | Звіт готовий. / Мапа актуальна: змін немає. | The report is ready. / The map is up to date: nothing has changed. |
| No publish | Опублікувати мапу з панелі поки не можна. Цей звіт нічого не змінює: мешканці бачать ту саму мапу. | The map cannot be published from the panel yet. This report changes nothing: residents see the same map. |
| `CANCELLED` | Оновлення скасовано. | The update was cancelled. |
| `EXPIRED` | Звіт прострочений: минуло 7 днів. Почніть оновлення знову. | The report has expired: 7 days have passed. Start the update again. |
| `OUT_OF_DATE` | Звіт застарів: дані мапи після нього змінилися. Почніть оновлення знову. | The report is out of date: the map data has changed since it was made. Start the update again. |
| `FAILED` | Оновлення не вдалося. {{reason}} Мапа не змінилася. Оновлення можна почати знову. | The update failed. {{reason}} The map has not changed. You can start the update again. |
| `SOURCE_UNAVAILABLE` | Не вдалося завантажити дані OpenStreetMap. Спробуйте пізніше. | The OpenStreetMap data could not be downloaded. Try again later. |
| `SOURCE_INVALID` | Отримані дані непридатні. | The data received cannot be used. |
| `SOURCE_TOO_LARGE` | Даних більше, ніж дозволяє обмеження. | The data is larger than the limit allows. |
| `NO_DISTRICTS` | У даних немає районів. | The data has no districts. |
| `DISTRICT_EMPTIED` | У даних немає жодної будівлі в районах, де вони є зараз: {{districts}}. | The data has no buildings in districts that have them now: {{districts}}. |
| `TIMED_OUT` | Оновлення тривало понад 60 хвилин. | The update took more than 60 minutes. |
| `INTERRUPTED` | Процес імпорту зупинився. | The import process stopped. |
| `INTERNAL` | Не вдалося обробити дані. | The data could not be processed. |
| Refused start / cancel | Оновлення зараз почати не можна. Перевірте поточний стан. / Стан оновлення тим часом змінився. Перевірте поточний стан. | The update cannot be started now. Check the current state. / The update has changed in the meantime. Check the current state. |
| Data date / unknown | Дані OpenStreetMap станом на {{date}} / Дата даних невідома. | OpenStreetMap data as of {{date}} / The date of the data is unknown. |
| Objects table | Об’єкти; Тип; Зараз; Додано; Змінено; Сховано; Повернуто; Після; Збережено вручну | Objects; Type; Now; Added; Changed; Hidden; Returned; After; Kept as edited |
| Types | Будівлі; Ділянки вулиць; Інші території | Buildings; Street sections; Other areas |
| Moved | Переходять в інший район: {{count}} | Move to another district: {{count}} |
| Districts table | Райони; Район; Зміни | Districts; District; Changes |
| District cell | {{now}}, сховано: {{hidden}} | {{now}}, hidden: {{hidden}} |
| District marks | Новий; Перейменований (було: {{name}}); Повертається; Зникає; Межа змінилася; Без змін | New; Renamed (was: {{name}}); Returns; Disappears; Boundary changed; No change |
| Hand-edited districts | Районів, збережених вручну: {{count}} | Districts kept as edited: {{count}} |
| Quality | Якість даних; Будівлі без адреси; Об’єкти поза районами (не буде опубліковано); Пари будівель, що перекриваються; Пари районів, що перекриваються; Об’єкти, названі за далекою адресою | Data quality; Buildings without an address; Objects outside districts (will not be published); Overlapping pairs of buildings; Overlapping pairs of districts; Objects named by a distant address |

A `RENAMED` row shows its name and its old name as "{{uk}} / {{en}}".

### 4.9. Help (DOC-05)

A new article `map-update` for `PLATFORM_ADMIN`, after `panel-first-steps` in the order, linked from the page. `panel-first-steps` names it in `see` and gets the bullet "**Map update**: compare the map of a city with fresh OpenStreetMap data;" / "**Оновлення мапи**: порівняти мапу міста зі свіжими даними OpenStreetMap;", in the section "Cities", with the buttons of a city. After its sentence "The pages of a disabled city are closed in the panel." comes "The map update stays open for it." / "Оновлення мапи для нього доступне.". Text, `uk` written to match:

> **Updating the map of a city.** On **Cities** choose **Map update** beside a city. Choose **Start update**. Fresh OpenStreetMap data is downloaded and compared with the map; residents see the map unchanged. One update runs at a time on the whole platform; it can take up to an hour and you may close the page.
> **The report** counts added, changed, hidden and returned objects, lists the districts and shows the quality of the data. A hidden object is not deleted: complaints about it keep their history. The map cannot be published from the panel yet.
> **Cancel update** discards the result. A report expires after 7 days and is out of date when the map data has changed. After a failure the map stays as it was; start again. A mistake in the data is corrected in OpenStreetMap.
> A city without a known source cannot be updated from the panel.

## 5. Technical design

### 5.1. The move of the import code (T-1, G-3)

First step of the build, **a commit of its own, no change of behaviour**.

| To `GEO/src/map-import/` | Stays in `OSM` |
|---|---|
| `import-city`, `overpass`, `stage`, `match-districts`, `title-objects`, `publish`, `report`, `tiles`, `domain/{city,features,labels,osm,street-segments,tile-check,titles}` and their unit tests | `cli.ts`, `seed.ts`, the city files, the test city, the integration tests |

- `GEO` exports it for `OSM`; `OSM` imports from `GEO`, never the reverse. `GEO` gains `@aws-sdk/client-s3`, already used by three packages.
- Paths that must follow: `cacheDir` still resolves to `<repo>/.cache/osm/<name>`; `tools/backup/src/domain/content-types.spec.ts` reads `tiles.ts` at its new place; integration tests import from the new place. `OSM` loses its empty `test:unit` script; no `passWithNoTests`.
- The HTTP entry (`main.ts`) must not import `map-import/`, `@aws-sdk/*` or `node:child_process`, directly or indirectly.
- `new Date()` of `import-city.ts` becomes `Clock` in a later commit.

**How "no change" is checked:** the same unit tests and cases, counted before and after, with unchanged expectations (only paths); typecheck and lint; the API stack seeds through the moved code and the present map, object, search and disabled-city tests pass unchanged; the command, run against the stand-in, publishes and on a second publication keeps the IDs of unchanged objects.

### 5.2. The import process and the job (T-2, G-4, G-5)

- Entry `GEO/src/import-main.ts`, script `start:import`. It takes a `QUEUED` update with a guarded write, so two processes cannot both take one, and writes its sign of life and the lease every poll.
- Each update runs in a **child process** with IPC: `--max-old-space-size=4096`, and an environment made from a list (database, `OVERPASS_URL`, folder, `PATH`), nothing else. Blocking work in the child never stops the parent's clock, lease or cancel. The child ends when the parent is gone.
- The parent **kills** the child (`SIGKILL`) and ends its database sessions (`pg_terminate_backend` by `application_name`) on cancel, at 60 minutes and when it is stopped (then it writes `INTERRUPTED`). A child that ends without a result is `INTERNAL`.
- Job connection: `statement_timeout` 10 min, `transaction_timeout` 60 min, `client_connection_check_interval` 5 s, so a lost job leaves no statement running for long.
- Job: download into `<MAP_UPDATE_DIR>/<updateId>`; check; take the staging lock with `pg_try_advisory_lock(hashtext('osm-import'))` in a loop, showing "another import"; then **one transaction** under it: `stageCity`, set the mark, `matchObjects`, count, refuse or save the report with the newest `map_release` and `MAP_DATA_VERSION`. Live tables are only read. The lock is released when the connection closes.
- The command and the seed keep their waiting lock: `env:start` or `pnpm map:import` can wait silently while a job compares.
- Counting and `mergeCity` use one shared matching and shared predicate texts exported by `publish.ts`, not a second copy. `mergeCity` keeps its statements.
- Folders: the download stays while its update is `QUEUED` or `PREPARING`, or `READY` and less than 7 days old (12b-1b needs it); the import process removes, within its folder, every other folder named by a UUID. Each installation and the API stack have their own `MAP_UPDATE_DIR`, so one never removes another's.
- Events: none (T-7).

**Starters that must run it** (G-10): `pnpm dev`; the API stack; the services of the backup tests; `tests/perf`; `tests/human`. All but the API stack give it an unreachable or their usual `OVERPASS_URL` and a folder of their own; test systems never the public one. It has no port: it is ready when the state reads "process answers".

### 5.3. Data (T-3, G-13)

`GEO/drizzle/0004_map_update.sql`, journal `when` 1798416000000. Additions only; nothing is deleted.

- `city`: `osm_relation_id bigint`, `osm_district_level integer`, both nullable, `CHECK` both or neither and both positive; the `UPDATE` for Kyiv.
- `osm_import.district` and `osm_import.object`: `update_id uuid`, empty by default. The command, also the previous version, inserts without it, so any import makes a report out of date.
- `osm_import.map_update`: `city_id` primary key, `id` unique, `state`, `started_by`, `started_at`, `finished_at`, `holder`, `lease_until`, `waiting_for_import`, `failure_code`, `failure_districts`, `report jsonb`, `release_id`, `data_version`; unique index on `((true))` for `QUEUED` and `PREPARING`.
- `osm_import.map_update_process`: one row, `seen_at`.
- The schema `osm_import` is not in backups, so no change in `tools/backup` and no job returns without its data.
- The source columns are written by the command in a statement of `importCity` beside `mergeCity` (`... WHERE id = $1 AND osm_relation_id IS NULL`), so the statement of `stage3-city-language` AC-09 stays.

### 5.4. Settings, limits, connections

| Setting | Default | Who |
|---|---|---|
| `GEO_DATABASE_URL` | as now | both |
| `OVERPASS_URL` | as now (`.env.example`) | import process, command |
| `MAP_UPDATE_DIR` | `<repo>/.cache/osm/updates` | import process |
| `MAP_UPDATE_POLL_SECONDS` | 2 (1 to 30) | import process |

No new required variable. None of these is an ADM-08 setting; the limits are constants.

| Limit | Value | What really stops the work |
|---|---|---|
| One layer / all layers | 64 MiB / 256 MiB, counted on the decompressed stream (Kyiv: 17 / 102 MB) | The read is aborted at the limit; no retry |
| Districts | 100 | Checked after the districts layer, before any building request |
| Heap of a job | 4096 MB | Node ends the child; the parent writes `INTERNAL` |
| Time of an update | 60 min from the start | Parent kills the child and its sessions; reads derive `TIMED_OUT` without a parent |
| One statement | 10 min | Database |
| Lease / renewal | 60 s / every poll | Reads derive `INTERRUPTED` |
| "Does not answer" | no sign for 30 s | shown only |
| Report | 7 days | derived |
| Disk | at most 256 MiB for each city with a waiting report | folder removal |

A redirect is not followed (answered as an error status at once). The present attempts and pauses stay; the kill bounds them.

**Connections:** the HTTP process uses its present admin pool (state, start, cancel; no new pool). The import process has a pool `openImportPool` of 2 and one client in the job. `scripts/connections.spec.mjs` counts both: the sum moves on purpose from 122 to **125** of 200.

### 5.5. Download and untrusted data (T-5, G-6, G-7)

- The job passes the limits, `redirect: 'manual'`, a check of each layer and a silent logger to `downloadCity`. Without these options the command behaves as now.
- Check before any use: element and node IDs are positive safe integers; tag values are strings of at most 255 characters (the limit of OSM); latitude and longitude are finite and in range; at most 100 districts. A failure is `SOURCE_INVALID`; this check drops nothing. The present parser goes on leaving out elements without a usable form.
- State, API answers and logs of an update carry only codes, IDs of the update and city and an error class or database code. No text of the source, no address. The child's standard output and error are discarded.

### 5.6. API, contracts, tests

`api.yaml` 0.19.0 to 0.20.0, **additions only** (T-8); no event and no `internal.yaml` change. Through `GW` (`CITY_ADMIN_ROUTES`), session, CSRF on POST, platform admin; `Cache-Control: no-store`.

| Route | Answer |
|---|---|
| `GET /admin/cities/{cityId}/map-update` | 200 `CityMapUpdate` |
| `POST /admin/cities/{cityId}/map-update` | 202 `CityMapUpdate` |
| `POST /admin/cities/{cityId}/map-update/{updateId}/cancel` | 200 `CityMapUpdate` |

`CityMapUpdate`: `cityId`, `cityName`, `enabled`, `hasSource`, `mapPublishedAt?`, `processAnswers`, `runningElsewhere?` (`cityId`, `name`), `update?` (`id`, `state`, `startedAt`, `startedByMe`, `waitingForImport`, `failure?` (`code`, `districts?`), `report?` as 4.6). A 409 uses the existing code `CONFLICT`; the page reads why from the state, which also names the running city. Start and cancel write one row and do no import work, well within the gateway's 5 s.

New rows in `matrix.ts` (start on a city without a source: 409 shows access was not refused); `gateway-bypass.spec.ts` gets the two paths and its counts of geo admin operations go from 2 to 5. Pacts `admin-panel` to gateway and gateway to `GEO`.

**Stand-in** `tools/overpass-double` (a test tool, `start` script only, `127.0.0.1`): answers the four kinds of query of the download for the city or district named, with an OSM data date; a test sets for its relation ID the elements, a status, a redirect or a delay, and reads the requests it got. In the API stack `OVERPASS_URL` is the stand-in and `env.spec.ts` demands a loopback address (G-2); `MAP_UPDATE_DIR` differs too.

**Test city** (D-10, G-14): each run makes its own city by the command (`--publish --refresh`, a city file with a fresh ID, name and relation, `OSM_CITIES_DIR`, the stack's environment), and disables it at the end. Its file name has letters only. The command always downloads to `.cache/osm/<name>` and draws into the bucket of the tiles, both shared with development as the seed does today: the test removes its own cache folders, and its tiles stay in the bucket. Tests that start updates run serially and end their update. Slow, oversized and broken sources are unit tests with a fake `fetch` and `Clock`.

### 5.7. Update and going back

- **Update:** `pnpm infra:up`, `pnpm db:migrate`, `geo-service` (HTTP), its import process, `api-gateway`, the panel. In production the import process needs internet access to `OVERPASS_URL` and the database only.
- **Going back:** panel, `api-gateway`, stop the import process, `geo-service`. The new columns and tables stay and older code ignores them; a published map stays. A leftover download folder can be removed by hand.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Integrity | No live row or map file changes by an update | AC-NFR-01 |
| Security | Only the database and `OVERPASS_URL` for the import process; limits of 5.4; codes only | AC-05, AC-NFR-01 |
| Performance and reliability | Limits of 5.4; 125 connections of 200 | AC-05, AC-06, AC-NFR-01 |
| Accessibility (NFR-02, NFR-03) | 360 px, keyboard, no axe A or AA violation | AC-NFR-02 |

Security, performance and accessibility passes are required (risk.md 2). Known, for them: the panel's polling counts as activity of the session, for at most the 60 minutes of an update; the comparison runs on the database that serves residents, and its load was never measured.

## 7. Open items

No question blocks the build. The human's word is needed with the approval for 7.1 (requirement change, 9.1) and for the choices.

### 7.1. Choices made here

| ID | Choice | Reason and the other way |
|---|---|---|
| O-1 | "Started by you / by another platform administrator", no name | `GEO` has no names; a name needs a call to `identity-service` and adds personal data. The BA suggested showing who |
| O-2 | One stored update per city, no history | The page shows the last one; publications are logged in 12b-1b |
| O-3 | A job is a child process that the parent kills | The only simple way to stop blocking work, memory and SQL. Other way: one process, with a lease longer than the longest block |
| O-4 | 60 minutes count from the start, waiting included | Otherwise a stopped process blocks the platform |
| O-5 | A report without changes does not block a new start and has no Cancel | Nothing in it to keep or publish |
| O-6 | A start for the city with the running update is refused like any other | One rule |
| O-7 | A remaining district that is emptied is refused; a disappearing one is only shown | D-5 |
| O-8 | Limits 64 / 256 MiB, 100 districts, 255 characters, 4096 MB heap, 10 min a statement | About 2.5 times Kyiv or more; not measured |
| O-9 | Source checks, size limits and no-redirect apply to updates only | The command stays as it was; an operator runs it |
| O-10 | Cancel asks for confirmation | A report can cost an hour |
| O-11 | The district table lists all districts with "now" and "hidden" | 12b-1b needs the figures for its warning |
| O-12 | Codes `CONFLICT` only, no new problem code | Additive contract |
| O-13 | Routes, texts, the API fixture city made per run | Not given by the decisions |
| O-14 | A hand-edited district that the data lacks counts as remaining, so an update that would empty it is refused | Its buildings are not downloaded, and publishing would hide them all without a word. It can happen only from 12c on, which looks at it again |

### 7.2. Not proven

Only unit, contract, API and Storybook tests. No integration test (those of the import included), browser journey, look or speed run.

| Point | What is shown | What is not verified |
|---|---|---|
| A Kyiv update | Limits by unit tests | Time, peak memory, disk, load on residents' search |
| The move | Unit tests, small city by API | Stable IDs and equal results on real data; first start of a new installation |
| Stopped process, out of memory, two processes, statements ended at a kill | Fake runner, store and clock | With real processes and database |
| The public Overpass server | Fake `fetch`, stand-in | Its limits, slow, cut or huge answers |
| Migration on a filled database, going back, backup and restore with a waiting report | Text of the migration | All three |
| The page in a browser with a screen reader | Storybook with mocked answers | Both |
| Backup, perf and human starters | Text check that they name the import process | Their runs |

These go on the release page and into the trials of 12j-1, after the human's word.

## 8. As built

Built as specified, except for these points:

- 5.1: the made-up test city (`map-import/domain/test-city.ts`) moved to `geo-service` too, because a moved test uses it and `geo-service` must not import `osm-import`.
- 4.7: the page takes the time zone of the city from the list of cities, which it reads beside the state. It is not in the answer of the three routes.
- 4.9: in the article "First steps" the line about the map update stands before the one about "Enable".
- 5.2: the backup, speed and human test systems start the import process with an address at which nobody listens, so an update there fails at once. Those systems were not run; `scripts/map-update-starters.spec.mjs` checks their text only.
- The list of reads of the speed test names the new read, because its unit test demands every read of the contract. Its time was not measured.
- The memory of a job (4096 MB) and the time of an update of Kyiv were not measured.

## 9. New texts of the requirements and documents

To be applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md` (a requirement change)

In ADM-01, "Its settings in the panel are closed." becomes:

> Its settings in the panel are closed, except the update of its map, which does not enable it.

New paragraph at the end of ADM-01:

> A platform admin can start an update of the map of a city from OpenStreetMap in the panel. It runs in the background and ends with a report of the objects that would be added, changed, hidden and returned, and of the districts. The report changes nothing for residents. One update runs at a time. A report expires after 7 days. A city without a known source cannot be updated from the panel.

### 9.2. Other documents

- `ARCHITECTURE.md`: `geo-service` data (`city`: source columns; job tables in `osm_import`); the import process and its job; the three routes; section 6 step 9 says that tiles are refused when objects are mixed up and that a missing one is only a warning; "Tiles": the city archive holds district names; the tree (`map-import`, `overpass-double`).
- `README.md` (both): the second process and its script, what runs in `dev` and in production, the order of 5.7, the new optional settings, that `map:import` can wait for a running update; "Before launch": which Overpass server production uses.
- `BACKUP.md` section 4: waiting map updates are not saved.
- `PROJECT-SPECIFICATION.md`, with the two corrections above, by `ba-spec-update`.
