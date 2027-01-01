# Specification: stage3-new-city-catalog (slice 12b-2b)

Stage 3, "The catalog of a city with a map exists and its panel pages work before it is opened" (ADM-01, ADM-06, ADM-08, ADM-10, DOC-05). Base: the working tree with slice 12b-2a, taken as present behaviour. Sources: `reviews/reconcile.stage3-new-city-catalog.md` (decisions D-1 to D-10), `reviews/ba-business.stage3-new-city-catalog.md`, `reviews/ba-technical.stage3-new-city-catalog.md`, the [12b-2a](../stage3-new-city/spec.md) specification, `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Lane: critical (new service credential, migration, possible public leak).

`GEO` is `services/geo-service`, `CAT` is `services/catalog-service`, `AP` is `apps/admin-panel`. A city is **prepared** when it was added in the panel, never opened, and has a published map. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin checks and corrects the categories, departments, routes, settings, rejection reasons and overdue thresholds of a new city before residents come. Once the first map is published, the city gets its catalog and the six panel pages work. Residents and other services see nothing of it until it is opened, and opening keeps every change.

## 2. Scope

**In scope:** a new internal route of `geo-service` with its own token; the catalog of a prepared city in `catalog-service`; the six panel pages for it; what other reads answer; the moment of opening; panel states, texts, help and documents.

**Out of scope:**

| Not here | Where |
|---|---|
| Staff requests and roles before a city is opened; opening `units` to other services for it | 12b-2c |
| A warning at opening that counts missing routes or disabled categories (D-6) | can come with 12b-2c |
| Keeping the map data of a panel city for a new application version | 12b-2d |
| Pages of a city that was opened and then disabled (D-4) | stay closed (ADM-01) |
| Refusing a complaint in the first minute after a city is **enabled again** (D-5) | backlog, see 4.4 |
| The staff portal, statistics and the complaint filter | unchanged |

## 3. Decisions

| ID | Decision (human, 2027-01-01: "go with your recommendations for 12b-2b") | Here |
|---|---|---|
| D-01 | One new internal route of `geo-service` lists prepared cities with their active districts, with a new token only for `catalog-service` (`GEO_CATALOG_TOKEN`). The public API and the present internal routes stay as they are. A failure of the new reading does not stop the reading of open cities | 5.2, 5.4 |
| D-02 | All six pages work before opening, with every change, thresholds too. Staff wait for 12b-2c | 4.2 |
| D-03 | Other reads answer 404 for a prepared city as today, the public rejection reasons too. A city that was opened and then disabled answers as now | 4.3 |
| D-04 | Pages of a city that was opened and then disabled stay closed | 4.2, 4.3 |
| D-05 | Complaints in the first minute after the opening are refused until the catalog counts the city as open; never "Unrouted" while an active route exists. For a city enabled again the same only if it is the same rule without extra work; otherwise backlog | 4.4 |
| D-06 | Opening with missing routes, no enabled category or no catalog yet is allowed; dialog and help tell the admin to check first | 4.4, 4.7, 4.8 |
| D-07 | A second map before opening: the catalog follows, as for an open city; changes of the admin stay | 4.1 |
| D-08 | A city without a map has no catalog: closed pages with a text that points to its first map | 4.6 |
| D-09 | One "not open yet" line on all six pages (shared part); "Department added" without the staff portal for such a city | 4.6, 4.7 |
| D-10 | Criteria of 12b-2a that say the pages wait for the opening are replaced by this specification, which names them; the locked file is not edited | acceptance criteria |

## 4. Functional behavior

### 4.1. The catalog of a prepared city

- `catalog-service` reads prepared cities on each synchronisation (`CATALOG_SYNC_SECONDS`, 60; DF-02: at most 2 minutes). For each it saves the districts and gives, by the rules of an open city: once, the initial data of the city (5 categories, 5 departments, 7 settings, 4 rejection reasons); a unit of each department that is not deleted in every active district, with the threshold 20%; once for each district, a route from each category to the unit of its main department.
- All of this for one city is one transaction: there is no state with half a catalog.
- A later publication before the opening is followed in the same way (D-07): a new district gets units and routes; a district that vanished becomes inactive, its units and routes stay stored; changed names of districts are taken; a removed route, a deleted category or department and every other change of an admin stay as they are.
- Initial data is not logged, as now.

### 4.2. The six pages

Only a platform admin, through the gateway with session and CSRF, as now. The admin reads and changes of categories, departments, routes (with units), settings, rejection reasons and overdue thresholds are served when the city is **published or prepared** in the catalog. Rules, refusals, version checks, texts of errors and rows of `catalog_audit_log` are those of an open city. A category can be deleted under the present rules (`complaint-service` answers that it has no complaints). No email follows a threshold (a city without complaints is not judged).

A city without a map and a city that was opened and then disabled refuse all of them with 404 `NOT_FOUND`, as now.

### 4.3. City state against audience

"404" is the present answer for an unknown city, with the same body. "Present" means unchanged behaviour.

| State of the city | Platform admin pages (server) | Residents: public `categories`, `units`, `limits`, `rejection-reasons` | Other services: internal `units`, `structure`, `filters`, `file-limits`, `submission-rules` |
|---|---|---|---|
| Added, no map | 404 | 404 | 404 |
| Prepared, catalog not read yet | 404 (panel: "not ready yet") | 404 | 404 |
| **Prepared, in the catalog** | **200, changes saved** | **404**, `rejection-reasons` too | **404**, all five |
| Open, counted by the catalog | present | present | present |
| Open in `geo-service`, not yet counted by the catalog | 200, changes saved | 404 | 404 |
| Opened, then disabled | present (404) | present (`rejection-reasons` 200, the others 404) | present (200) |

Residents also see nothing of a prepared city in the public lists, search and map (`geo-service`, unchanged). A complaint about an object of it is refused as today, and so is a role request or save in it. `media-service` refuses an upload for it as today.

### 4.4. Opening and the first minute

- Opening is unchanged (12b-2a 4.6): it needs a published map and the dialog. It does not look at the catalog, so a city can be opened with missing routes, no enabled category or no catalog yet (D-06). With no catalog yet, the initial data comes at the next synchronisation, as today.
- Every change made before the opening is kept, initial data and initial routes are not given twice, and the pages stay usable while the catalog learns of the opening.
- `geo-service` opens at once; the catalog counts the city as open at its next successful synchronisation, when it saves `published` and clears the mark in one transaction. **Before that commit** `submission-rules` answers 404, so `complaint-service` answers 502 `UPSTREAM_UNAVAILABLE` and saves nothing; the same request with the same key succeeds later. **After it** the units are active and a new complaint goes to the unit of its route. No complaint of such a city is "Unrouted" while an active route for its category and district exists (D-05).
- **A city enabled again** keeps the present behaviour. `submission-rules` also serves actions of staff and reopening in a disabled city, so the catalog cannot refuse it there without a new parameter or route. That is extra work: backlog (D-05).

### 4.5. The synchronisation

One run, under the present lock, in this order:

1. Read the prepared cities from `geo-service` (new route). Remember success or failure.
2. Read the public list of cities. A failure ends the run as now.
3. Apply the public list and each public city as now. The transaction that publishes a city in the catalog also clears its mark.
4. If step 1 succeeded: apply each listed city that is **not** on the public list of step 2, one transaction each (mark set, 4.1). A city on both lists is open: the public list wins.
5. If step 1 succeeded: clear the mark of every city that is on neither list.

| What fails | Effect |
|---|---|
| Reading of prepared cities (unreachable, timeout after 3 s, any status but 200, a wrong shape, a city or district twice) | Logged. Open cities are read and applied as usual. No prepared city is added or changed and no mark is cleared, except by step 3. Readiness and `first_synced_at` do not depend on it |
| Reading of the public list | As now: the run fails and nothing is applied, prepared cities too |
| Reading the districts of one public city | That city stays as it is. One just opened keeps its mark: the pages work, other reads answer 404, complaints are refused |
| Saving one prepared city | Its transaction is rolled back, its mark is not cleared, the other cities go on. Readiness does not depend on it |

**The moment of opening:**

| In step 1 | In step 2 | Result |
|---|---|---|
| prepared | absent | still prepared; the next run publishes it (opened between the two readings, or not opened) |
| prepared | present | open |
| absent | present | open |
| absent | absent | mark cleared: closed (for example opened and disabled within one interval) |

The order 1 before 2 is required: in the other order a city opened between the readings would be on neither list. A city that was never published in the catalog has no complaints and no staff, so a mark that stays during a failure of step 1 opens nothing to anybody but the platform admin's pages.

The log line of a run holds counts, IDs and kinds of errors only. Its present fields keep their meaning (open cities). `prepared` (number of prepared cities applied) is added when above 0, and a failure of step 1, 4 or 5 carries `prepared: true`. A run whose open cities succeeded stays `APPLIED`.

### 4.6. The panel

| City (from the admin list) | Name in the list of cities | Any of the six addresses |
|---|---|---|
| Not open, no map | no link | Closed: `closedNewTitle`, `closedNewText` (new text), "All cities" |
| Not open, with map | **link** | The page, with `pageNotice`. While the catalog answers 404: the present "not ready yet" with "Try again" |
| Open | link | As now, no notice |
| Disabled | no link | As now (closed) |

- `hasMap` and `awaitsOpening` come from the present `GET /admin/cities`; a missing `hasMap` counts as false.
- A city that is not open and has a map does not need to be on the public list to show its pages.
- `pageNotice` is one paragraph of text under the links to the six pages, in their shared part (`CityLinks`). It is not a live region and not told by colour alone.
- On "Departments" of a city that is not open, the success message of adding is `addedNotOpen`.
- The button "Open", its dialog and the map update page keep their behaviour; three of their texts change (4.7). The hint on "Routes" to check executors in the staff portal stays.

### 4.7. Texts

Both languages together, in `packages/i18n`. Rows with the key of a 12b-2a text replace it; `pageNotice` (`admin.newCity.pageNotice`) and `addedNotOpen` (`admin.departments.addedNotOpen`) are new. All other texts stay.

| Use (key) | `uk` | `en` |
|---|---|---|
| `openText` | {{city}}: мешканці одразу побачать місто, а приблизно за хвилину зможуть надсилати звернення. Спочатку перевірте категорії, маршрути та налаштування міста. Призначити працівників можна лише після відкриття. Доки в підрозділу немає виконавців, над його зверненнями ніхто в місті не працює, а строки тривають. Звернення, надіслане в першу хвилину, може з’явитися на своїй сторінці з затримкою. | {{city}}: residents will see the city at once and can send complaints within about a minute. Check its categories, routes and settings first. Staff can be given only after the opening. Until a unit has executors, nobody in the city works on its complaints, while their deadlines run. A complaint sent in the first minute can take a moment to appear on its page. |
| `opened` | Місто відкрито: {{city}}. Приблизно за хвилину призначте людей до його підрозділів на службовому порталі. | City opened: {{city}}. In about a minute, give people to its units in the staff portal. |
| `closedNewText` | Його сторінки відкриються після публікації першої мапи. Почніть з кнопки «Оновлення мапи» біля міста в списку «Усі міста». | Its pages open after its first map is published. Start with "Map update" beside the city in the list under "All cities". |
| `next` | Тепер перевірте категорії, маршрути та налаштування міста: його сторінки відкриються приблизно за хвилину. Потім відкрийте місто в списку міст. | Next, check the categories, routes and settings of the city: its pages open within about a minute. Then open the city in the list of cities. |
| `pageNotice` | Місто ще не відкрите: мешканці його не бачать. Призначити працівників до його підрозділів можна після відкриття. | The city is not open yet: residents do not see it. Staff can be given to its units after the opening. |
| `addedNotOpen` | Службу додано: {{name}}. Її підрозділи ще не мають виконавців. Призначити їх можна після відкриття міста. | Department added: {{name}}. Its units have no executors yet. They can be given after the city is opened. |

### 4.8. Help (DOC-05)

Both languages. Help checks that compare these articles with earlier approved texts apply these changes on top; a replaced sentence is replaced in the check, and no other expectation is removed. No `see` changes, and no new name in bold.

`docs/help/en/new-city.md`, title "Adding a city":

~~~markdown
# Adding a city

## Before you start

You need the names of the city in Ukrainian and English, its time zone, and two things from openstreetmap.org. The first is the boundary of the city: find the city there, open its boundary relation and copy the link, such as openstreetmap.org/relation/421866. The second is the level of its districts: open the boundary of one district and read its admin_level. A city without districts in OpenStreetMap cannot be added yet.

## Add the city

On **Cities** choose **Add city** and fill in the form. The new city is **Not open yet**: residents do not see it. Two cities cannot have the same boundary, and a city cannot be deleted.

## First map

Choose **Map update** beside the city, then **Start update**. Check the report: the name of the boundary in OpenStreetMap, the districts and the numbers of objects. Then choose **Publish map** and tick that you have checked the changes. Publishing does not open the city.

## Correct a mistake

Until the first map is published, **Edit** can change the boundary and the district level. Cancel a waiting report first; an update that was started with a wrong boundary can be cancelled while it runs. After the first map the source is fixed. A city added by mistake stays closed.

## Check the city

About a minute after the first map, the name of the city on **Cities** opens its pages. Check the categories and their departments, the routes (none should be missing), the settings, the rejection reasons and the overdue thresholds. Change what is needed: the changes stay after the opening. Residents see none of it. Staff cannot be given to the city yet.

## Open the city

Check the city first: it can be opened also with a missing route or without an enabled category. On **Cities** choose **Open** beside the city and confirm. Residents see the city at once and can send complaints within about a minute. Staff can be given only after the opening.

## After the opening

Wait about a minute. Ask the staff beforehand to send their access requests as soon as the city is open. Approve a portal administrator, then give executors to every unit, as described in "First steps in the admin panel".
~~~

`docs/help/uk/new-city.md`, title "Додавання міста":

~~~markdown
# Додавання міста

## Перш ніж почати

Потрібні назви міста українською та англійською, його часовий пояс і дві речі з openstreetmap.org. Перша — межа міста: знайдіть там місто, відкрийте зв’язок (relation) його межі та скопіюйте посилання, наприклад openstreetmap.org/relation/421866. Друга — рівень районів: відкрийте межу одного з районів і подивіться її admin_level. Місто без районів в OpenStreetMap поки що не можна додати.

## Додайте місто

На сторінці **Міста** натисніть **Додати місто** та заповніть форму. Нове місто **Ще не відкрите**: мешканці його не бачать. Два міста не можуть мати однакову межу, а видалити місто не можна.

## Перша мапа

Натисніть **Оновлення мапи** біля міста, потім **Почати оновлення**. Перевірте звіт: назву межі в OpenStreetMap, райони та кількість об’єктів. Потім натисніть **Опублікувати мапу** й позначте, що ви перевірили зміни. Публікація не відкриває місто.

## Виправте помилку

Доки першу мапу не опубліковано, кнопкою **Редагувати** можна змінити межу та рівень районів. Спочатку скасуйте звіт, що чекає; оновлення, запущене з хибною межею, можна скасувати, поки воно триває. Після першої мапи джерело не змінюється. Місто, додане помилково, залишається закритим.

## Перевірте місто

Приблизно за хвилину після першої мапи назва міста на сторінці **Міста** відкриває його сторінки. Перевірте категорії та їхні служби, маршрути (жоден не має бути відсутнім), налаштування, причини відхилення та пороги прострочення. Змініть, що потрібно: зміни залишаться після відкриття. Мешканці нічого з цього не бачать. Призначити працівників у місто ще не можна.

## Відкрийте місто

Спочатку перевірте місто: його можна відкрити і з відсутнім маршрутом, і без жодної ввімкненої категорії. На сторінці **Міста** натисніть **Відкрити** біля міста та підтвердьте. Мешканці одразу побачать місто, а приблизно за хвилину зможуть надсилати звернення. Призначити працівників можна лише після відкриття.

## Після відкриття

Зачекайте приблизно хвилину. Заздалегідь попросіть працівників надіслати запити на доступ, щойно місто відкриється. Схваліть адміністратора порталу, потім призначте виконавців кожному підрозділу, як описано в статті «Перші кроки в панелі адміністратора».
~~~

Other articles:

1. `panel-first-steps`, end of the paragraph "To return to the list of cities ..." / "Щоб повернутися до списку міст ...", add:
   - en: "The name of a city that is not open yet opens these pages once its first map is published."
   - uk: "Назва ще не відкритого міста відкриває ці сторінки після публікації його першої мапи."
2. `panel-first-steps`, under "Set up a city in this order", the sentence "A new city is different: ..." / "З новим містом інакше: ..." becomes:
   - en: "A new city is different: its pages work before it is opened, once its first map is published, and staff can be given only after the opening, see "Adding a city"."
   - uk: "З новим містом інакше: його сторінки працюють ще до відкриття, після публікації першої мапи, а призначити працівників можна лише після відкриття, див. статтю «Додавання міста»."
3. `settings`, the sentences "Each published city has its own. A city that is not published has no such page." / "Кожне опубліковане місто має власні налаштування. Для неопублікованого міста такої сторінки немає." become:
   - en: "Each city has its own. The page opens once the first map of the city is published. It is closed while the city is disabled."
   - uk: "Кожне місто має власні налаштування. Сторінка відкривається після публікації першої мапи міста. Поки місто вимкнене, вона закрита."
4. `rejection-reasons`, the sentences "Each published city has its own list. A city that is not published has no such page." / "Кожне опубліковане місто має власний список. Для неопублікованого міста такої сторінки немає." become:
   - en: "Each city has its own list. The page opens once the first map of the city is published. It is closed while the city is disabled."
   - uk: "Кожне місто має власний список. Сторінка відкривається після публікації першої мапи міста. Поки місто вимкнене, вона закрита."
5. `departments`, section "Add a department", a new paragraph after the numbered list that follows "**The new units have no executors yet**" / "**Нові підрозділи ще не мають виконавців**":
   - en: "In a city that is not open yet, staff can be given only after the opening. There, choose the department for a category first and give the units to executors right after the opening."
   - uk: "У місті, яке ще не відкрите, призначити працівників можна лише після відкриття. Там спочатку оберіть службу для категорії, а підрозділи призначте виконавцям одразу після відкриття."
6. `map-update`, end of the paragraph under "After publishing" / "Після публікації", add:
   - en: "In a city that is not open yet, new districts get units and routes within about a minute, and staff can be given only after the opening."
   - uk: "У місті, яке ще не відкрите, нові райони отримують підрозділи та маршрути приблизно за хвилину, а призначити працівників можна лише після відкриття."

## 5. Technical design

### 5.1. Decision (ADR, short)

`catalog-service` keeps reading `geo-service` by HTTP and answering from its own database. Chosen: a new internal route (D-01). Rejected: new fields on `GET /internal/cities` (widens a closed schema with three consumers and sends disabled cities to the catalog); a hidden state in the public API (mixes it into routes open to everyone); asking `geo-service` when a page opens (no request of the catalog waits for `geo-service`); an event `geo.changed.v1` (an outbox and a consumer for this need). No new service, dependency, event or connection.

### 5.2. Contract and token

`internal.yaml` 0.12.0 to 0.13.0; `api.yaml` is unchanged.

| Part | Rule |
|---|---|
| Route | `GET /internal/prepared-cities` of `geo-service`, operation `listPreparedCities`. Never routed by `api-gateway`. No paging, no parameters |
| Caller | `catalog-service` only, header of the service credential with `GEO_CATALOG_TOKEN`. Every other or missing credential, the gateway's and the other three callers' too: 401. The new token opens no other route |
| Call | Timeout 3 s; a redirect is refused and counts as a failed reading, so the token never goes to another address; the token is never logged |
| 200 | `{ "items": [ { "id": uuid, "districts": [ { "id": uuid, "name": { "uk", "en" } } ] } ] }`, schemas `PreparedCities`, `PreparedCity`, all fields required, no others |
| Content | Every city with `awaits_opening` and at least one `map_release`, with its `ACTIVE` districts, in one statement (one moment). Disabled cities that were open, open cities and cities without a map are not listed |
| `geo-service` start | `GEO_CATALOG_TOKEN` is required; it must differ from `GEO_GATEWAY_TOKEN`, `GEO_ANALYTICS_TOKEN`, `GEO_IDENTITY_TOKEN`, `GEO_COMPLAINT_TOKEN` (five different values). Otherwise the service does not start and names the variables, never a value. The import process does not need it |
| `catalog-service` start | `GEO_CATALOG_TOKEN` is required and must differ from each of its six `CATALOG_*_TOKEN` and `COMPLAINT_CATALOG_TOKEN`. `GEO_SERVICE_URL` is used as now |
| `.env.example` | after `GEO_COMPLAINT_TOKEN`: the comment `# For catalog-service: cities that have a map and are not open yet, with their districts.` and `GEO_CATALOG_TOKEN=<generate>` |
| Tests | the API stack gets `api-tests-geo-catalog`; the log scan and the bypass tests take the new token (five distinct `geo` tokens) |

