# Acceptance criteria: stage1-map-objects

Locked once `APPROVED` exists. Priority: P1 blocks release, P2, P3. "DF", "D-" and section numbers refer to `spec.md`; the texts and rules they name are part of the criterion.

## Test conditions

- A local test environment with default settings. `citizen-web` is at `http://localhost:5173`, the API under `/api/v1`. Unless stated, the interface is `uk`, the screen 1280 × 800, the visitor a guest, the city Test City seeded with the data of spec 5.10.
- W and E are the Test City districts "Західний район" and "Східний район". "House 4" is the building "вулиця Центральна, 4".
- "Kyiv" means the imported Kyiv map with the new data.
- "Olena" is a resident with a confirmed address, `olena@example.test`, created for the test by registering and confirming through the email stub.
- "Two cities": Test City and Second Test City published (`SEED_SECOND_CITY=true`). A city is disabled for a test with `UPDATE city SET status = 'DISABLED'`.
- IDs are recorded and compared with read-only SQL on the `geo` database. Faults are provoked by stopping a container, blocking a request in the browser, or locking a table in `psql`, as each criterion says.

## Clicking, priority, highlight

**AC-01** (P1) ← MAP-03, MAP-04
- Given district W on its map
- When the guest clicks, in turn, house 4, the section of вулиця Центральна between провулок Тихий and вулиця Західна, and "Тестовий парк" (outside the playground and buildings)
- Then each click highlights that object only and opens a modal window with its title and type: "вулиця Центральна, 4" / "Будівля"; "вулиця Центральна" / "Ділянка вулиці"; "Тестовий парк" / "Парк, площа або зупинка"; each window names "Західний район".

**AC-02** (P1) ← MAP-05
- Given district W
- When the guest clicks house 7 (inside "Тестовий парк"), and the stop "Зупинка Центральна" where it covers вулиця Центральна
- Then the first opens "вулиця Центральна, 7", the second "Зупинка Центральна".

**AC-03** (P1) ← MAP-05, DF-01
- Given district W
- When the guest clicks the playground that lies inside "Тестовий парк"
- Then the window title is "Територія без назви (поруч: вулиця Центральна, 7)".

**AC-04** (P1) ← NFR-02, MAP-02
- Given Kyiv and both test cities, at 360 × 740 and again at 360 × 640
- When every district of every published city is opened (for Kyiv: Darnytskyi, Desnianskyi, Dniprovskyi, Holosiivskyi, Obolonskyi, Pecherskyi, Podilskyi, Shevchenkivskyi, Solomianskyi, Sviatoshynskyi), and then zoomed out with the map's "−" button until it goes no further
- Then in both views, within 10 s, the map shows object shapes of the district, not only the plain background; at 1280 × 800 all ten Kyiv districts still show them.

**AC-05** (P1) ← MAP-04, DF-02
- Given Kyiv district Podilskyi as it opens at 1280 × 800
- When the guest clicks on a block of buildings, and after the map stops clicks one building
- Then the first click selects nothing, opens no window and zooms in on that point; the second highlights that building and opens its window.

**AC-06** (P2) ← MAP-04, DF-03
- Given district W on a touch screen of 360 × 740 (touch emulation)
- When the user drags the map starting on house 4, pinches, then taps house 4
- Then drag and pinch open nothing; the tap opens house 4's window.

**AC-07** (P2) ← MAP-04, DF-03
- Given the window of house 4 opened by clicking and then closed
- When the guest clicks plain background, then clicks house 5 and closes its window, then goes to the city map and back into W
- Then the background click changes nothing and house 4 stays highlighted; then only house 5 is highlighted; after returning nothing is highlighted.

**AC-08** (P1) ← MAP-04, NFR-03
- Given the window of house 4 is open, then closed
- When screenshots at 1280 × 800 and 360 × 740 are viewed in greyscale
- Then house 4 has a dark outline at least 3 px wide that no other object has, with contrast at least 3:1 against its surroundings; at 1280 px the open window does not cover it; at 360 px it is visible after closing.

## Object window and link

**AC-09** (P1) ← MAP-04
- Given district W
- When the window of a building, a street section and an area is opened
- Then each has title, type, district, the nearby list and a close button (and for a guest "Увійти"), and no tab, no "Подати звернення" button and no text about complaints.

**AC-10** (P1) ← MAP-04, DF-04
- Given the window of house 4 opened by clicking
- When the address is copied, the page is reloaded, and the address is opened in a new browser
- Then the address is `/cities/{Test City}/districts/{W}?object={house 4}`, and each time W shows with house 4 highlighted, fully visible, and its window open.

