# Spec: stage1-map-objects

Stage 1, step 2: map objects (click, address search). Tier: critical (new public API operations, change of stored map data).

Sources, in order of authority: `docs/app-core/REQUIREMENTS.md` and the invariants in `docs/app-core/app.md`; `reviews/reconcile.stage1-map-objects.md`; the defaults of `reviews/ba-business.stage1-map-objects.md` and `reviews/ba-technical.stage1-map-objects.md`; `risk.md`; `ARCHITECTURE.md`, `TESTING.md`, `docs/PROJECT-SPECIFICATION.md` and the code.

## 1. Goal and user value

Anyone, signed in or not, finds the building, street section or area that has a problem: by clicking or tapping it, or by searching an address. They see what it is and can share a link to it. People who do not use a pointer or the map reach the same objects. Later steps attach complaints and history to these objects.

## 2. Scope

### 2.1 In scope

- MAP-03 to MAP-08 (MAP-03 and MAP-07 as reworded in 3.3), AUTH-05 for an object address (sign-in only), NFR-01 to NFR-05 for this step. MAP-01, MAP-02 and MAP-09 must not regress.
- Selection, highlight, object window, object link, address and name search, street sections, nearby objects, city list.
- English addresses, generated labels, a map data version and re-import of installed cities.
- Fixes: districts open blank at 360 px; a renamed district gets a new ID; installed cities keep old data; one failed tile removes the whole map.
- Changed: `geo-service`, `tools/osm-import`, `packages/map`, `packages/contracts`, `packages/ui`, `packages/i18n`, `apps/citizen-web`, `api-gateway`, `tests/api`. No new service, npm package or database extension.

### 2.2 Out of scope

No empty tabs and no inactive button are shown for any of these.

| What | Comes with |
|---|---|
| "Object history" and "My complaints" tabs, "Submit a complaint" (CMP-01, HIS-01 to HIS-05) | Complaint submission and history steps |
| AUTH-05 through "Submit a complaint"; return to the district after submission (CMP-08) | Complaint submission step |
| `/objects/{id}/complaints`, categories, media, similar complaints | Complaint and catalog steps |
| Whether the history of a hidden object stays public | History step |
| Object on the portal complaint card (PRT-03) | Portal step |
| Editing, splitting, hiding objects, boundaries, courtyards (ADM-02 to ADM-05) | Stage 3 |
| Typo tolerance, search by district name or across cities, geolocation | Not planned |
| Gateway rate limit on search | Open item OI-01 |

Help articles cover only the portal and admin panel, so none changes.

## 3. Decisions

### 3.1 Human decisions (2026-12-24, all as recommended)

| ID | Decision |
|---|---|
| D-01 | An object without an address gets a "near ..." label, is found by search, and the object window has a list of nearby objects. A sentence is added to MAP-07 |
| D-02 | A street search gives one result per street and district, then its sections, told apart by crossing streets |
| D-03 | English addresses: the OSM English name, otherwise official transliteration |
| D-04 | Typos are not tolerated; no database extension |
| D-05 | Old street names are found; the current name is shown |
| D-06 | Exception to MAP-03: no courtyards until the stage 3 map editor; the legend is corrected |
| D-07 | A short city list, shown only when several cities are published (MAP-08) |

The three fixes (phones, renamed districts, new data on existing installations) are in scope.

### 3.2 Defaults chosen, not in REQUIREMENTS.md

Please review at approval. (B) business analyst, (T) technical analyst, (W) added while writing this spec.

