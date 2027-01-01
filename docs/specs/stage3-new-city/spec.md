# Specification: stage3-new-city (slice 12b-2a)

Stage 3, "A new city is added from the panel" (ADM-01, ADM-10, DOC-05). Base: commit `ee65672` with slice 12b-1b in the working tree, taken as present behaviour. Sources: `reviews/reconcile.stage3-new-city.md` (decisions D-1 to D-9), `reviews/ba-business.stage3-new-city.md`, `reviews/ba-technical.stage3-new-city.md`, the [12b-1a](../stage3-map-prepare/spec.md) and [12b-1b](../stage3-map-publish/spec.md) specifications, `REQUIREMENTS.md`, `ARCHITECTURE.md`, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`GEO` is `services/geo-service`, `GW` is `services/api-gateway`, `AP` is `apps/admin-panel`. A city is **not open** when it was added in the panel and never opened. **Opening** is the first enabling of such a city. A city **has a map** when it has a published `map_release`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A platform admin adds a city with the source of its map, publishes its first map and opens it, without a developer and without a command. Residents then see the city, and about a minute later their first complaint is accepted and routed to a unit.

## 2. Scope

**In scope:** adding a city; entering and correcting its source; the state "Not open yet"; the first map (name of the boundary in the report, the extra tick); opening; the panel, texts, help and log entries for these; documents.

**Out of scope:**

| Not here | Where |
|---|---|
| Categories, departments and the other panel pages of a city before it is opened | 12b-2b |
| Staff requests and roles before it is opened | 12b-2c |
| Keeping the map data of a panel city for a new application version | 12b-2d; exception in `ADM-01` (9.1) |
| Districts drawn by hand; a city without districts in OpenStreetMap | 12c |
| Deleting a city; giving a source to a present city that has a map and none | not planned (D-4) |
| A check by the import command that no other city has its boundary | open item H-2 |
| Reading the possible district levels, searching a city by name | not planned (D-3) |
| Lists of statistics and of the complaint filter, which show a city that is not open as "(disabled)" | unchanged, accepted |

A real second city should open only after 12b-2b and 12b-2c are built (D-1). Until then the opening dialog says what can be set up only afterwards.

## 3. Decisions

| ID | Decision (human, 2027-01-01) | Here |
|---|---|---|
| D-01 | "Ready for its first complaint" means catalog checked and staff assigned before residents come in, reached by 12b-2a to 12b-2c together | 2, 4.6 |
| D-02 | A new city is "Not open yet", shown apart from "Disabled" | 4.1 |
| D-03 | The source is the link or number of the boundary on openstreetmap.org and the district level; the report shows the OpenStreetMap name and the districts found | 4.2, 4.4 |
| D-04 | The source changes until the first map, not while an update runs or a report waits. No deletion: a city added by mistake stays closed | 4.3 |
| D-05 | Opening only with a published map, refused by the server; the first opening asks for confirmation | 4.6 |
| D-06 | The first map always needs the tick | 4.5 |
| D-07 | A city without districts is refused with a clear text until 12c | 4.4 |
| D-08 | 12b-2d is built before `MAP_DATA_VERSION` next grows; until then an exception in `ADM-01` | 2, 9.1 |
| D-09 | Filled in beforehand: language `uk`; time zone empty | 4.8 |

Also agreed in the reconciliation: two cities never share a source; `city.boundary` must become optional, because a city exists before its map; enabling makes the catalog possible and lets residents in at once.

## 4. Functional behavior

### 4.1. Who and which states

Only a platform admin adds a city, changes a source and opens a city, through the gateway with session and CSRF, as for the present city change. No new role or credential.

| State | Stored | Panel | Residents | Staff, other services |
|---|---|---|---|---|
| Added, no map | `DISABLED`, `awaits_opening` | "Not open yet", "No map yet"; Edit, Map update | nothing | as a disabled city |
| Map published, not open | `DISABLED`, `awaits_opening` | "Not open yet"; Edit, Open, Map update | nothing | as a disabled city |
| Open | `ACTIVE` | "Enabled" | map and complaints | as now |
| Disabled later | `DISABLED` | "Disabled", as now | nothing | as now |

A city never returns to "Not open yet". Present cities are never "Not open yet". A publication never opens or enables a city.