**AC-11** (P1) ← MAP-04, DF-04
- Given house 4's window opened by clicking, and separately opened directly by its link
- When it is closed by the close button, by Escape and by browser Back (the clicked case), and by the close button and Escape (the link case)
- Then each time the window closes once, `object` leaves the address, the district map remains and the application is not left.

**AC-12** (P1) ← AUTH-05, DF-05
- Given a guest with house 4's window open, and the confirmed resident Olena
- When the guest chooses "Увійти" in the window and signs in with email and password
- Then the same district opens with house 4 highlighted and its window open, without the "Увійти" link.

**AC-13** (P2) ← MAP-04
- Given requests for `GET /objects/{id}` delayed by 3 s in one run and blocked in another
- When house 4 is clicked
- Then the window first shows a loading message with a close button; in the blocked run it shows an error with "Спробувати ще раз", the map stays, and after unblocking the retry shows house 4.

**AC-14** (P1) ← MAP-04, DF-16
- Given district W
- When `?object=abc`, `?object=00000000-0000-4000-8000-000000000000`, and the ID of an object whose `status` was set to `HIDDEN` are opened
- Then the first two show "object not found" in the window, the third shows "no longer on the map"; each can be closed, leaving the district map.

**AC-15** (P2) ← MAP-04, DF-04
- Given an address with district E and `object` = house 4 (which is in W)
- When it is opened
- Then the address changes to district W and house 4 is shown; Back does not return to the wrong address.

**AC-16** (P1) ← MAP-04
- Given two cities, and the IDs of house 4 and of a section of вулиця Центральна in Test City
- When `GET /objects/{house 4}`, `/objects/{section}/segments`, `/objects/{house 4}/nearby` and a search with that `cityId` and `q` = "центральна" are requested, then Test City is disabled, and the same requests and house 4's link are requested again
- Then before disabling each request answers 200; after it the link shows "not found" and each request answers 404 `NOT_FOUND`.

## Generated labels, street sections, English

**AC-17** (P1) ← MAP-07, D-01
- Given Test City in `uk` and then in `en`
- When the unaddressed buildings of W and E, the playground and the unnamed street are opened
- Then the titles are: "Будівля без адреси (поруч: вулиця Центральна, 6)" / "Building without an address (near Tsentralna Street, 6)"; "... 46)" for E; "Територія без назви (поруч: вулиця Центральна, 7)" / "Unnamed area (near Tsentralna Street, 7)"; "Вулиця без назви (поруч: вулиця Центральна, 8)" / "Unnamed street (near Tsentralna Street, 8)".

**AC-18** (P1) ← MAP-06, D-02
- Given all sections of вулиця Центральна, вулиця Мар’яна Ґудзя and провулок Ясний
- When each section is opened
- Then the details are: W, western section "між: вулиця Західна і провулок Тихий"; W, eastern "перехрестя: вулиця Західна"; E, the two Центральна sections "перехрестя: вулиця Мар’яна Ґудзя, поруч: вулиця Центральна, 44" and the same with "46"; Мар’яна Ґудзя south and north "перехрестя: вулиця Центральна, поруч: вулиця Центральна, 45" and "... 48"; Ясний "поруч: вулиця Центральна, 47".

**AC-19** (P2) ← MAP-04, DF-12
- Given district W has two buildings "вулиця Центральна, 2"
- When each is clicked
- Then the northern one is "вулиця Центральна, 2 (1 з 2)", the southern "(2 з 2)"; in `en` "(1 of 2)" and "(2 of 2)".

**AC-20** (P1) ← NFR-01, D-03
- Given the interface in `en`
- When the windows of these are opened in turn: house 4, house 7-В, the section of вулиця Західна, the section of провулок Тихий, the southern section of вулиця Мар’яна Ґудзя, "Тестовий парк" and "Зупинка Центральна"
- Then the titles are, in that order, "Tsentralna Street, 4", "Tsentralna Street, 7-V", "vulytsia Zakhidna", "provulok Tykhyi", "vulytsia Mariana Gudzia", "Testovyi park", "Zupynka Tsentralna", and district names, types and window texts are English.

## Search

**AC-21** (P1) ← MAP-06
- Given the city page of Test City
- When "вулиця Центральна, 4" is typed and Enter pressed, and the first result chosen
- Then the first result is "вулиця Центральна, 4", type "Будівля", "Західний район"; choosing it opens W with house 4 highlighted, fully visible, its window open.