### 5.3. Data (`CAT`, migration `0006_awaits_opening`)

`ALTER TABLE city ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false;`

Adds only; no row is changed or deleted; the journal `when` is later than `0005`. **No CHECK** that forbids `published` and `awaits_opening` together: after going back the older code sets `published` and does not know the column, and such a CHECK would stop an opened city from ever becoming public.

- A prepared city is `published = false`, `awaits_opening = true`, `synced_at` set. No other state changes its meaning.
- The mark is set only by step 4 and cleared by the transaction that publishes the city (also when `published` is already true and the mark remains) or by step 5.
- A run over an unchanged prepared city writes nothing and takes no lock on its `city` row, so admin changes do not wait for it. `geo_audit_log`, `catalog_audit_log` and the data of `geo-service` are not migrated.
- The developer checks that `tools/backup` carries the new column.

### 5.4. Changes by module

| Where | Change |
|---|---|
| `GEO` | `MapCatalog` read of prepared cities; the route; caller `catalog` in the access guard and settings |
| `CAT` synchronisation | order and steps of 4.5; the HTTP reader sends the token and refuses a wrong answer as a whole; the writer gets "apply prepared city" and "clear marks" |
| `CAT` reads | one refusal by audience instead of `mustBePublished`: **public** (`published`: public `categories`, `units`, `limits`), **also disabled** (`published` or not prepared: public `rejection-reasons` and the five internal reads), **panel** (`published` or prepared: admin reads and changes). The check runs before "not ready" |
| `CAT` admin stores | every place that demands a published city uses the panel condition (`inCity`, `readPage`, settings read, unit list, the lookups of category, department, reason, route and threshold by their own ID): one shared definition, so that no page reads and then refuses to save |
| `AP` | `PanelCity.hasMap`; `CityPage` order: unknown, not open without map, not open with map (page), disabled, not public; link in the list; `pageNotice`; `addedNotOpen` |
| `packages/i18n`, `docs/help` | 4.7, 4.8 |
| `tools/overpass-double` | only if a test needs other districts for a second publication |