| ID | Default |
|---|---|
| DF-01 | Within one object type the smaller object wins, in drawing and in selection (B, T) |
| DF-02 | Below zoom 15 a click or tap selects nothing; it zooms to 15 around that point. Kyiv districts open below 15 (T, threshold W) |
| DF-03 | A click on empty space does nothing. The highlight stays after the window closes, until another object is chosen or the district is left. A reload without the object in the address clears it (B) |
| DF-04 | The object is in the query (`?object=`). Back closes the window. A jump to a nearby object replaces the history entry, so Back still closes (B; replace W) |
| DF-05 | For a guest the window has a working "Sign in" link. Without it AUTH-05 cannot be used: the modal window blocks the header (W) |
| DF-06 | Search starts on Enter or the button, not while typing (W) |
| DF-07 | A query needs at least 3 letters or digits after street-type words are removed, at most 150 characters and 20 words (the longest Kyiv name has 86 characters and 12 words, the longest address 56 and 8). The analysts proposed a minimum of 3 (B) and 2 (T); 3 is taken |
| DF-08 | 10 results, then "Show more"; no total count (B; T proposed 20). The API allows 1 to 50 |
| DF-09 | Words match from their beginning, in any order. `ґ` equals `г`; Latin look-alike letters inside a Cyrillic word count as Cyrillic (W) |
| DF-10 | District names are not searched (W) |
| DF-11 | A "near" label uses the nearest addressed building of the city, with **no maximum distance**, so every object has a label and is reachable by search. In a large park "near" may mean several hundred metres (W) |
| DF-12 | Identical titles of one type in one district are numbered north to south, then west to east. A keyboard user can tell them apart by number only. **Named street sections are never numbered**: their detail tells them apart (B, order W) |
| DF-13 | English names are transliterated whole, generic words too: "вулиця Західна" becomes "vulytsia Zakhidna". Where OSM has several English spellings of one name, the most frequent wins, then the first alphabetically (T, W) |
| DF-14 | Nearby list: objects within 100 m, closest first, at most 20 (W; settings) |
| DF-15 | A street with one section in a district opens that section's window directly (W) |
| DF-16 | A hidden object is not in the map, search or nearby list; its link says it is no longer on the map (B) |
| DF-17 | Search text is never written to logs or to the page address. A search in progress is lost on reload (B; address W) |
| DF-18 | A search query is cancelled by the database after 2 s and answered with 503 (W) |
| DF-19 | Until a city has the new data, its search answers 503 and shows the failure message; its map and object windows keep working (W) |
| DF-20 | A failed data update of an already published city prints a warning and does not stop `pnpm env:start`. A first import that fails still stops it (W) |
| DF-21 | The update publishes the cached OSM download without a manual report review; it never refreshes the cache itself (T, W) |
| DF-22 | The city list shows every published city with no special filtering. **On a local installation this includes "Test City"** next to Kyiv, and `/` opens the first city unless a default is configured (W) |
| DF-23 | Districts that are split or merged: the part with the largest overlap keeps the ID; staff assigned to a district that disappears are not moved. The import report lists renamed, new and hidden districts (W) |
| DF-24 | NFR-05 "interactive": object shapes are drawn and a click on the map is acted on. 4G profile: 9 Mbit/s down, 1.5 Mbit/s up, 170 ms round trip, empty cache, 360 × 740 (B, T, numbers W) |

### 3.3 Proposed wording of requirements

Approved together with the criteria; `REQUIREMENTS.md` is edited after approval.

**MAP-03, old:** "The district map has three types of clickable objects: buildings, street segments and other areas (parks, courtyards, transport stops)."

**MAP-03, new:** "The district map has three types of clickable objects: buildings, street segments and other areas (such as parks and transport stops). Courtyards become objects with the map editor of stage 3."

**MAP-07, old:** "Keyboard and screen reader users have an alternative to the map: a list of districts and object search by address."

**MAP-07, new:** "Keyboard and screen reader users have an alternative to the map: a list of districts, object search by address, and a list of nearby objects in the object window. An object without its own address or name is labelled and found by the nearest address."

## 4. Functional behaviour

No sign-in is needed for anything here; every role and a guest see the same (A8). Responses hold public map data only.

### 4.1 Addresses in the browser

| Address | Shows |
|---|---|
| `/cities/{c}/districts/{d}?object={id}` | District map, object highlighted, its window open |
| `/cities/{c}/districts/{d}?street={id}` | District map, every section of that street (in that district) highlighted, section list in the panel; `{id}` is any of its sections |

With both, the window is open over the street view. If the object belongs to another district or city than the path, the address is replaced by the correct one. Refresh, a shared link and sign-in keep the state.

### 4.2 Selecting on the map

- At zoom 15 or more a click or tap selects the object under that point, highlights it and opens its window. Below 15, see DF-02. A drag or pinch selects nothing.
- Priority: building, then area, then street section (MAP-05); within one type the smaller (DF-01).
- With a mouse, the cursor becomes a pointer over a selectable object.
- Highlight: a dark outline at least 3 px wide, contrast at least 3:1 against the colours around it, so it does not rely on colour. On screens from 768 px the window does not cover the highlighted object. At 360 px the object is visible once the window closes.
- When an object is opened from search, a link or a list, the map moves so that all of it is visible, at zoom 15 or more if it fits.