### 4.2. Adding (D-03, D-09)

A new city gets a random ID, version 1, no boundary, status `DISABLED`, `awaits_opening` true. All of these fields are required:

| Field | Rule | Wrong |
|---|---|---|
| `name.uk`, `name.en` | Present rules (2 to 80 characters, normalised, not used by another city in that language) | 400 `REQUIRED`, `TOO_SHORT`, `TOO_LONG`, `INVALID`; 409 `REUSED` |
| `timezone` | One of `TIME_ZONES` | 400 |
| `defaultLanguage` | `uk` or `en` | 400 |
| `source.boundary` | Text of at most 200 characters, trimmed: a number from 1 to 999999999 (up to 9 digits), or a relation link (below) | 400 `REQUIRED`, `INVALID`; 409 `REUSED` |
| `source.districtLevel` | Whole number from 1 to 11 | 400 `REQUIRED`, `INVALID` |

**Accepted link:** optional `http://` or `https://`, optional `www.`, then `openstreetmap.org/relation/<number>`, optionally followed by `/`, `?...` or `#...`. The host is matched without case. Everything else is `INVALID`, also a way or node link and any other host. Only the number is taken from the text. **The server never opens an address that a user typed**; the import process asks `OVERPASS_URL` only. Saving a source asks nothing of OpenStreetMap.

All wrong fields are named at once. Nothing is saved on any error.

**Never shared:** no two cities have the same relation, whatever the level, disabled and not-open cities too. Names and relation are checked and the row is written under the one lock of city changes, so of two admins who add the same source or name at once one gets 201 and the other 409. A repeated request after a lost answer gets 409 for the name and the source; that is accepted.

### 4.3. Changing the source (D-04)

`source` is an optional field of the present city change, with the rules of 4.2. Without it, or equal to the stored one, nothing about the source happens. A different source is saved only when:

1. no other city has the relation (409 `source.boundary` `REUSED`);
2. the city has no map (409, field `source`);
3. no update of the city is `QUEUED`, `PREPARING`, `CONFIRMED` or `PUBLISHING`, and no report of it reads `READY` (409, field `mapUpdate`). States are those derived by `stateOf`, so a failed, expired or outdated update does not block.

In the same transaction the stored update of the city is deleted (its staged rows may stay: nothing reads them without their update, and the next import replaces them). So no report made from the old source can ever be confirmed or published. After the first publication the source is fixed, also while the city is not open. A city added by mistake stays closed; its names, and before its first map its source, can be changed to free them.

### 4.4. The first update of the map

The update of 12b-1a and 12b-1b is used as it is. A city without release, districts or objects already works in that code: every district is `NEW`, every object `added`.

Additions:

- **Name of the boundary (D-03).** Before the layers, the preparation job asks `OVERPASS_URL` once for the tags of the relation (`rel(<id>);out tags;`). The report gets `sourceName`: `uk` is `name:uk`, else `name`; `en` is `name:en`, else `name`; if one side is still empty it takes the other; `null` when the relation has none of the three or is not in the answer. The value passes the same source check (255 characters). The value is cleaned as a city name is (`normaliseName`); a value with control characters counts as absent. It is shown as plain text and never logged. The answer to this request is an element with tags only, without members or geometry, which the source check must accept for it; the limits and the refusal of redirects of the download apply. This request is made for every update from the panel, is not one of `cityLayers`, is not part of the saved data and is not made by the command. A failure is `SOURCE_UNAVAILABLE`.
- **No districts (D-07).** `NO_DISTRICTS`, as now. For a city without a map the page adds what to check.
- **Districts but nothing in them.** New failure `NO_OBJECTS`: no staged object lies in a district. Checked after `NO_DISTRICTS` and `DISTRICT_EMPTIED`. Today such a report reads "out of date" at once.

A wrong but valid relation is not detected by the server. The admin checks the name and the districts in the report.

### 4.5. Publishing the first map (D-06)

`warningsOf(report)` adds `{ kind: 'FIRST_MAP' }` when the report has no `mapPublishedAt`, that is, the city had no map when it was compared. So the present rule applies: without `reviewed: true` the confirmation is 409 and nothing is saved. No other new rule of confirmation, publication, states or limits. The `MAP_PUBLISHED` entry has `null` old release, publication and data date, zero counts and no districts; that is already valid.