`identity-service`, `complaint-service`, `media-service`, `analytics-service`, `notification-service`, `api-gateway`, the staff portal and `citizen-web` are unchanged.

Present tests that state replaced behaviour change with it: the story `ClosedNewPage` (now a city without a map), the list story (a name with a map is a link), the text and help checks of 12b-2a, the token checks of `geo-service`, and any test that expects 404 from the admin routes of a prepared city.

### 5.5. Update and going back

- **Update:** `pnpm infra:up` (adds the token), `pnpm db:migrate`, then `geo-service`, then `catalog-service`, then the admin panel. A new catalog with an old `geo-service` fails only the new reading. A new panel with an old catalog shows "not ready yet" for a prepared city. Cities prepared before the update get their catalog at the first run.
- **Going back:** admin panel, then `catalog-service`, then `geo-service`. The column and the catalog of prepared cities stay. The older version closes their pages; opening keeps their catalog and gives no initial data twice. Two effects last while the older `catalog-service` runs: public `rejection-reasons` answers for a prepared city, and a complaint in the first minute after its opening can be "Unrouted". A mark left by an opening on the older version is cleared by the next run of the new one.

### 5.6. Tests

Unit, contract, API and Storybook only.

- Unit: the synchronisation with fakes (order, both tables of 4.5); the refusal by audience; publish clears the mark in the same transaction; settings; migration text.
- Contract: `catalog-service` to `geo-service` for the new route and its provider state; in the provider tests of `catalog-service` a state "prepared city" in which each read of another service is 404.
- API: new cities with a random relation number answered by the stand-in. The first minute is held open by locking the catalog's row of the city (`FOR UPDATE`) while it is opened; the synchronisation then cannot count it open.