### 4.3 Object window

A modal dialog, focus on its title, closed by the close button or Escape.

| Content | Rule |
|---|---|
| Title | Own address (building) or name (street, area), else the generated label (4.6); numbered if repeated (DF-12), except named street sections |
| Section detail | Named street sections only (4.6) |
| Type | Будівля / Building; Ділянка вулиці / Street section; Парк, площа або зупинка / Park, square or stop |
| District | Name in the interface language |
| Nearby | List of links (DF-14), each with title and type; own loading, empty and retry states |
| Sign in | Guests only (DF-05) |

States: **loading** (message, close button); **error** (message, "Try again", close); **not found** ("There is no such object", also for an `object` value that is not an ID, or an unpublished or disabled city); **hidden** ("This object is no longer on the map").

The close button, Escape and Back all close the window and remove `object` from the address; a window opened directly from a link closes without leaving the application. Focus returns to where the user was; if that no longer exists, to the search field.

The map legend item for areas becomes "Парки, площі та зупинки" / "Parks, squares and stops".

### 4.4 Search

A labelled search field is in the panel of the city page and the district page. It searches the current city. It works when the map cannot be loaded.

- **Searched:** building addresses, street and area names, generated labels and old street names, in Ukrainian and English at once, whatever the interface language. Section details and repetition numbers ("(1 з 2)") are not searched. A repetition suffix at the end of a query, in the exact form "(N з M)" or "(N of M)", is removed before searching, so a title typed as shown is found. The character and word limits apply to the query as sent, the minimum to what remains.
- **Equal forms:**

| Rule | Equal |
|---|---|
| Letter case | `ЦЕНТРАЛЬНА` = `центральна` |
| Apostrophes `' ’ ʼ ‘ ′` and none | `Мар'яна` = `Мар’яна` = `Марʼяна` = `Маряна` |
| `ґ`, `г` | `Ґудзя` = `Гудзя` |
| Latin look-alikes in a Cyrillic word | `Безiменний` = `Безіменний` |
| Word order | `Центральна вулиця` = `вулиця Центральна` |
| Commas, dots, quotes, brackets, colons, hyphen between words | separators |
| House number | `7-В` = `7В` = `7в`; `/` stays part of the number (`12/2`) |
| вулиця, вул; vulytsia, vul; street, st | one group |
| проспект, просп, пр-т; prospekt; avenue, ave, av | one group |
| провулок, пров; provulok; lane, ln | one group |
| бульвар, бул, бульв; bulvar; boulevard, blvd | one group |
| площа, пл; ploshcha; square, sq | one group |
| набережна, наб; naberezhna; embankment | one group |
| шосе, ш; shose; highway · проїзд, пр-д; proizd · тупик, туп; tupyk · узвіз; uzviz · будинок, буд (ignored) | one group each |

- Each query word must begin a word of the object's text; a street-type word must be of the same group. A wrong letter gives no match.
- **Results:** a street is one result per district (title, "Street", district, number of sections). Every other object, and every unnamed street section, is its own result (title, type, district). Identical street names in two districts are two results.
- **Order:** exact house number first; then streets; then objects with their own address or name; then objects with generated labels; within a group by title with numbers compared as numbers (2 before 10), then district name, then repetition number.
- **Choosing** an object opens its district with `?object=`; choosing a street opens `?street=` (DF-15). The query and results stay in the panel.
- **States:** too short (hint, no request); loading; results, with their number announced ("Shown: 10, there are more"); no results ("Nothing found" and a hint to try a street name or a house number); failure with "Try again", keeping the query. A new search cancels the previous one.

### 4.5 Street view

The panel names the street and lists its sections in the district (title, detail), ordered west to east, then south to north. Choosing one opens its window; closing returns to the street view. Sections can also be selected on the map.

### 4.6 Generated texts (created at import, stored in `uk` and `en`)

**Label** of an object without its own address or name. `{address}` is that of the nearest addressed building (from the outline; from the middle point for a street section; ties: lowest title).

| Type | uk | en |
|---|---|---|
| Building | Будівля без адреси (поруч: {address}) | Building without an address (near {address}) |
| Street section | Вулиця без назви (поруч: {address}) | Unnamed street (near {address}) |
| Area | Територія без назви (поруч: {address}) | Unnamed area (near {address}) |