The city stays not open. Residents, the public lists, search and `catalog-service` learn nothing of it. A later update of a city that is not open but has a map works as for a disabled city.

### 4.6. Opening (D-05, D-01)

- Opening is the present change with `enabled: true`. It is refused (409 `CONFLICT`, field `enabled`) while the city has no map. The rule holds for every change from disabled to enabled; all present cities have a map, so nothing changes for them.
- The map is looked for **after** the row of the city is locked, in a statement of its own, so that a publication that has just committed is seen.
- **Against a publication:** the publication holds the row of the city, so an opening during it gets 503 within 4 s (the present "busy" text). Before its commit there is no map (409); after it the opening succeeds. A publication changes no `version`.
- **Against other updates:** a waiting report or a running preparation does not block the opening of a city that has a map.
- The opening sets `awaits_opening` false. Residents see the city at once; `catalog-service` gives it the initial catalog, units and routes within about a minute; until then a complaint cannot be submitted (present behaviour of enabling). The first complaint is then accepted and routed to a unit, which has no staff until they are given in the staff portal.
- `complaint-service` learns of the city on its own, within about a minute too. A complaint accepted before that can show "not found" on its public page and on the object until then. This is accepted (present behaviour of a newly published city), and the opening dialog says it.
- The confirmation is a step of the panel. The API has no extra field for it.

### 4.7. The log (ADM-10)

Table `geo_audit_log`, one row in the transaction of the change, `entity_type` `CITY`, the admin as actor.

| Change | `action` | `old_value` | `new_value` |
|---|---|---|---|
| Added | `created` | `null` | name, timezone, enabled false, defaultLanguage, source |
| Opening | `opened` | present content, source | present content, source |
| Source changed (with or without names, zone, language) | `updated` | present content, old source | present content, new source |
| Other changes | as now | as now | as now |

`source` is `{ relationId, districtLevel }`. The typed text is not kept. A refusal writes nothing. Start, cancel and failure of an update stay unlogged.

### 4.8. The panel

**Cities.** A button "Add city" above the list, also when the list is empty. It opens a dialog: name in Ukrainian, name in English, time zone (nothing chosen), default language (`uk` chosen), boundary, district level (nothing chosen; 1 to 11), "Cancel", "Add". Errors stand at their fields and the dialog stays open. For a used boundary the panel names the city that has it, from its own list. On success the dialog closes, the list is read again and the notice `added` is shown. The city has no link on its name.

| City | State text | Buttons |
|---|---|---|
| Not open, no map | "Not open yet" and "No map yet. ..." | Edit, Map update |
| Not open, with map | "Not open yet" | Edit, Open, Map update |
| Others | as now | as now |

**Open** asks with a dialog (`openTitle`, `openText`, buttons "Cancel" and "Open city"). On success: notice `opened`. Refused for a missing map: `noMapRefused`, and the list is read again. The list is also read again when the page is opened, so that "Open" appears after a publication.

**Edit** of a city without a map has in addition the boundary (filled with the stored number) and the level, with the hint that a change removes the last report. A city that is not open and has a map shows the source as a line, not editable. Other cities: the dialog is unchanged.

**A page of a city that is not open** opened by its address shows `closedNewTitle` and `closedNewText` with "All cities", instead of the texts of a disabled city.

**Map update page** of a city that is not open: the source line (`sourceLine`) under the introduction; the notice `notOpen` instead of the disabled one; the introduction `introNew`. The source line is shown for every city that has a source. The report shows `sourceName`, or `sourceNoName` when it is `null`; a stored report without the field shows neither.

| Case | Text instead of the present one |
|---|---|
| Publish dialog, city not open | `publishTextNew`; no "city stays disabled" line |
| `PUBLISHING`, city not open | `publishingNew` |
| `PUBLISHED`, city not open | `publishedNew`, and below it `next`; the "New districts" sentence is not shown |
| `PUBLISHED`, first map, city open meanwhile | `publishedFirst`; "New districts" as now |
| `FAILED` `NO_DISTRICTS` or `NO_OBJECTS`, city without a map | reason as in 4.9 |

"Open" is not a button of the map update page: the sentence `next` leads to the list.

### 4.9. Texts