Integration tests, browser journeys, look and speed runs are not run.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security | New route: one caller, own token; a prepared city answers 404 to every reader but the platform admin; changes only platform admin with CSRF | AC-01, AC-03, AC-04 |
| Reliability | A failure of the new reading changes nothing for open cities or readiness | AC-09 |
| Accessibility (NFR-02, NFR-03) | 360 px and 1280 px without sideways scrolling, keyboard only, no axe A or AA violation | AC-NFR-01 |
| Observability | Log lines of runs hold counts, IDs and kinds of errors only; no token | AC-09 |

No performance target: prepared cities are few, and one more request is made each run.

## 7. Open items

No question blocks the build. D-1, D-3, D-5 and D-6 were answered before the human saw the tables of the analyses, so they are named in full with the criteria, before the lock.

| ID | Point for the human | Recommendation |
|---|---|---|
| H-1 | Confirm D-01 (a new internal credential and route, a change of permissions), D-03 (404 for every reader but the panel), D-05 (complaints refused with 502 for about a minute) and D-06 (a city with an incomplete catalog can be opened) | Confirm |
| H-2 | D-05 for a city enabled again is not built: its first minute can still give "Unrouted", because the same read serves staff of disabled cities | Accept; backlog |
| H-3 | After going back, the older catalog shows the rejection reasons of a prepared city to whoever knows its random ID, and can leave a first complaint "Unrouted" (5.5) | Accept and record in `ROLLBACK.md`; no manual SQL step |
| H-4 | On "Routes" and in its help the admin is told to check executors in the staff portal, although none can be given before the opening | Leave it; 12b-2c makes it true |
| H-5 | The new wording of `ADM-01` (9.1) | Accept |

