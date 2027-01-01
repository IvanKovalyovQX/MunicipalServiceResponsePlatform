# Specification: stage3-map-publish (slice 12b-1b)

Stage 3, "The platform admin confirms the report and the map is published, all or nothing" (ADM-01, ADM-04, ADM-10, DOC-05). Base: commit `ee65672`. Sources: `reviews/reconcile.stage3-map-update.md` (D-1 to D-11, T-1 to T-8), the publication parts of `reviews/ba-business.stage3-map-update.md` and `reviews/ba-technical.stage3-map-update.md`, [risk.md](risk.md) (**tier critical**; G-1 to G-14), the [12b-1a specification](../stage3-map-prepare/spec.md) (below "12b-1a"), `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `GW` is `services/api-gateway`, `CS` is `services/complaint-service`, `AP` is `apps/admin-panel`, `OSM` is `tools/osm-import`. **Confirmation** is the admin's "Publish map". **Publication** is the work that follows. The **publication job** is the child process that the import process starts for it. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

The platform admin reads the report of a map update, sees what it does to open complaints, confirms it, and residents get exactly the reported map, all at once. If anything fails, the map they had stays.

## 2. Scope

**In scope:** warnings and the extra tick; open complaints affected; confirmation; publication; states and failures of it; the log entry; the saved data for a new application version; the page, texts and help; documents.

**Out of scope:** undo (D-06); deleting old map files (D-09); counts of units (H-4); email or other notice when done; a log of start, cancel and failure (D-07); entering a source or a new city (12b-2); manual edits (12c, 12d), which must later add themselves to the stale check of 4.3.

**Release:** together with 12b-1a. No version with 12b-1a alone has been or will be released.

## 3. Decisions

| ID | Decision | Here |
|---|---|---|
| D-01 | Only the city is chosen; data from `OVERPASS_URL` | Publication downloads nothing |
| D-02 | Source columns of `city` | unchanged |
| D-03 | One running update on the platform (preparing or publishing); report 7 days; cancel until confirmation; over 60 minutes or a stopped process ends as failed; nothing continues by itself | 4.4 |
| D-04 | A disabled city's map can be updated and published; it stays disabled | 4.6 |
| D-05 | Warning with an extra tick: a district disappears, or more than 10% of a type would be hidden in the city or in one district | 4.2 |
| D-06 | No undo, and the confirmation says so | 4.9 |
| D-07 | One log entry for each publication, in its transaction, with the person who confirmed | 5.6 |
| D-08 | A new version uses the data last published. Missing data: the map stays and the operator is told | 5.7 |
| D-09 | Files of old maps are kept | 5.3 |
| D-10 | Stand-in for Overpass; a city of its own | 5.11 |
| D-11 | The page of 12b-1a | 4.7 |
| T-4 | A report whose data is gone or replaced is refused | 4.3 |
| T-6 | Container with name, label, memory limit and removal of leftovers | 5.4 |
| T-7 | No events; one long transaction; a change of the city gets 503 | 4.6, 5.3 |
| T-8 | Additions to `api.yaml`; confirm answers 202 | 5.9 |

## 4. Functional behavior

### 4.1. Who

Only a platform admin, checked by `GEO` and through the gateway, with session and CSRF, as for start and cancel. Any platform admin may confirm an update that another started. The role is checked at the confirmation; losing it afterwards stops nothing. No new role or permission of people. One new credential between services is needed (5.8).

### 4.2. Warnings (D-05)

One domain function over the stored report, `warningsOf(report)`. The server decides; the page shows what the server sends.

| Warning | Exactly when |
|---|---|
| `DISTRICT_DISAPPEARS` (district) | the district has the mark `DISAPPEARING` |
| `MANY_HIDDEN` (type) | in the city, for one of the three types, `hidden * 10 > now` |
| `MANY_HIDDEN` (type, district) | the same for one district row without the mark `DISAPPEARING` |

"More than 10%" is strict: 10 of 100 is no warning, 11 is. With `now` 0 nothing is hidden. Objects that move to another district are not hidden. The city and each district are judged separately, so a district of 5 areas warns at 1 hidden area; that is accepted, because the tick costs one click.

A report with warnings is published only when the confirmation says `reviewed: true`; otherwise 409 and nothing is saved. A report without warnings ignores the field. The refusals (no districts, an emptied district) end preparation and need nothing here.

### 4.3. Publish exactly what was reported (G-1, T-4)

- The confirmation names the update ID. A report never changes under one ID, and a new start makes a new ID.
- The publication job **does not download, extract or stage**, and `importCity` is not used. It publishes the staged rows that the report was counted from.
- Order: take the staging lock (`pg_try_advisory_lock(hashtext('osm-import'))`, retried); `BEGIN`; lock the city row `FOR UPDATE`; only then check:
  1. every row of the city in **both** `osm_import.district` and `osm_import.object` carries this update's mark, and both have rows;
  2. the newest `map_release` of the city is the one of the report;
  3. the `MAP_DATA_VERSION` **of the job itself** is the one of the report.
- A failed check ends the update `FAILED` `MAP_CHANGED`.
- `mergeCity` matches again. Its `created`, `updated` and `hidden` must equal the sums of `added`, `changed + returned` and `hidden` of the stored report. Any difference rolls back and ends `MAP_CHANGED`. This also catches a new build with other matching or title rules under the same data version.
- Before confirmation the same facts make the report read `OUT_OF_DATE` as in 12b-1a (`isStaged` reads both staged tables from now on), and confirmation is 409.

### 4.4. States, limits, crashes (G-2, D-03)

| State | Meaning | Leaves to |
|---|---|---|
| `READY` | As 12b-1a | `CONFIRMED`, `CANCELLED`, `EXPIRED`, `OUT_OF_DATE` |
| `CONFIRMED` | Confirmed, not yet taken | `PUBLISHING`, `FAILED` |
| `PUBLISHING` | A job holds it | `PUBLISHED`, `FAILED` |
| `PUBLISHED` | The map is live | A new start |
| `FAILED` | Ended | A new start |

- **Running** is `QUEUED`, `PREPARING`, `CONFIRMED` or `PUBLISHING`. The unique index covers all four, so one update runs on the platform.
- **Derived on every read** from `Clock`, in `stateOf`: `CONFIRMED` or `PUBLISHING` 60 minutes after `confirmed_at` is `FAILED` `TIMED_OUT`; else `CONFIRMED` 5 minutes after `confirmed_at` is `FAILED` `INTERRUPTED`; else `PUBLISHING` with an expired lease (60 s) is `FAILED` `INTERRUPTED`. The limit of preparation stays counted from `started_at` and never applies after confirmation. A `CONFIRMED` or `PUBLISHING` update never expires and is never out of date by the rules of `READY`.
- **Confirmation** is one guarded write under the locks that start and cancel already take: `READY` to `CONFIRMED` with `confirmed_by` and `confirmed_at`. Like a start, it first saves as `FAILED` what already reads as failed in any city, so that a dead update does not hold the one-running index. Order of checks: 401/403; shape of IDs and body (400); 404 city; 404 update ID; 409 when the state is not `READY`; 409 when the report is up to date; 409 when any city has a running update; 409 when the import process gave no sign for 30 s (it could not be cancelled afterwards); 409 when there are warnings and `reviewed` is not `true`.
- **Two admins, double click:** the first gets 202, the second 409. One publication.
- **Cancel** is possible in `QUEUED`, `PREPARING` and `READY` only. In `CONFIRMED`, `PUBLISHING` and `PUBLISHED` it is 409.
- **Start** is refused while any update runs and, as before, while this city has a `READY` report with changes. After `PUBLISHED` or `FAILED` it is possible.
- **Nothing is taken again.** A job that is gone leaves `FAILED`; the admin prepares a new report. A failed publication does not return to `READY` (O-1).
- The staging lock can be held by an import from the terminal. The job waits inside its 60 minutes, the page says "Another map import is running", and it cannot be cancelled.

### 4.5. All or nothing (G-8)

**Live** means what the database says: the rows of `city`, `district`, `geo_object`, `geo_object_source`, and the map files that the newest `map_release` names. The merge, the tiles, the upload, the new `map_release`, the log entry and `PUBLISHED` are one database transaction. Its last statement sets `PUBLISHED` guarded by holder, state `PUBLISHING`, live lease and the 60 minutes; when it changes no row, everything is rolled back. The commit is the single switching point.

File storage has no part in that transaction. Every file is uploaded under the new release ID before the commit, and nothing refers to it until the commit. After a rollback the files stay as unused files; nothing deletes them.

| Interrupted at | Map residents get | Stored state | Read as | Left behind |
|---|---|---|---|---|
| Before taken | old | `CONFIRMED` | `INTERRUPTED` after 5 min | nothing |
| Waiting for the staging lock | old | `PUBLISHING` | `INTERRUPTED` or `TIMED_OUT` | nothing |
| Merge | old | `PUBLISHING` or `FAILED` | `FAILED` | nothing (rolled back) |
| Building tiles | old | same | `FAILED` | a work folder and possibly a container, both removed by the import process |
| Upload | old | same | `FAILED` | unused files in storage, work folder |
| Before the commit | old | same | `FAILED` | the same |
| Commit done, answer lost | new | `PUBLISHED` | `PUBLISHED` | a later "failed" write matches no row |
| After the commit, before the saved data is moved | new | `PUBLISHED` | `PUBLISHED` | moved by a later poll (5.7) |

A failure therefore never shows "The map has not changed" after a change.

### 4.6. What others see

- **Residents** get the old map until the commit and the new one after it, for search, objects and lists of cities and districts. Nothing waits for the publication. Not covered by "all at once": an open page keeps the old map pictures for up to 5 minutes or until it is loaded again, so a click on a vanished object says "no longer on the map"; `catalog-service` and `complaint-service` follow within about a minute, so a complaint from a **new** district in that minute can arrive in "Unrouted".
- A complaint submitted during the publication about an object that will be hidden is accepted and keeps its history.
- **A change of the same city** in the panel (name, time zone, language, enable, disable) waits 2 s for the city row and gets 503 within 4 s, with the present text "Nothing was saved. The map of this city may be being updated. Try again later." This lasts for the whole publication (19 to 57 s for Kyiv, derived, not measured). Changes of other cities answer as usual; with two such waiting changes at once the two connections of admins are both busy for up to 2 s.
- **Updates of other cities:** reading and cancel answer as usual; start and confirmation get 409, naming the city.
- A **disabled** city stays disabled. Its new districts get units only after it is enabled.
- **Open complaints do not change:** unit, district, deadline, names of the time of submission (ADM-04). A unit of a district that disappears becomes inactive through the present synchronisation.

### 4.7. The page

Route as 12b-1a. The note "cannot be published from the panel yet" is removed.

| Case | Shown | Buttons |
|---|---|---|
| `READY` with changes, figures being read | report, "Counting open complaints" | Cancel |
| `READY` with changes, figures read | report, "Effect on work" (4.8), warnings | Publish map, Cancel |
| `READY` with changes, figures unavailable | report, "could not be counted" | Try again, Cancel |
| `READY` up to date | as 12b-1a | Start |
| `CONFIRMED` | waiting to be published, or "does not answer"; report | none |
| `PUBLISHING` | being published, or "another import is running"; report | none |
| `PUBLISHED` | published at; objects not drawn, when more than 0; new districts, when any; report | Start |
| `FAILED` | text with reason | Start |

Another city running: no Start and no Publish in any state. A report without changes is never published. The state is read every 5 s while the update is running (all four states). "Confirmed: by you / by another platform administrator" is shown from `CONFIRMED` on, beside "Started".

**Confirmation dialog:** title, text, the disabled-city note, the list of warnings, and when there are warnings a checkbox. Submitting without the tick keeps the dialog open with an error at the checkbox; the button is not disabled. A `READY` page does not read the state by itself. When the server refuses the confirmation with 404 or 409, the dialog closes, the refusal text is shown and the state is read again (backlog A-2). A refusal message is cleared when the state changes (backlog A-3).

### 4.8. Open complaints affected (G-7)

- **Open** means status `OPEN` or `IN_PROGRESS`, of every moderation status.
- Shown: the number on objects that publishing would hide; and for each disappearing district the number of open complaints of that district. The two overlap and are not added.
- Fixed sentences: disappearing district: its units become inactive, the complaints stay with their units and keep their deadlines. New district: its units have no executors yet. **No number of units** (H-4).
- They are the figures of the moment of reading; a complaint can arrive before the publication.
- Read when the `READY` report is opened and on "Try again". Reading the state again with the same report does not read them again.
- **`complaint-service` not available:** the page says so and does not offer "Publish map". The server does **not** check this at confirmation (H-3): the figures change nothing in what publishing does.

### 4.9. Texts

Both languages together, in `packages/i18n`. Texts of 12b-1a stay unless named. `noPublish` is removed.

| Use | `uk` | `en` |
|---|---|---|
| Button and dialog button | Опублікувати мапу | Publish map |
| Dialog title | Опублікувати мапу? | Publish the map? |
| Dialog text | {{city}}: мешканці одразу побачать нову мапу. Скасувати це в панелі не можна. | {{city}}: residents will see the new map at once. This cannot be undone in the panel. |
| Disabled, in the dialog | Місто залишиться вимкненим. | The city stays disabled. |
| Warnings heading | Увага | Warning |
| District disappears | Район {{district}} зникає. | District {{district}} disappears. |
| Many hidden, city | Буде сховано понад 10% у місті: {{type}}. | More than 10% would be hidden in the city: {{type}}. |
| Many hidden, district | Буде сховано понад 10% у районі {{district}}: {{type}}. | More than 10% would be hidden in district {{district}}: {{type}}. |
| Types in warnings | будівлі; ділянки вулиць; інші території | buildings; street sections; other areas |
| Checkbox | Я перевірив(ла) ці зміни | I have checked these changes |
| Checkbox error | Позначте, що ви перевірили зміни. | Tick that you have checked these changes. |
| Dialog buttons | `common.cancel`; Опублікувати мапу | `common.cancel`; Publish map |
| Effect heading | Вплив на роботу | Effect on work |
| Reading | Рахуємо відкриті звернення… | Counting open complaints… |
| Hidden objects | Відкриті звернення про об’єкти, які буде сховано: {{count}} | Open complaints on objects that will be hidden: {{count}} |
| Disappearing district | {{district}}: відкритих звернень: {{count}}. Підрозділи району стануть неактивними; звернення залишаться в них і збережуть строки. | {{district}}: open complaints: {{count}}. The units of the district become inactive; the complaints stay with them and keep their deadlines. |
| New districts | Нові райони: {{districts}}. У їхніх підрозділів ще немає виконавців. Додайте людей на службовому порталі. | New districts: {{districts}}. Their units have no executors yet. Give them people in the staff portal. |
| Unavailable | Не вдалося порахувати відкриті звернення. Опублікувати мапу можна, коли їх буде пораховано. | Open complaints could not be counted. The map can be published after they are counted. |
| `CONFIRMED` | Публікація чекає на початок. Скасувати її вже не можна. | Publication is waiting to start. It can no longer be cancelled. |
| `PUBLISHING` | Мапа публікується. Мешканці бачать стару мапу, доки це не завершиться. Сторінку можна закрити. | The map is being published. Residents see the old map until it has finished. You may close the page. |
| `PUBLISHED` | Мапу опубліковано: {{time}}. Відкриті сторінки мешканців можуть показувати стару мапу до 5 хвилин. | The map was published: {{time}}. Pages that residents have open can show the old map for up to 5 minutes. |
| Not drawn | Об’єктів, не намальованих на мапі (їх знаходить пошук): {{count}} | Objects not drawn on the map (search finds them): {{count}} |
| Confirmed by | Підтверджено: ви / Підтверджено: інший адміністратор платформи | Confirmed: by you / Confirmed: by another platform administrator |
| Refused | Мапу зараз опублікувати не можна. Перевірте поточний стан. | The map cannot be published now. Check the current state. |
| `MAP_CHANGED` | Мапа або правила її побудови змінилися після звіту. | The map, or the way it is built, has changed since the report. |
| `PUBLISH_UNAVAILABLE` | Сервер зараз не може опублікувати мапу. Зверніться до того, хто обслуговує сервер. | The server cannot publish maps now. Ask whoever runs the server. |

`TIMED_OUT`, `INTERRUPTED`, `INTERNAL`, the silent process, the other import and "failed" keep their texts; "failed" wraps the reason and says "The map has not changed."

### 4.10. Help (DOC-05)

Article `map-update` is replaced by this text (`uk` and `en`); `panel-first-steps` keeps its line, which now reads "**Map update**: update the map of a city with fresh OpenStreetMap data;" / "**Оновлення мапи**: оновити мапу міста свіжими даними OpenStreetMap;".

> **Updating the map of a city.** On **Cities** choose **Map update** beside a city. Choose **Start update**. Fresh OpenStreetMap data is downloaded and compared with the map; residents see the map unchanged. One update runs at a time on the whole platform; it can take up to an hour and you may close the page.
> **The report** counts added, changed, hidden and returned objects, lists the districts and shows the quality of the data. A hidden object is not deleted: complaints about it keep their history. The page also counts the open complaints on objects that will be hidden and in districts that disappear.
> **Publishing.** Choose **Publish map**. If a district disappears, or more than 10% of the buildings, street sections or other areas of the city or of a district would be hidden, tick that you have checked the changes. Once confirmed, publishing cannot be cancelled, and it cannot be undone in the panel. Residents see the old map until it has finished, then the new one; a page that is already open can show the old map for up to 5 minutes. While it runs, changes of this city are not saved.
> **After publishing.** Give people to the units of new districts in the staff portal. A complaint sent from a new district in the first minute can arrive in "Unrouted". Units of a district that disappeared become inactive; their staff finish the open complaints. A disabled city stays disabled, and its new districts get units after it is enabled. Old map files are kept.
> **Cancel, expiry and failure.** **Cancel update** discards the result; it is possible until you confirm. A report expires after 7 days and is out of date when the map data has changed. After a failure the map stays as it was; start again. A mistake in the data is corrected in OpenStreetMap and published by a new update.
> A city without a known source cannot be updated from the panel.

> **Оновлення мапи міста.** На сторінці **Міста** виберіть **Оновлення мапи** біля міста й натисніть **Почати оновлення**. Свіжі дані OpenStreetMap завантажуються та порівнюються з мапою; мешканці бачать мапу без змін. Одночасно на всій платформі виконується одне оновлення; воно може тривати до години, і сторінку можна закрити.
> **Звіт** показує, скільки об’єктів буде додано, змінено, сховано й повернуто, перелічує райони та якість даних. Схований об’єкт не видаляється: звернення про нього зберігають історію. Сторінка також рахує відкриті звернення про об’єкти, які буде сховано, і в районах, що зникають.
> **Публікація.** Натисніть **Опублікувати мапу**. Якщо зникає район або буде сховано понад 10% будівель, ділянок вулиць чи інших територій міста або району, позначте, що ви перевірили зміни. Після підтвердження публікацію не можна скасувати, а в панелі її не можна відмінити. Мешканці бачать стару мапу, доки публікація не завершиться, а потім нову; уже відкрита сторінка може показувати стару мапу до 5 хвилин. Поки триває публікація, зміни цього міста не зберігаються.
> **Після публікації.** Додайте людей до підрозділів нових районів на службовому порталі. Звернення з нового району в першу хвилину може потрапити до черги нерозподілених. Підрозділи району, що зник, стають неактивними; їхні працівники завершують відкриті звернення. Вимкнене місто залишається вимкненим, а його нові райони отримають підрозділи після ввімкнення. Старі файли мапи зберігаються.
> **Скасування, прострочення та помилки.** **Скасувати оновлення** відкидає результат; це можливо, доки ви не підтвердили. Звіт прострочується через 7 днів і стає застарілим, коли дані мапи змінилися. Після помилки мапа залишається такою, як була; почніть знову. Помилку в даних виправляють в OpenStreetMap і публікують новим оновленням.
> Місто без відомого джерела не можна оновити з панелі.

The developer writes the name of the "Unrouted" queue as the present `uk` texts have it.

## 5. Technical design

### 5.1. Changes by module

| Where | Change |
|---|---|
| `GEO/domain` | `map-update.ts`: new states, limits, `stateOf`; `map-report.ts`: `warningsOf` |
| `GEO/application`, `infrastructure`, `api` | confirm; effects; a port for the complaint read; store and guard |
| `GEO/map-import` | new `publication.ts` (the job) and entry `src/publish-job.ts`; `supervisor`, `update-queue`, `job-process` for a second kind of job, containers and the saved data; `job.ts` also stores the effect basis; `tiles.ts` takes container options and a folder and returns the number of objects not drawn; upload without bucket calls for the job |
| `GEO/drizzle/0005_map_publish.sql` | 5.5 |
| `CS` | one internal read, one caller kind |
| `GW` | two routes in `CITY_ADMIN_ROUTES` |
| `AP`, `packages/i18n`, `contracts`, help | 4.7 to 4.10, 5.9 |

`import-job.ts` does not change its imports, so the test of 12b-1a that preparation can neither draw nor store a map stays true. `main.ts` still reaches no `map-import/`, `@aws-sdk/*` or `node:child_process`.

Decision (ADR, proposed): `geo-service` asks `complaint-service` for counts. Rejected: the gateway or the panel joining two answers, because the IDs of hidden objects are not public and the panel would need them. Consequence: the two services call each other at run time, for different reads; neither depends on the other to start or in the build.

### 5.2. The publication job (G-4)

- `take` takes `QUEUED` (preparation) or `CONFIRMED` (publication) with a guarded write that **commits before any work**. `renew` and `fail` accept `PREPARING` and `PUBLISHING`.
- Before the transaction: remove leftover containers; check that Docker answers and the image `msrp-tippecanoe` exists, and that the storage settings are set (`PUBLISH_UNAVAILABLE`); wait for the staging lock, writing `waiting_for_import`.
- The transaction: lock the city row, checks of 4.3, `mergeCity`, compare counts, `ANALYZE geo_object` (G-14), build and check tiles, upload, `map_release`, log, mark of the saved data, last the guarded `PUBLISHED`. **It writes or locks the row of the job only in that last statement**, so that start, cancel and the renewal of the lease never wait for it.
- A storage or Docker failure is `PUBLISH_UNAVAILABLE`. Mixed-up tiles, an error of the merge and anything else are `INTERNAL`. A missing object in the tiles stays a warning; their number is stored.
- Known, accepted (G-11): a district renamed onto the name of a hidden district passes the report and fails the merge on `district_city_name`: rolled back, `INTERNAL`. Backlog.
- The parent kills the publication job and ends its sessions at 60 minutes, at a lost lease and when stopped, as for preparation. After `PUBLISHED` a refused renewal may kill a job that is only tidying up; that is harmless.
- After a failed update its folder is removed as in 12b-1a. A failed publication writes one log line of the process: codes, city ID, update ID, error class or database code; no text of the source, path, address or key (backlog security F-1).

### 5.3. Long transaction (T-7)

Kept as the command does it. It holds the city row and the changed rows until the commit. Readers see the old rows without waiting. `pg_dump` is not blocked. Job connection: `statement_timeout` 10 min, `transaction_timeout` 60 min, `client_connection_check_interval` 5 s, as 12b-1a. The upload has no own limit; the 60 minutes bound it. Files of releases, replaced or unused, are never deleted (D-09), and nothing may delete them by listing a bucket.

### 5.4. Containers (T-6, G-6)

- Publication containers only: `--rm --pull never --network none --name msrp-map-<updateId>-<n> --label msrp.map=<instance> --memory 4g --memory-swap 4g --pids-limit 256 --cap-drop ALL --security-opt no-new-privileges --user <uid>`; only the work folder is mounted; no environment is passed. `<instance>` is derived from the absolute path of `MAP_UPDATE_DIR`, so one installation, or the API stack, never removes another's.
- The work folder is `<MAP_UPDATE_DIR>/<updateId>/tiles`, not the command's `.cache/osm/tiles-<cityId>`.
- One container run lasts at most 10 minutes; then it is removed by name.
- Leftovers: the process removes containers of its label at its start, after killing a publication job and before each publication. A killed Docker client does not stop its container, so removal is by label.
- **No Docker** or no image: `PUBLISH_UNAVAILABLE` before anything is locked. Preparation needs no Docker. The command keeps its present arguments.

### 5.5. Data (migration `0005`, additions only)

- `osm_import.map_update`: state check replaced by one with `CONFIRMED`, `PUBLISHING`, `PUBLISHED`; the one-running index replaced over the four running states; `confirmed_by uuid`, `confirmed_at timestamptz`, `effects jsonb` (IDs of objects that would be hidden; IDs and names of disappearing districts), `not_drawn integer`.
- `city.osm_download_name text`, nullable, letters and hyphens; `UPDATE` gives Kyiv `kyiv`. The command writes it with each publication from a city file.
- `map_release.update_id uuid` and `data_date timestamptz`, nullable: set when the map was made from data of a panel update.
- Replacing a check and an index deletes no data. Journal `when` later than `0004`. The developer checks that `tools/backup` carries the new columns of `city` and `map_release`.

### 5.6. The log entry (D-07, G-13)

One row of `geo_audit_log`, in the publication's transaction: `actor_id` = `confirmed_by`, `entity_type` `CITY`, `entity_id` = city ID, `action` `MAP_PUBLISHED`, `created_at` from `Clock`.

- `old_value`: `releaseId`, `publishedAt`, `dataDate` (each null if unknown), `objects` (active count for `BUILDING`, `STREET_SEGMENT`, `AREA`), `districts` (names `{uk,en}` of active districts).
- `new_value`: the same five for the new release, and `updateId`, `confirmedAt`, `added`, `changed`, `hidden`, `returned` (each per type), `notDrawn`.

No object list, no personal data beyond the staff ID that every entry has. A refused or failed publication writes nothing.

### 5.7. Saved data for a new version (D-08, G-3)

Saved data of a city is `.cache/osm/<osm_download_name>`, the folder the command and `env:start` already read. It now has `release.json` with `cityId` and a release ID, which means: **this data is the data of that release.**

- **Writing the mark.** The publication job writes it into its download folder before the commit, with the new release ID. The command writes it after a publication (new ID). When the command downloads anything, it first removes the mark, so data that was only looked at is never published by an automatic update.
- **Moving.** Commit and swap cannot be one step, so the import process does it afterwards and repeats until done. At every poll, before it cleans folders: for each download folder with a mark whose release is the newest of its city, copy it to `<name>.next`, move `<name>` to `<name>.old`, move `.next` to `<name>`, remove `.old` and the download folder. The whole folder is replaced, so no old `buildings-*` file stays. A mark of a release that does not exist is left to the normal clean-up. This works after a crash at any step, and also when a newer start has replaced the row of the update.
- **Automatic update** (`env:start`, `--if-missing`), when the newest release has an `update_id`: it publishes only if the folder's mark names that release, reads every layer from files and **downloads nothing**. Otherwise (no folder, no mark, another mark, a layer missing): the map stays, it ends successfully, so that `env:start` goes on, and it prints `WARNING: <city> was not updated. The published map comes from the admin panel and its data is not saved here. Update the map in the admin panel, or run pnpm map:import <name> --publish --refresh.` The new release keeps the `update_id` and gets the mark.
- **By hand:** `--publish` without `--refresh` in the same case changes nothing and ends with an error and the same advice; with `--publish --refresh` it works as today and the release has no `update_id`. A run without `--publish` is unchanged.
- A release without `update_id`: everything as today.
- **Download already gone at publication** (someone removed it), or no `osm_download_name`: the publication goes on, one log line says that no data was saved, and the rules above protect the map.
- A new machine or a restore has a newer release than the data there: same rules, so the map stays.
- Not covered: the command running at the very moment of a swap.

### 5.8. Rights and settings (G-5)

| Setting | Who | Note |
|---|---|---|
| `MAP_S3_ACCESS_KEY`, `MAP_S3_SECRET_KEY` | import process, publication job | new; in `.env.example` `${S3_ACCESS_KEY}` and `${S3_SECRET_KEY}` for development |
| `S3_ENDPOINT`, `S3_REGION`, `TILES_BUCKET` | same | present |
| `COMPLAINT_GEO_TOKEN` | `GEO` HTTP, `CS` | new secret, differs from the other tokens of `CS` |
| `COMPLAINT_SERVICE_URL` | `GEO` HTTP | present |

**Operator, production:** create a storage key that may only `s3:PutObject` on `arn:aws:s3:::<TILES_BUCKET>/*`; set it as `MAP_S3_ACCESS_KEY` and `MAP_S3_SECRET_KEY` of the import process; give that process no `S3_ACCESS_KEY`; give the HTTP process neither. The job uploads objects only: **no bucket creation and no policy call**, so a wrong `TILES_BUCKET` is never made public. The bucket exists from the first import by the command. This goes to "Before launch".

Job environments are fixed lists. Preparation: as 12b-1a. Publication: `GEO_DATABASE_URL`, `PATH`, `HOME`, `DOCKER_HOST` when set, the work folder, `S3_ENDPOINT`, `S3_REGION`, `TILES_BUCKET`, the two `MAP_S3_*`. No `OVERPASS_URL` and no token.

**Open risks, stated:** access to Docker is root on the host; the process also reaches the internet and writes the database with the service's user; the allowed key can still overwrite published map files. In development both processes read one `.env` with the all-powerful key.

Missing storage settings do not stop the import process from starting (preparation works); publication then fails with `PUBLISH_UNAVAILABLE`.

**Starters:** `GEO` HTTP and `CS` need the new token wherever they are started (`ensure-env` secrets, `.env.example`, API stack, backup tests, perf, human trials), with their text checks. The import process of `pnpm dev` and of the API stack can publish; backup, perf and human systems give it nothing new.

**Connections:** one job runs at a time with one client, preparation or publication; pools unchanged. The sum stays **125** of 200.

### 5.9. Contracts

`api.yaml` 0.20.0 to 0.21.0, `internal.yaml` 0.11.0 to 0.12.0.

| Route | Answer |
|---|---|
| `POST /admin/cities/{cityId}/map-update/{updateId}/publish`, body `{ reviewed?: boolean }` | 202 `CityMapUpdate`; 400, 404, 409 `CONFLICT` |
| `GET /admin/cities/{cityId}/map-update/{updateId}/effects` | 200 `{ openOnHidden, districts: [{ name, openComplaints }] }`; 404; 409 when not `READY`; 503 when `complaint-service` does not answer in 2 s or the answer is not valid |
| `GET /internal/cities/{cityId}/open-complaints` (`CS`, caller `geo`) | 200 `{ objects: [{ objectId, count }], districts: [{ districtId, count }] }`, open complaints only, no other data; empty for an unknown city; 401 for every other credential |

`CityMapUpdate.update` gets the new states, `warnings?` (`kind`, `type?`, `district?`), `confirmedByMe?`, `publishedAt?`, `notDrawn?`, the failure codes `MAP_CHANGED` and `PUBLISH_UNAVAILABLE`; `report` is sent in `READY`, `CONFIRMED`, `PUBLISHING`, `PUBLISHED`. New values of `state` would matter to an older reader; there is none, as 12b-1a is not released alone. `Cache-Control: no-store`; the gateway forwards only `reviewed`. `effects` asks `complaint-service` only when the report hides something or a district disappears; otherwise it answers zeros. No events.

Permission matrix and bypass tests get both routes; the bypass count of geo admin operations goes from 5 to 7. Pacts: panel to gateway, gateway to `GEO`, `GEO` to `CS`.

### 5.10. Update and going back (G-10)

- **Update:** no update may be running; stop the import process; `pnpm infra:up` (adds the secrets and variables), `pnpm db:migrate`, `complaint-service`, `geo-service`, its import process, `api-gateway`, the panel.
- **Going back:** first let a publication end; then panel, `api-gateway`, stop the import process, `geo-service`, `complaint-service`. New columns stay and older code ignores them. **A published map stays**; there is no previous map to switch to, and a restore loses newer complaints. `ROLLBACK.md` section 2 already excludes these versions until 12j-1.

### 5.11. Tests

API: city M of 12b-1a, made by the command, serial, ended and disabled at the end; the API stack needs Docker and the `MAP_S3_*` values and writes into the tiles bucket of development, as the seed does. A publication is held at a known point by a test transaction that locks `map_release` in `EXCLUSIVE` mode: merge, tiles and upload are then done, the city row is held, readers are free. Terminating the job's database session there gives a real rollback. Failures at each other step, Docker, storage, limits by `Clock` and crashes of the swap are unit tests with fakes. No test deletes by listing a bucket.

### 5.12. Backlog of 12b-1a

In scope: accessibility A-2 and A-3 (the dialog and state changes); security F-1 for publication; performance 4 (stop the import process before a migration, 5.10) and 5 (public answers are compared, AC-02 and AC-05). All other remarks stay in `reviews/backlog.stage3-map-prepare.md`.

### 5.13. Statements of 12b-1a that are replaced on purpose

Its criteria stay locked; these parts no longer describe the product.

| 12b-1a | Statement | Now |
|---|---|---|
| AC-10, spec 4.7, 4.8 | No "Publish" button; a report says the map cannot be published yet | Button and dialog; text removed |
| Spec 4.9, help | "The map cannot be published from the panel yet." | 4.10 |
| AC-02, spec 5.3 | One `QUEUED` or `PREPARING` row only | One row of the four running states |
| Spec 4.3 | The states that `READY` leaves to | `CONFIRMED` added; no cancel after it |
| AC-NFR-01, spec 3 (T-6), 5.2 | The job's environment has no storage key or Docker; the import process needs no Docker and no storage | True for preparation only |
| AC-NFR-01 | `start` of the HTTP process needs no new variable | It needs `COMPLAINT_GEO_TOKEN` |
| Spec 5.6 | No `internal.yaml` change; bypass count 5 | 5.9; 7 |
| `ADM-01` paragraph | The report changes nothing for residents | 9.1 |
| `stage1-map-objects` DF-21 | A new version imports again from the saved download, fetching what is missing | Not for a city published from the panel (5.7) |

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Integrity | After any end other than `PUBLISHED`: `city`, districts, objects, sources, releases, log and saved data as before | AC-05 |
| Reliability | One true end state within 60 minutes of confirmation; no container or work folder after the next start of the import process | AC-04, AC-NFR-01 |
| Others go on | State, and cancel elsewhere, answer as usual; only a change of that city gets 503, within 4 s | AC-05 |
| Security | 5.4, 5.8; codes only | AC-01, AC-NFR-01 |
| Performance | Container 4 GB, 10 min each; job heap 4096 MB; effects within the gateway's 5 s; 125 connections. No time target for a publication: nothing was measured | AC-07, AC-NFR-01 |
| Accessibility (NFR-02, NFR-03) | 360 px, keyboard, no axe A or AA violation | AC-NFR-02 |

Security, performance and accessibility passes are required (risk.md 2).

## 7. Open items

No question blocks the build. The points of 7.1 need the human's word with the approval of the criteria.

### 7.1. Open points for the human

| ID | Point | Recommendation |
|---|---|---|
| H-1 | Requirement change: `ADM-01` and `ADM-10` wording (9.1) | Accept |
| H-2 | New right between services: `geo-service` gets a credential for one read of counts in `complaint-service` (a change of permissions, and a new secret) | Accept. The reconciliation already names the read |
| H-3 | When complaints cannot be counted, only the page closes "Publish map"; the server does not refuse a direct call | Accept: the figures inform and change nothing; a server check would let a `complaint-service` outage block publishing |
| H-4 | No number of units that become inactive, only the sentence (the business analysis proposed the number) | Accept: it needs `catalog-service` and a further credential |
| H-5 | The import process gets Docker and a storage key; the least-privilege key is set by the operator, not by the product (5.8) | Accept for now, and add both to "Before launch" |
| H-6 | The slice touches three services (`geo-service`, `api-gateway`, `complaint-service`), one above the limit of two | Accept: the part in `complaint-service` is one read. The other way is to drop the complaint figures |

### 7.2. Choices made here

| ID | Choice | Reason and the other way |
|---|---|---|
| O-1 | A failed publication ends `FAILED`, not back to `READY` | D-03. Other way: retry without a new preparation, with more states to prove |
| O-2 | 60 minutes from confirmation, 5 minutes to be taken | The same number as D-03. A shorter limit would free the city row earlier after a hang |
| O-3 | Confirmation is refused when the import process is silent | It cannot be cancelled afterwards |
| O-4 | Saved data is tied to a release by a mark; the automatic update downloads nothing for a panel city | Survives a crash, a restore and a new machine |
| O-5 | `--publish` without `--refresh` refuses on data that is not the panel's | Otherwise the command silently returns an older map |
| O-6 | Container 4 GB, 10 min; not measured | Kyiv was never measured |
| O-7 | The number of objects not drawn is shown and logged | Its warning would otherwise be lost |
| O-8 | Only `PutObject` from the job | G-5 |

### 7.3. Not proven

Unit, contract, API and Storybook tests only.

| Point | What is shown | What is not verified |
|---|---|---|
| A Kyiv publication | Order and limits | Time, memory, length of the lock and of the 503, load on residents, search speed afterwards |
| Crash during upload or commit; stopped process or Docker | Fakes; one real terminated session | Real crashes; leftover containers |
| The limited storage key | The job makes only object uploads (fake) | A real restricted key |
| The same result on real data | Small city; count comparison | Stable IDs on Kyiv |
| Saved data | Fakes; command on the small city | A real `env:start` after a raised version, restore, new machine |
| Update, going back, backup with a waiting or publishing update | Text of the migration | All |
| The page in a browser with a screen reader | Storybook | Both |

These go on the release page and into the trials of 12j-1, after the human's word.

## 8. As built

Built as specified, with these points:

- A look at a report (4.3) reads the mark of one staged object, because every import replaces all rows of a city together and a large city has hundreds of thousands. The publication itself still checks every staged row before it changes anything.
- The import command looks at the newest release again once it holds the staging lock (5.7). If the map was published while it waited, it stops with an error and replaces nothing.
- The mark of a moved download is removed before its folder, so a folder that was removed only in part is never taken for the data.
- `MAP_UPDATE_DIR` can be relative; it is resolved at the start, because Docker needs an absolute path.
- The checks before a publication are in `map-import/outside.ts`. The gateway passes the body of a confirmation on as it is, and `geo-service` refuses anything but `reviewed`.
- The publication stories are in `apps/admin-panel/src/map-publish.stories.tsx`, the scenarios in `tests/api/src/map-publish.spec.ts`.
- Not measured: a publication of a whole city as large as Kyiv. It belongs to 12j-1.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md`

The second paragraph under ADM-01 ("A platform admin can start an update ...") becomes:

> A platform admin can update the map of a city from OpenStreetMap in the panel. The update runs in the background and ends with a report of the objects that would be added, changed, hidden and returned, and of the districts. Nothing changes for residents until a platform admin confirms the report. Then exactly the reported data is published, all at once, or nothing changes; this cannot be undone in the panel. A report in which a district disappears, or more than 10% of the buildings, street sections or other areas of the city or of one district would be hidden, needs an extra confirmation. One update runs at a time. A report expires after 7 days. A city without a known source cannot be updated from the panel. A new version of the application keeps using the data published last.

To ADM-10 is added:

> A publication of a map is one entry, with the date of the data, the numbers of objects and the names of the districts before and after, not the values of each object.

### 9.2. Other documents

- `ARCHITECTURE.md`: `geo-service` data (5.5); the import process publishes and needs Docker and a storage key; the routes and the internal read; section 6: the confirmation, a missing object only warns, and "Repeated import" for a panel city (5.7); "Tiles": the city archive holds district names.
- `README.md` (both): the new variables and secret, the storage key of production, Docker for the import process, the order of 5.10, `env:start` for a city published from the panel.
- `ROLLBACK.md`: a published map is not taken back. `PROJECT-SPECIFICATION.md` by `ba-spec-update`.

## 10. Risk gaps and where they are settled

| Gap | Section | Criterion |
|---|---|---|
| G-1 | 4.3 | AC-02, AC-03 |
| G-2 | 4.4, 5.2 | AC-04 |
| G-3 | 5.7 | AC-09 |
| G-4 | 5.2 | AC-05 |
| G-5 | 5.8 | AC-NFR-01 |
| G-6 | 5.4, 5.3 | AC-NFR-01 |
| G-7 | 4.8, 5.9, H-3, H-4 | AC-07 |
| G-8 | 4.5, 5.2 | AC-05 |
| G-9 | 4.2, 4.4 | AC-06 |
| G-10 | 5.9, 5.10, 4.9 | AC-10 (dialog text); order of update and going back is not testable |
| G-11 | 5.2 | accepted, backlog |
| G-12 | 4.4, 4.6 | AC-04, AC-05 |
| G-13 | 5.6 | AC-08 |
| G-14 | 5.2 | not observable from outside |