Both languages together, in `packages/i18n`. Present texts stay unless named. Keys are for reference; the developer may nest them as the files do.

| Use (key) | `uk` | `en` |
|---|---|---|
| `add` button | Додати місто | Add city |
| `addTitle` | Нове місто | New city |
| `addIntro` | Мешканці не побачать місто, доки ви його не відкриєте. Видалити місто не можна. | Residents do not see the city until you open it. A city cannot be deleted. |
| Zone, nothing chosen | Оберіть часовий пояс | Choose a time zone |
| `boundary` label | Межа міста в OpenStreetMap | City boundary in OpenStreetMap |
| `boundaryHint` | Посилання на зв’язок (relation) на openstreetmap.org або його номер, наприклад https://www.openstreetmap.org/relation/421866. | The link of the boundary relation on openstreetmap.org, or its number, for example https://www.openstreetmap.org/relation/421866. |
| `level` label | Рівень районів | District level |
| `levelHint` | Значення admin_level меж районів в OpenStreetMap. У Києві це 10. | The admin_level of the district boundaries in OpenStreetMap. In Kyiv it is 10. |
| Level, nothing chosen | Оберіть рівень | Choose a level |
| Submit | Додати | Add |
| `boundaryWrong` (missing or invalid) | Вставте посилання на межу (relation) з openstreetmap.org або її номер. | Paste the link of a boundary relation from openstreetmap.org, or its number. |
| `levelWrong` | Оберіть рівень районів. | Choose the district level. |
| `boundaryUsed` | Цю межу вже використовує інше місто: {{city}}. | Another city already uses this boundary: {{city}}. |
| `boundaryUsedUnknown` (city not in the list) | Цю межу вже використовує інше місто. | Another city already uses this boundary. |
| `added` | Місто додано: {{city}}. Мешканці його не бачать. Тепер опублікуйте його першу мапу на сторінці «Оновлення мапи». | City added: {{city}}. Residents do not see it. Now publish its first map on its "Map update" page. |
| `stateNew` | Ще не відкрите | Not open yet |
| `noMap` | Мапи ще немає. Відкрити місто можна після публікації мапи. | No map yet. The city can be opened after its map is published. |
| `open` button | Відкрити | Open |
| `openTitle` | Відкрити місто? | Open the city? |
| `openText` | {{city}}: мешканці одразу побачать місто й зможуть надсилати звернення. Категорії, служби та інші сторінки міста з’являться приблизно за хвилину. Налаштувати їх і призначити працівників можна лише після відкриття. Доки в підрозділу немає виконавців, над його зверненнями ніхто в місті не працює, а строки тривають. Звернення, надіслане в першу хвилину, може з’явитися на своїй сторінці з затримкою. | {{city}}: residents will see the city at once and can send complaints. Categories, departments and the other pages of the city appear within about a minute. They and the staff can be set up only after the opening. Until a unit has executors, nobody in the city works on its complaints, while their deadlines run. A complaint sent in the first minute can take a moment to appear on its page. |
| `openConfirm` | Відкрити місто | Open city |
| `opened` | Місто відкрито: {{city}}. Його сторінки відкриються приблизно за хвилину. Тепер призначте людей на службовому порталі. | City opened: {{city}}. Its pages open within about a minute. Now give people to its units in the staff portal. |
| `noMapRefused` | Місто ще не має опублікованої мапи. | The map of this city is not published yet. |
| `sourceHint` (edit) | Якщо змінити джерело, останній звіт буде видалено. | Changing the source removes the last report. |
| `sourceFixed` | Джерело мапи не можна змінити після публікації першої мапи. | The map source cannot be changed after the first map is published. |
| `sourceBusy` | Джерело мапи зараз не можна змінити: оновлення мапи триває або звіт чекає. Скасуйте оновлення або дочекайтеся його завершення. | The map source cannot be changed now: an update of the map runs or a report waits. Cancel the update or wait until it has finished. |
| `sourceLine` | Джерело: зв’язок OpenStreetMap {{relation}}, рівень районів {{level}}. | Source: OpenStreetMap relation {{relation}}, district level {{level}}. |
| `closedNewTitle` | Місто ще не відкрите: {{city}} | This city is not open yet: {{city}} |
| `closedNewText` | Його сторінки відкриються після відкриття міста. Відкрити його можна в списку «Усі міста», коли мапу опубліковано. | Its pages open after the city is opened. You can open it in the list under "All cities" once its map is published. |
| `admin.noCities` (replaced) | Ще немає міст. | There are no cities yet. |
| `notOpen` | Місто ще не відкрите: мешканці його не бачать. Публікація мапи його не відкриває. | The city is not open yet: residents do not see it. Publishing its map does not open it. |
| `introNew` | Дані міста з OpenStreetMap завантажуються, і звіт показує, що знайдено. Мешканці нічого не бачать, доки місто не відкрите. | The OpenStreetMap data of the city is downloaded, and a report shows what was found. Residents see nothing until the city is opened. |
| `sourceName` | Назва в OpenStreetMap: {{name}} | Name in OpenStreetMap: {{name}} |
| `sourceNoName` | У OpenStreetMap ця межа не має назви. | This boundary has no name in OpenStreetMap. |
| Warning `FIRST_MAP` | Це перша мапа міста. Перевірте назву та райони: після публікації джерело мапи не можна змінити, а мапу не можна забрати. | This is the first map of the city. Check the name and the districts: after publishing, the source cannot be changed and the map cannot be taken back. |
| `publishTextNew` | {{city}}: мапу буде опубліковано. Мешканці не бачать міста, доки його не відкрито. Скасувати публікацію в панелі не можна. | {{city}}: the map will be published. Residents do not see the city until it is opened. Publishing cannot be undone in the panel. |
| `publishingNew` | Мапа публікується. Мешканці не бачать міста. Сторінку можна закрити. | The map is being published. Residents do not see the city. You may close the page. |
| `publishedNew` | Мапу опубліковано: {{time}}. Мешканці не бачать міста, доки його не відкрито. | The map was published: {{time}}. Residents do not see the city until it is opened. |
| `next` | Тепер відкрийте місто в списку міст. Категорії та працівників можна налаштувати лише після відкриття. | Next, open the city in the list of cities. Its categories and staff can be set up only after the opening. |
| `publishedFirst` | Мапу опубліковано: {{time}}. | The map was published: {{time}}. |
| `NO_DISTRICTS`, no map | У даних немає районів. Перевірте межу та рівень районів міста. Місто без районів в OpenStreetMap поки що не можна додати. | The data has no districts. Check the boundary and the district level of the city. A city without districts in OpenStreetMap cannot be added yet. |
| `NO_OBJECTS` | У районах немає будівель, вулиць чи інших територій. | There are no buildings, streets or other areas inside the districts. |
| `NO_OBJECTS`, no map | У районах немає будівель, вулиць чи інших територій. Перевірте межу та рівень районів міста. | There are no buildings, streets or other areas inside the districts. Check the boundary and the district level of the city. |