**Not proven** by the allowed tests: lock waits between the synchronisation and admin changes, the real one-minute interval, the migration on a copy of real data, update and going back, a real second city, a screen reader.

## 8. As built

Built on 2027-01-01 as specified, with these points:

- **An error after the open cities were saved does not make the run fail.** The run was marked as successful by then, so it stays so, and the error is in its log line. Nothing that happens with waiting cities makes a failed run successful or a successful one failed.
- **A ready photo for a city that is not open (AC-05)** cannot be made in the product: `media-service` refuses the upload while the catalog answers 404. The API test sends the photo for another city and moves that one row by SQL. For a resident the refusal of the first minute therefore comes at the upload already.
- **A district is recognised by its OSM ID, then by its name, then by its area (AC-08).** One with another ID and name on the same ground is therefore the same district. This is the rule of the map import, not of this slice.

Not proven: a failed, slow or invalid reading between the real services, an admin change during a run, that an unchanged run takes no lock (only the statements are checked), the update order, going back to an older version, the migration on real data, backup and restore of the new column, a real second city, a screen reader. Integration tests, browser journeys, look and speed runs were not run.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md`

Under ADM-01, in the paragraph "A platform admin adds a city ...", after its last sentence ("A city without districts in OpenStreetMap cannot be added yet."):

> Once its first map is published, a platform admin can manage its categories, departments, routes, settings, rejection reasons and overdue thresholds before it is opened; before that these pages are closed. Residents and other services see nothing of them until the city is opened, and opening keeps what was changed.

### 9.2. `SLICES.md`

The row 12b-2b becomes (status `in progress` during the build, `done` at acceptance):

| Slice | Result | Requirements | Status |
|---|---|---|---|
| 12b-2b | The catalog of a city with a published map exists and its six panel pages work before it is opened | ADM-01, ADM-06, ADM-08 | in progress |

### 9.3. `ARCHITECTURE.md`

The `city` line of `catalog-service` becomes:

> - `city`: id, published, awaits_opening, synced_at?, initial_data_at?; a copy of what `geo-service` publishes, and of the cities that have a map and are not open yet (`awaits_opening`)

The paragraph "`catalog-service` learns cities and districts from the public API of `geo-service` ..." becomes:

> `catalog-service` learns cities and districts of `geo-service` every 60 s: first the cities that have a map and are not open yet, from `GET /internal/prepared-cities`, then the public list. A city on both lists is open. A failure of the first reading changes nothing for open cities and not the readiness. It answers reads only from its own database. The synchronisation never deletes units or routes. Each city and each district gets its initial data once; later changes are never undone. Only the routes of the platform admin serve a city that is not open; every other read answers as for an unknown city. An opened city counts as open there from the run that publishes it; until then a new complaint is refused.

After the paragraph "`GET /internal/cities` answers ...", a new paragraph:

> `GET /internal/prepared-cities` of `geo-service` answers `catalog-service` only, with `GEO_CATALOG_TOKEN`: every city that has a map and is not open yet, with its active districts.

### 9.4. `README.md` files

Root `README.md`, the paragraph "A new city is added on **Cities** ..." becomes:

> A new city is added on **Cities** in the panel: its boundary and district level from openstreetmap.org, then its first map, then, about a minute later, a check of its categories, routes and settings on its pages, then **Open**. The map bucket has to exist already: the first `pnpm map:import` or the seed creates it. A panel city has no saved download; after a version with newer map data, update its map in the panel.

Root `README.md`, at the end of the paragraph "Local credentials are in `.env` ...":

> `geo-service` and `catalog-service` also need `GEO_CATALOG_TOKEN`: without it neither starts. `catalog-service` has a new migration, which `pnpm env:start` runs. Start `geo-service` first, then `catalog-service`, then the admin panel.

`docs/app-core/README.md`, "Update from stage 2": in the list of variables that `pnpm infra:up` adds, `GEO_CATALOG_TOKEN` follows `GEO_COMPLAINT_TOKEN`.

### 9.5. `ROLLBACK.md`

Section 6, a new point after the one about a city added in the panel:

> - The catalog of a city that has a map and is not open stays, and so does the column `city.awaits_opening` of `catalog-service`. Go back with the admin panel first, then `catalog-service`, then `geo-service`. The older version closes the pages of such a city and keeps its catalog when it is opened. While the older `catalog-service` runs, `GET /api/v1/cities/{id}/rejection-reasons` answers for such a city, and a complaint sent in the first minute after its opening can arrive in "Unrouted".

`PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.