**AC-22** (P1) ← MAP-06, DF-09
- Given the city page of Test City
- When each query is searched: "центральна 4", "4 Центральна вулиця", "ВУЛ. ЦЕНТРАЛЬНА 4", "вул Центр 4", "Tsentralna st 4"
- Then each gives "вулиця Центральна, 4" as the first result.

**AC-23** (P1) ← MAP-06, D-05
- Given the city page of Test City
- When each query is searched: "Мар'яна Ґудзя", "Мар’яна Гудзя", "Марʼяна", "маряна гудзя", "Гудзя Мар’яна вул.", "mariana gudzia", "стара ярмаркова"
- Then each gives exactly one result: street "вулиця Мар’яна Ґудзя", "Східний район", 2 sections; the old name is not shown.

**AC-24** (P2) ← MAP-06, DF-09
- Given the city page of Test City
- When "центральна 7в", "центральна 7-В", "Tsentralna 7-v" and "центральна 12/2" are searched
- Then the first three give exactly "вулиця Центральна, 7-В", the last exactly "вулиця Центральна, 12/2".

**AC-25** (P2) ← MAP-06, D-04
- Given the city page of Test City
- When "Ценральна" and "проспект Центральна" are searched
- Then both show "nothing found" with a hint, and the status is announced.

**AC-26** (P2) ← MAP-06, DF-09
- Given Kyiv, where the buildings of "Безiменний проїзд" are stored with a Latin "i" in the first word
- When "Безіменний проїзд 1" is searched, typed fully in Cyrillic
- Then the first result is the building "Безiменний проїзд, 1".

**AC-27** (P1) ← MAP-06, DF-08
- Given the city page of Test City
- When "центральна" is searched and "Показати ще" is used until it disappears
- Then pages hold 10, 10 and 5 results, 25 in all, none repeated; the first two are the street "вулиця Центральна" in W (2 sections) and in E (2 sections); every title with "без" comes after all other results; house numbers ascend as numbers (7 before 12/2); the number shown is announced after each page.

**AC-28** (P1) ← MAP-06
- Given the city page of Test City
- When "центральна 4" and "центральна 1" are searched
- Then the first gives, in order, houses 4, 41, 44, 45, 46, 47, 48 and the E building "поруч: ... 46" (8 results); the second gives "вулиця Центральна, 1" in W, "вулиця Центральна, 1" in E, then "12/2" (3 results), each with its district.

**AC-29** (P1) ← MAP-06, D-02
- Given the city page of Test City
- When "центральна" is searched and the E street result chosen
- Then E opens with both E sections of вулиця Центральна highlighted and no other, and the panel lists them west to east with the details of AC-18; choosing the second opens its window, and closing or Back returns to this view. The address has `?street=` and reloads to the same view.

**AC-30** (P2) ← MAP-06, DF-15
- Given the city page of Test City
- When "zakhidna" is searched and the single result chosen
- Then the window of the вулиця Західна section opens directly.

**AC-31** (P2) ← MAP-06, DF-07
- Given the city page of Test City
- When "це", "вул", "вулиця" and a single space are submitted, then "цен"
- Then the first four show a "type at least 3 characters of the name or number" hint and send no search request; "цен" searches.

**AC-32** (P2) ← MAP-06, DF-06
- Given search requests delayed by 3 s, then blocked
- When "центральна" is submitted
- Then typing alone sends nothing; while delayed a loading state shows; a second query submitted meanwhile replaces the first and only its results appear; when blocked an error with "Спробувати ще раз" shows, the query is kept, and after unblocking the retry works.

**AC-33** (P2) ← MAP-06, DF-03
- Given two cities with identical data
- When "центральна 4" is searched on Second Test City
- Then results open objects of Second Test City only.

## Keyboard, nearby objects, cities

**AC-34** (P1) ← MAP-07, NFR-03, D-01
- Given only the keyboard, on the city page
- When the user searches "центральна 6", opens "вулиця Центральна, 6", moves in the nearby list to "Будівля без адреси (поруч: вулиця Центральна, 6)", opens it, and presses Escape
- Then every step works without a pointer; focus is on the window title after each opening, one Escape closes the window, and focus returns to the chosen search result.

**AC-35** (P1) ← MAP-07, DF-14
- Given house 6's window
- When the nearby list is read and one entry chosen
- Then the list holds only objects within 100 m, not house 6 itself and no hidden object, closest first, at most 20, each with title and type; the chosen object is shown, highlighted, in the same window, and Back then closes the window.