### 4.10. Help (DOC-05)

A new article `new-city`, roles `[PLATFORM_ADMIN]`, `see: [staff-management, panel-first-steps, map-update, categories, departments]` (the order of the help), placed after `panel-first-steps` in `HELP_ORDER`.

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

## Open the city

On **Cities** choose **Open** beside the city and confirm. Residents see the city at once and can send complaints. Categories, departments, routes, settings and staff can be set up only after the opening.

## After the opening

Wait about a minute. Ask the staff beforehand to send their access requests as soon as the city is open. Approve a portal administrator, then give executors to every unit, and check the pages of the city as described in "First steps in the admin panel".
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

## Відкрийте місто

На сторінці **Міста** натисніть **Відкрити** біля міста та підтвердьте. Мешканці одразу побачать місто й зможуть надсилати звернення. Категорії, служби, маршрути, налаштування та працівників можна налаштувати лише після відкриття.

## Після відкриття

Зачекайте приблизно хвилину. Заздалегідь попросіть працівників надіслати запити на доступ, щойно місто відкриється. Схваліть адміністратора порталу, потім призначте виконавців кожному підрозділу та перевірте сторінки міста, як описано в статті «Перші кроки в панелі адміністратора».
~~~

`panel-first-steps`, three changes, both languages:

1. `see` gets `new-city` after `staff-management`.
2. Under "Cities", before "Each city has these buttons:", a new paragraph:
   - en: "**Add city** adds a new city, which is **Not open yet** until you choose **Open** after its first map: see "Adding a city"."
   - uk: "Кнопка **Додати місто** додає нове місто. Воно **Ще не відкрите**, доки після першої мапи ви не натиснете **Відкрити**: див. статтю «Додавання міста»."