If the city has no addressed building, the "(near ...)" part is omitted.

**Detail** of a named street section. A crossing is another **named** street sharing an intersection with an end of the section; with several at one end, the first alphabetically; the same street at both ends counts once. Two names are ordered alphabetically (uk).

| Case | uk | en |
|---|---|---|
| Different crossings at both ends | між: {A} і {B} | between {A} and {B} |
| One crossing | перехрестя: {A} | crossing {A} |
| None | поруч: {address} | near {address} |

If two sections of one street in one district still have the same detail, add ", поруч: {address}" / ", near {address}" (skipped for "none"); if still the same, add ", частина N з M" / ", part N of M", ordered west to east, then south to north.

### 4.7 City list (MAP-08)

With two or more published cities, the panel of the city and district pages lists them ("Міста" / "Cities"), sorted by name, the current one marked; choosing one opens its city map. With one city there is no list.

### 4.8 Errors and edges

- A failed tile leaves the map and selection in place. The map is replaced by the message only if it cannot be opened at all.
- A failed object, nearby or search request affects only its own block.
- At 360 px every district shows its objects on opening and at the furthest zoom out. Today five of ten Kyiv districts open blank (confirmed in Chromium, 360 × 740: Darnytskyi, Desnianskyi, Dniprovskyi, Holosiivskyi, Obolonskyi).

## 5. Technical design

### 5.1 Boundaries

`geo-service` owns objects, search and generated texts; `api-gateway` only forwards listed routes; `tools/osm-import` writes the data. Text normalisation is one pure function exported by `geo-service` (as `geo-service/tiles` is) and used for both stored text and queries. Normalisation, transliteration, label, detail, numbering and click priority are pure functions with unit tests (`domain/` imports no framework).

### 5.2 Data model (migration `0001`, journal `when` later than 1798070400000)

| Table | Change |
|---|---|
| `geo_object` | Nullable columns: `title jsonb {uk,en}`, `detail jsonb`, `title_kind` (`OWN`, `GENERATED`), `street_key`, `search_vector tsvector` (PostgreSQL built-in, `simple`), sort keys. GIN index on `search_vector`. `address` keeps its meaning |
| `district` | Nullable `osm_id`. The unique index on city and Ukrainian name is replaced by one limited to `ACTIVE` rows |
| `map_release` | `data_version integer NOT NULL DEFAULT 1` |
| `osm_import.*` | Matching staging columns, including the resolved district ID |

No row and no column is deleted. Replacing the index is the only non-additive statement.

### 5.3 Import

- **District matching, once, before anything else:** by OSM relation ID, then Ukrainian name, then mutual best boundary overlap of at least 50%. The result is a district ID; **all later joins use that ID** instead of the name (today six places in `stage.ts`, `publish.ts`, `report.ts`). The update writes `name` as well as boundary and status; swapped names are written in two steps inside the transaction. Manually edited rows keep name and boundary and still receive their objects. Unit IDs derive from district IDs, so they stay.
- New data: `name:en`, `old_name` (several values split on `;`), titles, details, numbering, search text. The change check in `publish.ts` must cover every new column; rows with `manually_edited_at` are not changed.
- Object matching is unchanged, so unchanged source data keeps every ID.
- Tiles: district tiles start at zoom 8 (now 10; verify against 4.8); each feature also has its outline area for DF-01. No texts in tiles. Zoom 15 holds every active object; the report lists any that is missing (six street sections are today).
- The report also shows district changes, and the number of labels farther than 200 m from their address.

### 5.4 Data version and upgrade

A constant `MAP_DATA_VERSION = 2` is stored with each release. `--if-missing` and `db:seed` treat a city as published only if its newest release has the current version, and print what they do and why. Publishing stays one transaction: on failure the old release stays live. `map:import` exits non-zero on failure; with `--if-missing`, and in `db:seed`, a failed update of a city that already has a release prints a warning with the command to repeat and exits zero (DF-20). The new code reads rows with empty new columns: title from `address` in both languages, or the type alone; search of that city answers 503. `tests/api/stack/prepare.ts` recreates `geo_api`.

### 5.5 API (OpenAPI first; all `security: []`, all additive)