**AC-36** (P2) ← MAP-07
- Given house 4 after every other object within 100 m of it has been set to `status = 'HIDDEN'`, and separately the nearby request blocked
- When its window is opened
- Then the list says there are no objects nearby; in the blocked case it shows an error with a retry while the rest of the window works.

**AC-37** (P2) ← MAP-04, DF-03
- Given house 4's window opened from a link without earlier focus
- When it is closed
- Then focus is on the search field.

**AC-38** (P2) ← MAP-07, MAP-06
- Given the map archive requests are blocked
- When a district page is opened, "центральна 4" searched and the first result chosen
- Then the map area shows the map error, and search and the object window work.

**AC-39** (P1) ← MAP-08, D-07
- Given two cities
- When the user is on a district page of Test City
- Then the panel lists "Тестове місто" (marked current) and "Друге тестове місто"; choosing the second opens its city map; the list is also on the city page and works by keyboard.

**AC-40** (P2) ← MAP-08, D-07
- Given only one city is published and active
- When the city page and a district page are opened
- Then neither page has a city list.

**AC-41** (P2) ← MAP-03, D-06
- Given a district page
- When the legend is read in `uk` and in `en`
- Then the legend reads "Будинки", "Вулиці", "Парки, площі та зупинки" / "Buildings", "Streets", "Parks, squares and stops", with no mention of courtyards.

## Existing installations and districts

**AC-42** (P1) ← MAP-06, D-03 (upgrade)
- Given an installation of the previous release with Kyiv published from its cache and staff units listed; IDs of all `ACTIVE` objects and districts of Kyiv recorded
- When the new release is installed and `pnpm env:start` run, with no volume deleted
- Then the output says Kyiv is being updated and why; every recorded Kyiv object and district ID exists with status `ACTIVE`; no Kyiv `geo_object` row was deleted; `GET /cities/{Kyiv}/units` returns the same IDs; a Kyiv search finds an addressed building in `uk` and in `en`.

**AC-43** (P2) ← MAP-06
- Given an updated installation
- When `pnpm env:start` and `pnpm map:import kyiv --publish` are run again
- Then `env:start` does not import Kyiv again, and the repeated import reports 0 created, 0 updated, 0 hidden.

**AC-44** (P1) ← NFR-04, DF-19, DF-20
- Given an installation of the previous release with Kyiv published, and object storage unreachable for the import only (the applications still read the old tiles)
- When `S3_ENDPOINT=http://127.0.0.1:1 pnpm env:start` is run, so that publishing fails
- Then a warning names Kyiv and the command to repeat, the applications start, the old map still shows; clicking a building opens a window titled with its Ukrainian address; a Kyiv search shows the failure message, not "nothing found". After the command named in the warning is run without the override, AC-42's result holds.

**AC-45** (P2) ← MAP-06, DF-20
- Given an updated installation
- When `S3_ENDPOINT=http://127.0.0.1:1 pnpm map:import kyiv --publish` is run, so that publishing fails
- Then it exits with a non-zero status and the previously published map and search keep working.

**AC-46** (P1) ← ADM-04, ROLE-03 (renamed district)
- Given Kyiv published, the unit list recorded, and in the cached download the district "Подільський район" given another `name:uk` and `name:en`
- When `pnpm map:import kyiv --publish` is run
- Then `GET /cities/{Kyiv}/districts` returns the same ID with both new names, no extra district, the same object IDs in it, and the unit list has the same IDs.

**AC-47** (P2) ← ADM-04, ROLE-03
- Given the cached download with the Ukrainian names of two districts exchanged
- When the import is published
- Then it succeeds and each district keeps its ID with its boundary and objects, showing its new name.

**AC-48** (P2) ← ADM-04
- Given a district with `manually_edited_at` set and its OSM name changed
- When the import is published
- Then it succeeds, the district keeps ID, name and boundary, and objects new in this import inside it belong to it.

**AC-49** (P1) ← MAP-01, MAP-02, MAP-09
- Given the updated installation
- When a guest opens `/`, opens a district by map and by list, and returns
- Then `/` shows the default city divided into districts, a district click or list link opens the district map, "back to the city map" works and OpenStreetMap is credited; Test City tiles hold 20 buildings, 10 street sections and 3 areas.

**AC-50** (P2) ← MAP-03, DF-02
- Given the published district archives of Kyiv and Test City
- When their zoom 15 tiles are decoded
- Then the object IDs found equal the IDs of all `ACTIVE` objects of the district.

## Non-functional