3. The paragraph under "Set up a city in this order" gets a second sentence:
   - en: "A new city is different: its pages and staff can be set up only after it is opened, see "Adding a city"."
   - uk: "З новим містом інакше: його сторінки та працівників можна налаштувати лише після відкриття, див. статтю «Додавання міста»."

`map-update` changes only its `see`, to `[new-city]`. Present help checks that compare these articles with earlier approved texts apply these changes on top; no expectation is removed.

## 5. Technical design

### 5.1. Changes by module

| Where | Change |
|---|---|
| `GEO/domain` | source parsing and check; `city-change.ts`: source, `awaits_opening`, actions `created`, `opened`, refusals; `map-report.ts`: `FIRST_MAP`, `sourceName`; `map-update.ts`: `NO_OBJECTS` |
| `GEO/application`, `infrastructure`, `api` | create; the change also reads "has a map" and the stored update and deletes it; `AdminCity` fields; `POST` route |
| `GEO/map-import` | the request for the relation tags (preparation only); `NO_OBJECTS`; the command is unchanged |
| `GEO/drizzle/0006` | 5.2 |
| `GW` | `POST /admin/cities` in `CITY_ADMIN_ROUTES` |
| `AP`, `packages/i18n`, `packages/ui/help`, help | 4.8 to 4.10 |
| `tools/overpass-double` | answers the tags request; a test sets the name |

Adding a city stays in `geo-service`. No new service, event, dependency, setting, secret or connection. `catalog-service`, `identity-service`, `complaint-service`, `analytics-service` and the staff portal are unchanged: they already see such a city as disabled and unpublished on the internal list and do not see it on the public one.

### 5.2. Data (migration `0006`)

- `city.boundary` drops `NOT NULL`.
- `city.awaits_opening boolean NOT NULL DEFAULT false`, with `CHECK (NOT awaits_opening OR status = 'DISABLED')`.

No row is changed or deleted; present cities are not "Not open yet". The public list joins `map_release`, so it never reads a missing boundary; the developer checks that no other reader of `city.boundary` exists and that `tools/backup` carries the new column and accepts an empty boundary. The journal `when` is later than `0005`.

**Lock order of a city change:** row of the city `FOR UPDATE`, lock `city-admin`, then (only for a changed source) lock `map-update` and the update rows. Adding takes `city-admin` only. This has no cycle with start, cancel, confirm (`map-update` first, no city row) or publication (city row, then the update row). All waits keep the present 2 s limit and answer 503.

### 5.3. Contracts

`api.yaml` 0.21.0 to 0.22.0. `internal.yaml` is unchanged.

| Route or schema | Change |
|---|---|
| `POST /admin/cities` (new) | body `CreateCity`: `name`, `timezone`, `defaultLanguage`, `source { boundary: string, districtLevel: integer }`, all required, nothing else. 201 `AdminCity`; 400, 401, 403, 409, 502, 503. `Cache-Control: no-store` |
| `PUT /admin/cities/{cityId}` | optional `source` as above; 409 also for the refusals of 4.3 and 4.6 |
| `AdminCity` | optional (for an older service) `awaitsOpening: boolean`, `hasMap: boolean`, `source?: { relationId, districtLevel }` |
| `MapReport` | optional `sourceName`: `LocalizedText` or `null` |
| `MapWarning.kind` | adds `FIRST_MAP` |
| Failure codes of `CityMapUpdate` | adds `NO_OBJECTS` |

Refusals in `errors`: `{name.uk|name.en, REUSED}`, `{source.boundary, REUSED}` (409); `{source, INVALID}` the source is fixed, `{mapUpdate, INVALID}` an update runs or waits, `{enabled, INVALID}` no map (409 `CONFLICT`). Order of checks of a change: version (409 `VERSION_CONFLICT`), zone, reused names and source, fixed source, busy update, opening without a map, no change.

The permission matrix and the bypass tests get the new route (the bypass count of `geo` admin operations goes from 7 to 8). Pacts: panel to gateway, gateway to `geo-service`. The gateway passes the body on; `geo-service` checks it.

