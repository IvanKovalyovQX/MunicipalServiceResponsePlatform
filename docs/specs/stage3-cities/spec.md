# Specification: stage3-cities (slice 12a-1)

Stage 3, the platform admin edits, disables and enables cities. Base: commit `3c617f4`. Sources: `reviews/reconcile.stage3-cities.md` (split, D-1 to D-10, technical points; it wins over both analyses), `reviews/ba-business.stage3-cities.md`, `reviews/ba-technical.stage3-cities.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `GW` is `services/api-gateway`, `CAT` is `services/catalog-service`, `AP` is `apps/admin-panel`. Statements about the code come from reading it; nothing was run except a `node` check of the time zone names.

## 1. Goal and user value

The platform admin sees every city, also a disabled one, corrects its name and time zone, disables it and enables it again without a developer and without SQL. Every change is recorded with the old and new values (ADM-01, ADM-10).

## 2. Scope

**In scope:** the list of cities in the panel with disabled ones; edit of name (`uk`, `en`) and time zone; disable and enable; the log; the proof of the log in backups. `GEO`, `GW`, `AP`, plus `packages/contracts`, `packages/i18n`, `docs/help`, `tools/backup`.

**Out of scope:**

- **12a-2 (`stage3-disabled-city`):** statistics of a disabled city, also after a restart of `analytics-service`; the staff portal keeping the city of its staff. Until then both gaps stay as they are.
- **12a-3 (`stage3-city-language`):** the default language (field, column, log, form), `citizen-web` opening in it, and the true text for residents when no city is enabled.
- Opening the pages of a disabled city (12b-2); map import and new cities (12b); boundaries and objects (12c, 12d); a page of the log (12e).
- Any change of `CAT`, `complaint-service`, `identity-service`, `analytics-service`, `notification-service`, `media-service`, `citizen-web`, `service-portal`, events or `internal.yaml`.

**Release:** 12a-1, 12a-2 and 12a-3 are released together.

## 3. Decisions

"Recommended" options, taken from the owner's word "implement everythis as recommended"; they are shown to the owner again with the criteria, before the lock.

| ID | Decision | Here |
|---|---|---|
| D-01 | A changed time zone applies to everything new and to the statistics of all periods, which are counted again. Existing complaints keep their stored zone for dates and emails; deadlines do not move. The admin confirms a text that says so | yes |
| D-02 | `citizen-web` opens in the city's default language if the person has not chosen one; staff applications and emails ignore it; present cities get `uk`. No field before it has an effect | 12a-3 |
| D-03 | Staff and statistics of a disabled city are both repaired | 12a-2 |
| D-04 | The last enabled city may be disabled, with an extra warning | yes; text for residents 12a-3 |
| D-05 | "Disabled" is as already built: no map, no public pages, no new complaints; authors keep theirs; staff finish open complaints (no transfer); deadlines, alerts and emails to authors go on; access requests can only be rejected. Defined in `REQUIREMENTS.md` with this slice | yes |
| D-06 | Confirmation for disabling and for a changed time zone; none for enabling or a changed name | yes |
| D-07 | Two admins at once: version, 409 | yes |
| D-08 | Names `uk` and `en` required, 2 to 80 characters, cleaned as categories, unique in each language among all cities, disabled ones included | yes |
| D-09 | Region names such as `Europe/Kyiv` only; offsets and abbreviations refused. The list always offers the present value; `Europe/Kyiv` instead of `Europe/Kiev` | yes |
| D-10 | The six pages of a disabled city stay closed, with a true text and no "does not exist" | yes |
| C-1 | The new append-only trigger is demanded by the backup proof only when the backup holds the new migration of `GEO` | 5.5 |
| C-2 | Admin writes have their own pool with time limits below the 5 s of the gateway; 503 and nothing is saved later | 5.4 |

## 4. Functional behavior

### 4.1. Who may use what

The list of all cities and the change are for the platform admin only. Guest and resident get 401 `UNAUTHENTICATED`; executor, controller and portal admin 403 `FORBIDDEN`, and in the panel "No access". A change needs the right origin and `x-msrp-csrf`. Sign-in and sessions are unchanged. The public reads of `GEO` stay open without any credential.

### 4.2. Rules

**Change.** One request carries the whole editable state, `{version, name, timezone, enabled}`. "Edit" keeps `enabled`; "Disable" and "Enable" keep name and zone. A disabled city can be edited.

**Order of checks:** origin and CSRF, shape of the ID (gateway), session, role, shape of the body and the names, existence, `version`, time zone, reused names, same content, write.

- A stale `version` is 409 `VERSION_CONFLICT`, also when the content equals the stored one.
- Content equal to the stored one (after cleaning): 200, nothing saved, nothing logged, `version` unchanged.
- A saved change raises `version` by one. A refused change saves and logs nothing.

**Names (D-08).** Cleaned as category names are: invisible characters removed, ends trimmed, inner space runs made one. Then 2 to 80 characters, no control character. The cleaned value is stored and returned. In each language the name differs from that of every other city, ignoring case, disabled cities included; a language whose name stays as it is is not checked. A new name reaches every screen within 5 minutes; files exported earlier keep the old one.

**Time zone (D-09).** Accepted: the stored value of the city, or a name of the shared list: the names of `Intl.supportedValuesOf('timeZone')` with `Europe/Kyiv` in place of `Europe/Kiev`. All have the form `Area/...`; the comparison is exact. So `UTC`, `Etc/GMT+2`, `+02:00`, `EST`, `europe/kyiv` and `Europe/Kiev` are refused, the last unless it is already stored.

**Effect of a changed zone (D-01).** Dates, the card and the emails of a complaint already submitted keep its stored zone; `dueAt` and the end of the reopening window do not change. New complaints, the daily limit, the date filter of staff (within about 1 minute) and the statistics of all periods (within about 5 minutes) use the new zone. So the date filter can differ by one day from the card of an old complaint, and figures can differ from files exported earlier.

**Disable and enable.**

| Event | Result |
|---|---|
| Disable | D-05, all of it built already. `GET /cities`, the map and objects answer without the city at once; the copies in `CAT` and `complaint-service` follow within about 1 minute; a new complaint is refused with 404 at once |
| Enable | No confirmation. The city, its map, units, routes, settings and staff are back; `CAT` pages answer within about 1 minute |
| Disable the last enabled city | Allowed (D-04), with the extra warning |
| A later map import | Keeps name, time zone and status (`tools/osm-import/src/publish.ts`, `ON CONFLICT` sets only `boundary`) |

**Concurrency and waiting.** Two changes of one city with the same `version` give one success and one 409. If the city is locked, above all by a running map import, the change answers 503 `SERVICE_UNAVAILABLE` within 5 s and is **not** saved afterwards. Public reads are not blocked.

### 4.3. The page "Cities" (`/`)

No new page, tab or help link. The list becomes the standard list of the panel (`EntryList`: table in a wide window, cards in a narrow one), from `GET /admin/cities`, ordered by name in the current language, disabled cities among the others. Each entry: name, state "Enabled" or "Disabled" as text with its mark, time zone, "Edit", and "Disable" or "Enable" (accessible names "Edit: {city}" and so on). The name of an enabled city is a link to its categories; the name of a disabled one is plain text.

**Edit dialog.** "Name in Ukrainian", "Name in English", a select "Time zone" with the hint, "Save", "Cancel". The select offers the shared list in alphabetical order and, if it is not in it, the present value; the present value is chosen. The server checks names and zone. If the chosen zone differs from the one the dialog opened with, "Save" sends nothing and opens the zone confirmation; "Cancel" there returns to the form with what was typed.

**Disable** opens a confirmation. It shows the extra warning when no other city of the list is enabled. **Enable** sends at once.

| State | Behaviour |
|---|---|
| Loading | The loading state of `Loaded`; no list |
| Reading failed | General error with "Try again", which reads again; no list |
| No cities | Existing text `admin.noCities` |
| Saving | The confirming button is busy, "Cancel" unavailable, the dialog cannot be closed; "Enable" is busy |
| Saved | Dialog closes, list read again, message: saved, disabled or enabled |
| 400 | At the field, with what was typed kept; from the zone confirmation it returns to the form |
| 409 `CONFLICT`, `REUSED` | At the name field of that language |
| 409 `VERSION_CONFLICT` | Dialog closes, list read again, "Changed meanwhile" |
| 404 | Dialog closes, list read again, `admin.unknownCity` as the message |
| 503 | The "Busy" text: in the open dialog, which keeps what was typed; for "Enable", as the message above the list |
| Other failure | General error, in the same places |

Focus as on the other lists of the panel: back to the used button after "Cancel" or Escape, to the heading if that button is gone.

### 4.4. The six pages of a city that the public list or `CAT` does not give (D-10)

Today such a page says "This city does not exist." It now reads the admin list first:

| The admin list says | The page shows |
|---|---|
| The city is disabled | Title "Closed city", its text, "All cities". No tabs |
| The city is enabled (just enabled, or `CAT` has not read it yet) | Title "Not ready", its text, "Try again" (reads the lists again), "All cities" |
| No such city | As now: "This city does not exist.", "All cities" |
| Not read yet, or failed | Loading; general error with "Try again" |

### 4.5. Texts

Reused: `cities`, `common.*`, `problem.*`, `state.retry`, `fieldError.*`, `admin.noCities`, `admin.unknownCity`, `admin.allCities`, `admin.status`, `admin.edit`, `admin.disable`, `admin.enable`, `admin.save`, `admin.saved`, `admin.nameUk`, `admin.nameEn`, `admin.nameShort`, `admin.nameLong`. New, in `admin.cityEdit`, both languages together:

| Use | `uk` | `en` |
|---|---|---|
| Column of names | Місто | City |
| Time zone (column, field) | Часовий пояс | Time zone |
| Hint | Назва регіону, наприклад Europe/Kyiv. | A region name, for example Europe/Kyiv. |
| State enabled / disabled | Увімкнене / Вимкнене | Enabled / Disabled |
| Edit title | Редагування міста: {{city}} | Edit city: {{city}} |
| Zone title | Змінити часовий пояс? | Change the time zone? |
| Zone text | {{city}}: {{from}} → {{to}}. Новий пояс діятиме для всього нового та для статистики за всі періоди: її буде перераховано, тож цифри можуть відрізнятися від раніше вивантажених файлів. Наявні звернення зберігають попередній пояс у датах і листах, тому фільтр за датою може відрізнятися від картки на один день. Строки не змінюються. Зміна дійде до всіх сторінок приблизно за 5 хвилин. | {{city}}: {{from}} → {{to}}. The new zone applies to everything new and to the statistics of all periods: they are counted again, so figures can differ from files exported earlier. Existing complaints keep the old zone in their dates and emails, so the date filter can differ from a card by one day. Deadlines do not change. The change reaches every page within about 5 minutes. |
| Zone button | Змінити пояс | Change time zone |
| Disable title | Вимкнути місто? | Disable the city? |
| Disable text | {{city}}: мапа й публічні сторінки міста зникнуть, нових звернень не приймуть. Автори й далі бачитимуть свої звернення, а працівники мають завершити відкриті (переміщення неможливе). Строки, сповіщення про прострочення та листи авторам тривають; підписники листів не отримуватимуть і пропущених не отримають. Запити на доступ у це місто можна лише відхилити. Увімкнути місто можна будь-коли. | {{city}}: its map and public pages disappear and no new complaints are accepted. Authors still see their complaints, and staff have to finish the open ones (no transfer). Deadlines, overdue alerts and emails to authors go on; followers get no emails and will not get the missed ones later. Access requests for this city can only be rejected. You can enable the city at any time. |
| Last city warning | Це останнє увімкнене місто. У мешканців не залишиться жодного міста. | This is the last enabled city. Residents will have no city at all. |
| Disabled | Місто вимкнено: {{city}}. | City disabled: {{city}}. |
| Enabled | Місто увімкнено: {{city}}. Його сторінки відкриються приблизно за хвилину. | City enabled: {{city}}. Its pages open within about a minute. |
| Changed meanwhile | Дані міста тим часом змінили. Цього разу нічого не збережено. Перевірте поточні дані. | The city has changed in the meantime. Nothing was saved this time. Check the current data. |
| Busy | Нічого не збережено. Можливо, зараз оновлюється мапа цього міста. Спробуйте пізніше. | Nothing was saved. The map of this city may be being updated. Try again later. |
| Reused name | Місто з такою назвою вже є. | A city with this name already exists. |
| Wrong zone | Оберіть часовий пояс зі списку. | Choose a time zone from the list. |
| Closed city, title | Місто вимкнено: {{city}} | This city is disabled: {{city}} |
| Closed city, text | Його сторінки закриті, доки місто вимкнене. Увімкнути його можна в списку «Усі міста». | Its pages are closed while it is disabled. You can enable it in the list under "All cities". |
| Not ready, title | Сторінки міста ще не готові: {{city}} | The pages of this city are not ready yet: {{city}} |
| Not ready, text | Спробуйте ще раз приблизно за хвилину. | Try again in about a minute. |

"Saved" is `admin.saved` with the new name.

### 4.6. Help

No new article and no new help link (locked: `stage1-help-admin`). `panel-first-steps.md`, both languages:

- In the introduction, "In the panel you set up the published cities." becomes "У панелі ви налаштовуєте міста." / "In the panel you set up the cities."
- Under "Choose a city" the first sentence says that disabled cities are listed too and that the name of an enabled city opens its pages.
- A new section "## Міста" / "## Cities" after "Choose a city": how to edit, disable and enable; that every change is logged; and these sentences:

| `uk` | `en` |
|---|---|
| Назви українською та англійською обов’язкові, від 2 до 80 символів, і не повторюються в інших містах. | Names in Ukrainian and English are required, 2 to 80 characters, and not used by another city. |
| Зміна часового поясу перераховує статистику за всі періоди; строки звернень не змінюються. | A changed time zone counts the statistics of all periods again; deadlines of complaints do not move. |
| Вимкнене місто зникає з мапи й не приймає нових звернень, а відкриті звернення треба завершити. | A disabled city disappears from the map and takes no new complaints, and its open complaints still have to be finished. |
| Строки та листи авторам тривають, а запити на доступ можна лише відхилити. | Deadlines and emails to authors go on, and access requests can only be rejected. |
| Сторінки вимкненого міста в панелі закриті. | The pages of a disabled city are closed in the panel. |
| Кожна зміна записується в журнал, який неможливо редагувати. | Every change is recorded in an audit log that cannot be edited. |

## 5. Technical design

### 5.1. Owner, modules, order

`GEO` owns cities and gets its first writes, staff guard, log and admin pool. No new service, database, dependency or event. Order of work: contracts, domain tests, `GEO`, `GW`, panel.

| Where | Change |
|---|---|
| `packages/contracts` | 5.2; a pure shared time zone list with its unit test |
| `GEO/src/domain` | Name rules (copied from `category-texts.ts`), zone rule, change rule (stale, same, set; action) |
| `GEO/src/application` | Use case with a store interface and `Clock` |
| `GEO/src/infrastructure`, `api` | Store, admin pool, admin controller, guard, request reader |
| `GW` | Upstream that can write to `GEO`, explicit list of the two routes, assertion for audience `geo-service` |
| `AP` | Cities screen and logic, edit dialog, confirmations, missing-city page (4.4), API calls, stories of every state. After a save the admin and public city queries are read again |
| `tools/backup` | 5.5 |
| `packages/i18n`, `docs/help` | 4.5, 4.6 |

### 5.2. API and contracts

`api.yaml` 0.16.0 to 0.17.0, additions only; `internal.yaml` unchanged; no new problem code or field reason. Staff session, platform admin, `no-store`.

- `GET /admin/cities?cursor=&limit=`: a page `{items, nextCursor}` of `AdminCity` `{id, name: {uk, en}, timezone, enabled, version}`, every city, also without a map release.
- `PUT /admin/cities/{cityId}`, body `ChangeCity` `{version, name: {uk, en}, timezone, enabled}`, all required, no other field. 200: the `AdminCity` as it is now.

| Status, `code` | Case | `errors` |
|---|---|---|
| 400 `VALIDATION_FAILED` | ID, cursor, limit, shape, unknown field, value | `version`, `enabled`, `timezone`: `REQUIRED` (absent), `INVALID` (also an empty `timezone`); `name.uk`, `name.en`: `REQUIRED` (absent or empty), `TOO_SHORT`, `TOO_LONG`, `INVALID` |
| 401 `UNAUTHENTICATED`; 403 `FORBIDDEN`, `CSRF_REJECTED` | as other admin routes | |
| 404 `NOT_FOUND` | unknown city | |
| 409 `VERSION_CONFLICT` | stale `version` | |
| 409 `CONFLICT` | name used by another city | `name.uk`, `name.en`: `REUSED` |
| 502 `UPSTREAM_UNAVAILABLE`; 503 `SERVICE_UNAVAILABLE` | `GEO` not reached; lock, time limit or database failure | |

**Guard.** Applies to every route of `GEO`, as in `CAT`: a route that declares nothing is refused. The present public routes (cities, districts, the four object routes, the two health routes) are declared open, each with a test without credentials. The two admin routes need the gateway's service token (`GEO_GATEWAY_TOKEN`, new) and an assertion of a `PLATFORM_ADMIN` (`ASSERTION_PUBLIC_KEY`), checked before anything is read.

**Pacts:** `admin-panel` to `api-gateway` and `api-gateway` to `geo-service`: the list, the `PUT` with 200 and with 409. The present provider verification of `GEO` runs with the guard on.

**Permission matrix and bypass test:** two new rows; the new paths are refused by `GEO` itself without the token and with an invented assertion.

### 5.3. Data and log

Migration `GEO/drizzle/0002_city_admin.sql`, additive, journal `when` 1798243200000 (later than 1798156800000):

- `city.version integer NOT NULL DEFAULT 1` (the importer and the seed insert without it);
- `geo_audit_log` `(id, actor_id, city_id, entity_type CHECK ('CITY'), entity_id, action, old_value jsonb, new_value jsonb, created_at)` with the function and the trigger `geo_audit_log_append_only`, as `catalog_audit_log`.

One row for each saved change, in its transaction: `entity_type` `CITY`, `entity_id` and `city_id` the city, `action` `disabled` or `enabled` when the state changes, otherwise `updated`, the admin's staff ID, the time of the `Clock`, and `old_value` and `new_value` `{name, timezone, enabled}`. No personal data except the ID of the admin. No `MAP_DATA_VERSION` change.

### 5.4. Transaction and time limits (C-2)

`openAdminPool` in `GEO`: at most 2 connections, 1 s to get one. Each admin transaction sets `lock_timeout` 2 s, `statement_timeout` 2 s and `transaction_timeout` 3 s, so it ends within 4 s, below the 5 s of the gateway. It locks the city row, then takes a transaction advisory lock of city changes (so two cities cannot get one name at once), then reads the names, saves and logs. A lock timeout, a cancelled statement, a transaction timeout and a failed or lost connection become 503; a lost connection must not stop the process. Other errors stay 500.

`scripts/connections.spec.mjs` gets the new pool: the sum rises from 120 to **122** of 200 (O-6).

### 5.5. Backup proof (C-1)

`APPEND_ONLY` in `tools/backup/src/domain/databases.ts` gets `geo_audit_log_append_only` with the migration that creates it. A pure function says which triggers a set must have: this one only when the manifest of the set lists a `geo` migration with `createdAt` 1798243200000. The other four are always demanded. So a set made before 12a-1 still passes its check and can be restored; the migrations after the restore then create the log. A unit test covers both sets and ties the number to the journal.

### 5.6. Compatibility, upgrade, going back

- **Upgrade:** `pnpm infra:up` adds `GEO_GATEWAY_TOKEN` to `.env` (`.env.example`, `tests/api/stack/env.ts` and every other starter of `GEO` get it too), then `pnpm db:migrate`, then `GEO`, `GW`, panel. Present cities get `version` 1.
- **Import:** nothing changes. A unit test of the statement of `mergeCity` with a stand-in client states that a conflict sets only `boundary`.
- **Going back one version:** the older code ignores the column and the table and inserts through the default. It has no screen for cities, so **a city disabled with 12a-1 can then be enabled only with SQL**, without a log entry: enable what should stay open before going back. Its backup tool does not check the new trigger, and it refuses a backup made by the newer version. `ROLLBACK.md` section 2 lists the exact migration files; from 12a-1 on the list differs, so that page does not apply until the trial of 12j-1. The build says so there.

### 5.7. Notes for the build

| Risk | What to do |
|---|---|
| The guard closes a public read; five services and the gateway call them | A test for each public route; provider verification with the guard on |
| Own test cities share one name | Name tests use names with a run marker; unchanged names are not checked |
| API tests share seeded cities | Change only cities made by the test (`ownCity()`); close only those |
| The browser's zone list can differ from the server's | The server decides; a refused value shows "Wrong zone" |
| Stories and pacts that expect the public list on `/` | Update; the city pages still use the public list |

### 5.8. Documents that the build updates, after approval

`REQUIREMENTS.md` (9.1), `ARCHITECTURE.md` (9.2), `README.md` upgrade note, `ROLLBACK.md` note, `SLICES.md` (rows 12a-1 to 12a-3). `PROJECT-SPECIFICATION.md` by `ba-spec-update` afterwards.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security (ROLE-02) | 401 or 403 for everybody but the platform admin; CSRF; public reads stay open | AC-01 |
| Integrity | No silent overwrite; no change after a reported failure; answer within 5 s | AC-08 |
| Audit (ADM-10) | One row for each saved change; rows cannot be altered | AC-09 |
| Recovery (NFR-07) | Backups made before this slice still pass their check | AC-10 |
| Accessibility and languages (NFR-01 to NFR-03) | `uk` and `en`; 360 px without sideways scrolling; keyboard; no axe A or AA violation | AC-NFR-01 |

No performance target of its own: the public reads do not change.

## 7. Open items

### 7.1. Choices made here, to be confirmed with the approval

| ID | Choice | Reason |
|---|---|---|
| O-1 | One `PUT` with the whole state, also for disable and enable | One version check and one rule; as for rejection reasons |
| O-2 | The guard covers all of `GEO` and refuses undeclared routes | Same convention as `CAT`; a later admin route cannot be open by mistake |
| O-3 | `UTC` and `Etc/...` are refused; the list is that of 4.2 and lives in `packages/contracts` | D-09 says region names only; the technical review had also allowed `UTC` |
| O-4 | No `defaultLanguage` in column, API or form | D-02: no field before it has an effect |
| O-5 | The log stores the whole `{name, timezone, enabled}` before and after, with `entity_type` `CITY` | As for rejection reasons; 12c and 12d can add types |
| O-6 | New pool of 2, total 122; replaces the number 120 of the locked `stage2-threshold-state` AC-NFR-02 | C-2 needs its own pool. Shrinking the public map pool instead would change unmeasured capacity |
| O-7 | Limits 1 s, 2 s, 2 s, 3 s (5.4) | Total stays below the 5 s of the gateway |
| O-8 | The list of cities becomes the standard list of the panel with state, zone and buttons; replaces part of `stage1-look-admin` AC-03 | A block of links has no place for state and actions; no new page, tab or help link |
| O-9 | The closed page has no "Enable" button, only the way to the list | One place for enabling, with its states |
| O-10 | A "Not ready" page for an enabled city that `CAT` does not know yet | Without it the page would say "does not exist" for about a minute after enabling, against D-10 |
| O-11 | The zone confirmation is a second step of the edit; also when the name changes too | D-06 |
| O-12 | A language whose name stays is not checked for reuse | As for categories; otherwise two equal names from imports or tests block every change |
| O-13 | Help goes into "First steps", not a new article; `settings.md` and `rejection-reasons.md` stay ("A city that is not published" is still true) | Locked article lists |
| O-14 | The last-city warning is computed from the list the panel holds; it is not checked again by the server | D-04 allows the change anyway |
| O-15 | All texts of 4.5 and 4.6 and the wording of 9 | Not given by the decisions |

### 7.2. Not proven

The owner allows unit, contract, API and Storybook tests only. No criterion depends on these; try them in 12j-1.

| Point | What is shown | What is not verified |
|---|---|---|
| A change while a map import runs | The pool limits and the error mapping (unit), the 503 text (Storybook) | A real wait on the lock; that nothing is saved later |
| An import after an edit | The statement of `mergeCity` | A real import and its report, which prints the name from its file |
| Restore of an older backup | The rule of demanded triggers | A real restore and `backup:check` |
| Upgrade of a filled database | Text of the migration and its journal time | The upgrade itself |
| Statistics counted again after a zone change | No code of `analytics-service` changes; its unit tests of periods | The figures on a running stack (5 minutes of memory) |
| Going back one version | Read only | All of it |
| Daily limit of a resident after a zone change | Accepted: the day begins at another moment, so once a resident can send up to twice the daily number | Not tested |
| Zone changed while the city is disabled | Accepted: the date filter of staff in `complaint-service` keeps the old zone until the city is enabled again. 12a-2 looks at it | Not tested |
| Pictures (`test:look`) of the list of cities | Nothing | They change by design |

## 8. As built

Filled in at Stage 9 (spec sync).

## 9. New texts of the requirements and the architecture

To be applied by the build after approval; this specification edits neither file. The default language gets its effect, and NFR-01 its addition, with 12a-3.

### 9.1. `REQUIREMENTS.md`

> - **ADM-01.** Add, edit and disable cities: name, time zone, default language (`uk` or `en`), boundaries. The panel lists every city, also disabled ones. A name is required in `uk` and `en`, is 2 to 80 characters long and is not used by another city in the same language. The time zone is a region name such as `Europe/Kyiv`. A changed time zone applies to everything new and to the statistics of all periods, which are counted again; a complaint already submitted keeps its zone for dates and emails, and its deadlines do not move.
>
>   A disabled city has no map and no public pages and accepts no new complaints. Authors still see their complaints. Staff finish the open ones and cannot transfer them. Deadlines, overdue alerts and emails to authors go on. No role can be requested or approved there; a pending request can only be rejected. Its settings in the panel are closed. Enabling it brings back everything. The last enabled city can be disabled.

> - **ANL-03.** Period boundaries use the city's present time zone, also for past periods.

### 9.2. `ARCHITECTURE.md`

- `geo-service`, data: `city`: id, name (uk, en), timezone, boundary, status, version. `geo_audit_log`: id, actor_id, city_id, entity_type (`CITY`), entity_id, action, old_value, new_value, created_at; append-only.
- Admin API table: `GET /admin/cities` (every city with its `version`, disabled ones too) and `PUT /admin/cities/{cityId}` (name, time zone, state), platform admin only, served by `geo-service`; `/admin/cities` leaves the list of later operations.
- A sentence: `geo-service` checks the service token and the session assertion of its admin routes; its reads for residents and services stay open. A change locks the row of its city and writes one log row in the same transaction.