**AC-NFR-01** (P1) ← NFR-04
- Given Kyiv on a local installation
- When each of the following is requested 100 times, 10 at a time: search "вулиця Хрещатик", "про", "садова 4", a query with no match, the 5th page of "садова", and `GET /objects/{id}`, `/nearby`, `/segments` (for the street with most sections in a district)
- Then every answer is 200 and the 95th percentile of each group is under 500 ms.

**AC-NFR-02** (P1) ← NFR-05, DF-24
- Given a production build, empty browser cache, 360 × 740, throttling 9 Mbit/s down, 1.5 Mbit/s up, 170 ms round trip
- When each of the ten Kyiv district addresses is loaded three times, and the map is clicked as soon as shapes appear
- Then for each district the median time from navigation start until shapes are drawn and the click is acted on (zoom in) is at most 3.0 s.

**AC-NFR-03** (P1) ← NFR-02
- Given 360 × 740
- When the city page, a district page, search results, the street view, the city list and every state of the object window are shown, in `uk` and `en`, with the longest Kyiv titles
- Then nothing scrolls horizontally, no text or control is clipped, and the window's content and close button are reachable by scrolling inside it.

**AC-NFR-04** (P1) ← NFR-03
- Given the screens and states of AC-NFR-03 in `uk` and `en`
- When checked with axe and by keyboard
- Then there is no level A or AA violation; all controls work by keyboard with visible focus not hidden by other content; result counts, "nothing found", loading and errors are announced; search field, results, lists and dialog have accessible names.

**AC-NFR-05** (P1) ← NFR-03, MAP-07, DF-11
- Given 20 `ACTIVE` Kyiv objects without an address or name taken at random (buildings, street sections and areas)
- When each one's title is searched by keyboard and the results paged
- Then each object appears among the results for its title and opens by keyboard; and every `ACTIVE` object in Test City can be reached by keyboard: named street sections through their street's result and its section list (or directly, DF-15), all others as their own result.

**AC-NFR-06** (P2) ← NFR-01
- Given the screens of AC-NFR-03
- When the language is switched with a window and results open
- Then all interface texts, titles, details and district names change to that language without a new search, and no untranslated key or other-language interface text shows; search accepts both languages in either.

**AC-NFR-07** (P1) ← MAP-06, DF-07 (bounds)
- Given the API and the Test City ID
- When the API is called with `q` of 2 and 151 characters, 21 words, `limit` 0 and 51, a malformed `cursor`, `cityId` or object ID, `q` given twice, `q` containing a NUL byte, and `q` missing
- Then each answers 400 `VALIDATION_FAILED` (problem+json); `q` = "цен", a 150-character query, a 20-word query, `limit` 1 and 50 are accepted; an unknown `cityId` answers 404.

**AC-NFR-08** (P1) ← MAP-06 (hostile input)
- Given the API, the interface and Test City
- When `q` is `%%%`, `___`, `a&b!(c):*`, `'; DROP TABLE geo_object; --`, `<img src=x onerror=alert(1)>`, and the stored `title` of a test object is set to `<b>X</b>` in both `uk` and `en`, then the object is found by searching its former address and opened
- Then each request answers 200 or 400, never 5xx, no query returns every object, the data is intact, and markup is shown as plain text in results, window and nearby list. Responses contain only the fields of spec 5.5.

**AC-NFR-09** (P1) ← MAP-06, DF-17, app invariant 8
- Given a marker query "Таємна вулиця 77123" that has been searched in the interface and by API, once normally, once with `geo_object` locked (timeout) and once with PostgreSQL stopped
- When the logs and addresses are inspected afterwards
- Then no service log and no PostgreSQL log contains "Таємна", "77123" or their URL-encoded form; the page address, and `returnTo` after choosing sign-in, never contain the query.

**AC-NFR-10** (P1) ← NFR-04, DF-18
- Given `LOCK TABLE geo_object IN ACCESS EXCLUSIVE MODE` held in an open `psql` transaction
- When 20 searches are sent at once, then `GET /cities`
- Then every search answers 503 `SERVICE_UNAVAILABLE` within 5 s; `GET /cities` answers 200 within 5 s; 3 s after the last search no search query is still running in `pg_stat_activity`; after the lock is released searches answer 200.

**AC-NFR-11** (P3) ← MAP-06, DF-21
- Given Kyiv with a complete cached download
- When the data update is run
- Then it finishes within 60 minutes.

**AC-NFR-12** (P2) ← MAP-04, NFR-05 (tile failure)
- Given a Kyiv district with a building highlighted
- When one tile range request is made to fail and the map is moved there
- Then the map stays with its other tiles and the selection; no full-map error message appears.