### 5.4. Backward compatibility, update, going back

- A panel that was not reloaded shows a new city as "Disabled" with "Enable": without a map it gets 409; with a map it opens without the dialog. Accepted.
- **Update:** no map update may be running; `pnpm db:migrate`; then `geo-service`, its import process, `api-gateway`, the panel.
- **Going back:** first cancel waiting reports of cities that are not open (the older version asks for no tick), let a publication end; then panel, `api-gateway`, import process, `geo-service`. The column stays and the empty boundaries stay (`NOT NULL` cannot return while such a city exists). The older `geo-service` cannot open a city that is not open: the database refuses. `ROLLBACK.md` section 2 already excludes these versions until 12j-1.
- **An installation whose first city comes from the panel** needs the map bucket first: the publication creates none and ends `PUBLISH_UNAVAILABLE`. The first import by the command or the seed creates it (operator step, 9.3).
- A panel city has no saved-data name, so its publication logs that no data was saved (present behaviour) and a later version with newer map data leaves its search unavailable until an admin updates the map (D-08).

### 5.5. Tests

Unit, contract, API and Storybook only. API scenarios add cities with a random relation number and names marked with the run, answered by the stand-in; no city file is needed. Cities cannot be deleted, so each test disables the cities it opened. Publication is held as in 12b-1b (`map_release` in `EXCLUSIVE` mode). Present tests of the "first report" kind add `mapPublishedAt` where their city has a map; that is no weakening.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Security | Every new write: platform admin, session, CSRF; no request to a typed address | AC-01, AC-03 |
| Reliability | A held city row answers 503 within 4 s and saves nothing | AC-07 |
| Accessibility (NFR-02, NFR-03) | 360 px without sideways scrolling, keyboard only, no axe A or AA violation | AC-NFR-01 |

No performance target: adding is one short transaction, and nothing was measured for a new large city.

## 7. Open items

No question blocks the build. These need the human's word with the approval of the criteria.

| ID | Point | Recommendation |
|---|---|---|
| H-1 | The new wording of `ADM-01` and `ADM-10` (9.1) | Accept |
| H-2 | "Two cities never share a source" is enforced in the panel and its API only. The import command checks nothing, so an operator can still make a second city with the same boundary; on a new installation where Kyiv was added in the panel before `env:start`, that makes a second Kyiv | Accept for this slice and add the rule for the command to 12b-2d. Adding it now needs its own rule for a first import, which must not stop `env:start` |
| H-3 | D-07: it is not known whether the intended second city has districts in OpenStreetMap | Name the city and look at its boundary before 12c is ordered. Without districts, districts drawn by hand must come before the goal of stage 3 |

Choices made here:

| ID | Choice | Reason |
|---|---|---|
| O-1 | A column `awaits_opening`, not a third status | Other services keep seeing "disabled" and need no change |
| O-2 | The source is required when a city is added | A city without a source could do nothing |
| O-3 | Relation 1 to 999999999, level 1 to 11 | Far above present relation numbers; safe for the Overpass area number |
| O-4 | A changed source deletes the stored update | One rule instead of a new reason for "out of date" |
| O-5 | The first-map tick is a warning derived from the report | Reuses the server rule and the dialog |
| O-6 | `NO_OBJECTS` is a new code and holds for every update | A true reason instead of "out of date" that repeats |
| O-7 | The panel finds the other city of a used boundary in its own list | No change of the error model |
| O-8 | The button is "Open", not "Enable", and is absent without a map, with the reason in the row | Visible without trying |
| O-9 | A change of the time zone of a city that is not open keeps the present confirmation | No special case |
| O-10 | The map-update article is not rewritten; the first map is in the new article | Its approved text stays true for other cities |

**Not proven** by the allowed tests: a real second city from real OpenStreetMap data, its time, memory and district level (12j-1); the migration on a copy of real data; update and going back; a real browser with a screen reader; a backup and restore with a city without a map.

## 8. As built

Built on 2027-01-01 as specified, with these points:

- **Help example link (4.10).** The article shows `openstreetmap.org/relation/421866` without `https://www.`, because the help reader refuses full addresses. The form accepts both.
- **Order of `see` in the help article (4.10)** follows the order of the help.
- **"New districts ... give them people"** is hidden for a city that is not open in the waiting report too, not only after the publication: nobody can be given to such a city before 12b-2c.
- **"Try again" on Cities.** The add button and the list keep their distance after a failed reading. Three other pages of the panel lose it (backlog).
- **Changed present tests:** an update now asks for the name of the boundary first, so the count of requests in `map-update.spec.ts` is one higher; the number of help files is 32.

Not proven: a true race of a source change and a start (the order of the statements and a held lock are), the real Overpass answer to `out tags`, a real second city, a screen reader, going back to an older version, backup and restore of a city without a map. Integration tests, browser journeys, look and speed runs were not run. The committed picture `admin-cities--several` is out of date.

## 9. New texts of the requirements and documents

Applied by the build after approval; this specification edits none of them.

### 9.1. `REQUIREMENTS.md`

Under ADM-01, a new paragraph before "A disabled city has no map ...":

> A platform admin adds a city with its names, time zone, default language and map source: the boundary of the city on openstreetmap.org and the level of its districts. A new city is not open yet: residents do not see it, no role can be requested or saved there, and the panel shows it apart from a disabled city. Two cities cannot have the same boundary. The source can be changed until the first map of the city is published, while no update of its map runs and no report waits; then it is fixed. A city cannot be deleted. The first map always needs the extra confirmation. A city can be enabled only with a published map, and opening it for the first time needs a confirmation. A city without districts in OpenStreetMap cannot be added yet.

In the paragraph "A platform admin can update the map ...", the last two sentences ("A city without a known source cannot be updated from the panel. A new version of the application keeps using the data published last.") become:

> A city without a known source cannot be updated from the panel, and a present city does not get a source there. A new version of the application keeps using the data published last. A city added in the panel is an exception until the data of its map is kept for a new version: after a version that needs newer map data, its search does not work until a platform admin updates its map.

To ADM-10 is added:

> Adding a city, changing its map source and opening it are one entry each, with the source.

### 9.2. `SLICES.md`

The row 12b-2 becomes:

| Slice | Result | Requirements | Status |
|---|---|---|---|
| 12b-2a | The platform admin adds a city with its map source, publishes its first map and opens it | ADM-01, ADM-10 | in progress |
| 12b-2b | The catalog of a city with a map exists and its panel pages work before it is opened | ADM-01, ADM-06, ADM-08 | todo |
| 12b-2c | Staff can be given to a city before it is opened | ADM-01, STF-01 to STF-03 | todo |
| 12b-2d | A new version keeps the map data of cities added in the panel | ADM-01 | todo |

After the table's notes: "A real second city opens only after 12b-2a to 12b-2c. 12b-2d is built before `MAP_DATA_VERSION` next grows. Before launch, for 12b-2a: `VITE_DEFAULT_CITY_ID` of `citizen-web` is set, so that a new city cannot become the first page."

### 9.3. Other documents

`ARCHITECTURE.md`, the `city` line of `geo-service`:

> - `city`: id, name (uk, en), timezone, default_language (`uk`, `en`), boundary? (empty until the first map), status, awaits_opening, version, osm_relation_id?, osm_district_level?, osm_download_name?; the relation and level say where its map comes from, and the panel or the first import writes them; no two cities added or changed in the panel share a relation

`ARCHITECTURE.md`, after the paragraph on `geo-service` routes:

> **Adding a city.** `POST /admin/cities` stores a city that is not open: disabled, without a map. Only the relation number is taken from a link that an admin pastes; no request goes to that address. The source can change until the first map, and a change deletes the stored update of the city. A city can be enabled only with a published map. The preparation of an update also asks for the name of the relation, which the report shows. The log has `created` and `opened` entries.

`README.md` (root), at the end of the paragraph on updating the map in the panel:

> A new city is added on **Cities** in the panel: its boundary and district level from openstreetmap.org, then its first map, then **Open**. The map bucket has to exist already: the first `pnpm map:import` or the seed creates it. A panel city has no saved download; after a version with newer map data, update its map in the panel.

`ROLLBACK.md`, section 6, a new point:

> - A city that was added in the panel stays. Before going back, cancel waiting map reports of cities that are not open. The older version cannot open such a city.

`PROJECT-SPECIFICATION.md` is updated by `ba-spec-update`.