| Operation | Parameters | Result | Errors |
|---|---|---|---|
| `GET /objects/search` (`searchObjects`) | `cityId` (uuid, required), `q` (required, DF-07), `limit` 1 to 50, default 10, `cursor` | `items` of `ObjectSearchItem`, `nextCursor` | 400, 404 city, 502, 503 |
| `GET /objects/{id}` (`getObject`) | | `GeoObject`: `id`, `cityId`, `districtId`, `districtName`, `type`, `status` (`ACTIVE`, `HIDDEN`), `title {uk,en}`, `detail {uk,en}` or null, `bbox` | 400, 404 (unknown, or city unpublished or disabled), 502 |
| `GET /objects/{id}/segments` (`listStreetSegments`) | `limit` 1 to 200, default 50, `cursor` | Sections of the same street and district | 400, 404 (also a non-street), 502 |
| `GET /objects/{id}/nearby` (`listNearbyObjects`) | | `items`, at most 20; empty for a hidden object | 400, 404, 502 |

`ObjectSearchItem`: `kind` (`OBJECT`, `STREET`), `id`, `type`, `districtId`, `districtName`, `title`, `detail`, `segmentCount` (streets, else null), `bbox`. Schemas have `additionalProperties: false` and carry no OSM source or edit fields. The search cursor is opaque and belongs to its query; the shared UUID pagination helper is not changed. `segments` and `nearby` are not in `ARCHITECTURE.md` section 8 and are added there.

Errors are `application/problem+json` with existing codes (`VALIDATION_FAILED` with `errors`, `NOT_FOUND`, `UPSTREAM_UNAVAILABLE`, `SERVICE_UNAVAILABLE`). `/objects/search` is declared before `/objects/{id}`; the gateway lists all four routes. Each gets a permission matrix row; extend the `MapCatalog` stub, pacts and generated types. Existing operations are unchanged.

### 5.6 Public search protection

Length and word limits checked before any work; a repeated parameter or a control character is 400; SQL uses bound parameters only and builds the text query from normalised words, never from raw input; result limit; `statement_timeout` set on the server for these queries, so an abandoned request frees its pool connection. Database errors are rethrown without parameters (the ORM puts them in the message), so no log holds `q`. The nearby query must use the geometry index.

### 5.7 Web and map

- Selection and highlight use feature state only, so `style` and `bbox` stay stable and the map is not recreated. Highlighting waits until the style has loaded. Object, nearby and street queries are separate from the page's load state.
- Single tile errors do not reach `onError`.
- Heading focus on route change must not take focus from the window.
- New in `packages/ui`, with stories for all states: object window, search field with results, section list, city list.
- Interface texts in `uk` and `en`.

### 5.8 Settings

| Setting | Default |
|---|---|
| `SEARCH_TIMEOUT_MS` | 2000 |
| `SEARCH_MIN_CHARS` / `SEARCH_MAX_CHARS` / `SEARCH_MAX_WORDS` | 3 / 150 / 20 |
| `NEARBY_RADIUS_METRES` / `NEARBY_LIMIT` | 100 / 20 (maximum) |

### 5.9 Transliteration (Cabinet of Ministers resolution No. 55 of 2010)

а a, б b, в v, г h, ґ g, д d, е e, є ie (Ye at word start), ж zh, з z, и y, і i, ї i (Yi), й i (Y), к k, л l, м m, н n, о o, п p, р r, с s, т t, у u, ф f, х kh, ц ts, ч ch, ш sh, щ shch, ю iu (Yu), я ia (Ya). `зг` is `zgh`. `ь` and apostrophes are dropped. Capitalisation follows the source; non-Ukrainian characters are kept.

Unit test examples: Алушта Alushta, Борщагівка Borshchahivka, Вінниця Vinnytsia, Гадяч Hadiach, Згурський Zghurskyi, Ґалаґан Galagan, Дмитро Dmytro, Рівне Rivne, Єнакієве Yenakiieve, Гаєвич Haievych, Житомир Zhytomyr, Закарпаття Zakarpattia, Медвин Medvyn, Іващенко Ivashchenko, Їжакевич Yizhakevych, Кадиївка Kadyivka, Мар'їне Marine, Йосипівка Yosypivka, Стрий Stryi, Київ Kyiv, Харків Kharkiv, Біла Церква Bila Tserkva, Чернівці Chernivtsi, Шевченко Shevchenko, Щербухи Shcherbukhy, Гоща Hoshcha, Юрій Yurii, Корюківка Koriukivka, Яготин Yahotyn, Костянтин Kostiantyn, Знам'янка Znamianka, Феодосія Feodosiia.

Checked on 2026-12-24 against the table, examples and notes published at `https://www.kmu.gov.ua/npas/243262567`. Whether the resolution was amended later was not checked.

### 5.10 Test city (totals stay 20 buildings, 10 street sections, 3 areas)

Keep the existing OSM IDs of existing elements and give new elements new IDs: matching uses OSM IDs first.

| Item | Data |
|---|---|
| вулиця Центральна | `name:en` "Tsentralna Street"; 4 sections as now |
| вулиця Західна | Only the part south of вулиця Центральна; no `name:en` |
| Unnamed street | The former northern part of вулиця Західна |
| вулиця Мар’яна Ґудзя | Replaces вулиця Східна; `old_name` "вулиця Стара Ярмаркова"; 2 sections |
| провулок Тихий | Moved to run north from the western end of вулиця Центральна |
| провулок Ясний | Unchanged |
| West buildings | вулиця Центральна 1 to 8, and a second "2" (former 9) |
| East buildings | 41, "12/2", "7-В", 44, 45, 46, 47, 48, "1" (in the former order of 41 to 49) |
| Unaddressed buildings | Unchanged, one per district |
| Areas | "Тестовий парк" enlarged to cover West house 7; an unnamed playground inside it (replaces "Тестова площа"); "Зупинка Центральна" unchanged |
| Coordinates (metres, as in `test-city.ts`: x, y, width, height) | Park 55, 240, 75, 100; playground 80, 300, 25, 20; провулок Тихий from (50, 200) to (50, 330) |

The second test city uses the same data.

### 5.11 Build order

1. Requirement wording (3.3) and `ARCHITECTURE.md` sections 5, 6, 8.
2. Contract; pure domain functions with tests.
3. Migration, district matching, import, test city, data version and upgrade.
4. `geo-service` operations, gateway, API and contract tests, permission matrix.
5. Map selection, highlight, tile zoom, map errors.
6. Window, search, street view, city list, texts, stories.
7. Kyiv upgrade, performance and accessibility checks.

## 6. Non-functional requirements

| Area | Target | Criteria |
|---|---|---|
| Performance NFR-04 | p95 under 500 ms for the four operations on Kyiv | AC-NFR-01 |
| Performance NFR-05 | Interactive within 3 s (DF-24) | AC-NFR-02 |
| Screens NFR-02 | Every district shows objects at 360 px; no horizontal scrolling | AC-04, AC-NFR-03 |
| Accessibility NFR-03 | WCAG 2.2 AA; every labelled object reachable without a pointer (with DF-11 that is every active object) | AC-NFR-04, AC-NFR-05 |
| Language NFR-01 | All texts and addresses in `uk` and `en` | AC-NFR-06 |
| Security | Bounds, hostile input, no search text in logs or addresses | AC-NFR-07 to AC-NFR-09 |
| Reliability | Slow search does not block the map; a failed update keeps the old map | AC-NFR-10, AC-44, AC-45 |
| Operations | Kyiv update from cache within 60 minutes | AC-NFR-11 |

**Proposed waivers** (no criterion): gateway rate limit (OI-01); manual test with a real screen reader stays a release check (`TESTING.md` section 5), not a gate of this step.

## 7. Open items

| ID | Item | Recommendation |
|---|---|---|
| OI-01 | The public search has no per-client rate limit; the gateway has none on map routes. Adding one puts Redis into the path of public map requests. The technical analyst left this as a separate decision | Waived for this step by the human on 2026-12-24 (bounds, timeout and result limit apply); decide before launch |

## 8. As built

Accepted by the human on 2026-12-24. Built as specified; tests per criterion are in `traceability.md`. Worth knowing:

- The language can be changed only when the object window is closed, because the window is modal. The human accepted this for AC-NFR-06.
- Searches and object reads have their own connection pools with the time limit of DF-18, and a search is a single statement, so it always answers before the gateway gives up.
- `tippecanoe` is built from release 2.79.0. Every import checks that zoom 15 holds each object under its own ID before publishing.
- On narrow screens the page scrolls to the map after a choice. People who use the keyboard get the focused control in view instead.
- `OSM_CITIES_DIR` is an optional setting of the import, used by tests.
- Open points: `reviews/acceptance.stage1-map-objects.md`.
