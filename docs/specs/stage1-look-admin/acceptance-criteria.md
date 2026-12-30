# Acceptance criteria: stage1-look-admin (slice 10d-1)

The admin panel: tabs of a city, cities, settings, help pages, marks on "Routes", widths and states. Details and values: `spec.md`; the tables it names are part of the criterion. Whether it looks good is judged by the human, not here.

- **Computer:** a window 1024 px wide or wider. **Phone:** narrower.
- **City pages:** "Категорії", "Служби", "Маршрути", "Налаштування", "Причини відхилення".
- PL platform administrator; PA portal administrator of "Тестове місто". Language `uk` unless said otherwise.
- **Before:** the commit from which the building of this slice starts.

**AC-01** (P1) Tabs on a computer ← NFR-02, ADM-06, D-02, D-04, D-05, D-08

- Given PL on each of the five city pages of "Тестове місто" at 1280 × 800 and 1024 × 768, in `uk` and `en`
- When the page is shown and PL presses each tab, then goes back with the browser
- Then under "Усі міста" the five links stand in one line in the order of `spec.md` 4.2, as one navigation named by the city; only the tab of the open page is bold, has a line under it and is marked as the current page; each press of another tab opens the same address as before, with the heading "Категорії: Тестове місто" (and so on), a browser title that names the page and the city, and focus on the heading; a press on the current tab changes nothing; after going from one city to another, also with Back, no typed value, message, filter or window of the first is shown; "Усі міста" opens the list of cities; the header is as before and there is no side menu

**AC-02** (P2) Tabs on a phone ← NFR-02, D-05

- Given the five city pages at 360 × 640 and 1023 × 768, in `uk` and `en`
- When they are shown and each tab is pressed
- Then all five links are in sight, wrapping onto more lines where needed, each at least 44 px high; none is behind a button or a sideways scroll; the current one is marked as in AC-01

**AC-03** (P3) Cities ← ADM-01, NFR-02

- Given PL with the published cities "Тестове місто" and "Інше місто", then with none, then with the service stopped
- When "/" is opened at 1280 and 360 px
- Then the two names stand in the order "Інше місто", "Тестове місто" in one block with a visible edge, a line between them, each a link at least 44 px high to its categories; with none, "Ще немає опублікованих міст." (existing text) is shown, and with the service stopped the existing message and "Try again" button, both without the block

**AC-04** (P2) Settings in blocks ← ADM-08, NFR-02

- Given PL on "Налаштування" of "Тестове місто" at 1280 × 800 and 360 × 640, in `uk` and `en`
- When the page is read, a new "Строк виконання, днів" of 21 is saved, 0 is typed there and saved, and a save fails because the service is stopped
- Then the three groups stand in three separate blocks with their headings, notes, seven fields, units and ranges; no number field is wider than 192 px; one "Зберегти" stands below them; values, requests, messages, field errors and focus are as before; after the failed save the general message is in the window and does not cover the focused field or button; a save overtaken by another change is refused with the existing message, in the window and read out, with the stored values shown; a second press while saving sends nothing; a press on the open tab keeps what is typed, and leaving the page drops it without a question, as before (a warning is not in this slice)

**AC-05** (P1) Marks on "Routes" ← ADM-06, ADM-07, NFR-03, D-06, D-07

- Given a city with a missing route of an enabled category, a disabled category, a route in a hidden district and a route to a unit of another department than the main one
- When PL opens "Маршрути" at 1280 and 360 px, in `uk` and `en`, turns "Show only missing routes" on and off, and changes a route
- Then each category is a block with its districts as rows; each mark is a badge with its word and a decorative icon, "Маршрут відсутній" red and "Вимкнена", "Район приховано", "Не головна служба" neutral as in `spec.md` 4.5; marks stand in the same rows as before; the number of missing routes, the filter, the order, the "Change: category, district" names, the window and the messages are as before, also when the save was overtaken by another change; a second press while saving sends nothing

**AC-06** (P2) Help pages ← DOC-01, DOC-02, DOC-03, NFR-02

- Given PL, the ten panel articles, in `uk` and `en`, at 1920, 1280 and 360 px
- When PL opens "Довідка", searches "набір тексту" (`en` "typing in a form"), opens an article with a table, a related article, "All help articles", and `/help/no-such-article`
- Then on each of these pages the content is at most 672 px wide; the list of articles and the article text each stand in a block with a visible edge; the ten titles and their order, search results and count, links and article text are as before; a wide table scrolls inside its own area

**AC-07** (P1) States and everything else as before ← ADM-01, ADM-06, ADM-07, ADM-08, ROLE-02, NFR-02, D-02, D-09

- Given PL, and PA who has no access to the panel
- When loading, failed reading and "Try again", a city with no categories and with no districts, an unknown city, an unknown address, city pages while the list of cities loads or has failed (no tabs), settings while saving and with wrong values, "Routes" with nothing missing, help not found, the session check, the sign-in pages and "No access" (PA) are shown, and on "Categories", "Departments" and "Rejection reasons" PL adds, edits and disables as before
- Then every control, address, message and text is as before; no interface text or help article is new or changed; the loading and unknown-address pages stand in no card; cities and city pages are at most 960 px wide; apart from the tabs and "Усі міста" above them, the categories, departments and reasons pages, the windows and the sign-in pages look as before

**AC-NFR-01** (P1) Keyboard and screen reader ← NFR-03, D-05

- Given PL, in `uk` and `en`, at 1280 × 800 and 360 × 640
- When PL uses only the keyboard on the cities, the five city pages, "Settings", "Routes" and help, and what a screen reader is given (names, roles, states) is read (real speech is heard by a person in 9e-2)
- Then the tabs are read as a list of links in a navigation named by the city, with one current page, not as a tab widget; settings have exactly three named groups with their notes; marks are read as their words only, icons are silent; Tab goes in the order seen with a whole focus frame; an automated WCAG 2.2 AA check reports no violation

**AC-NFR-02** (P2) Widths, long texts and colours ← NFR-02, NFR-03

- Given city, category, district and department names of 80 characters without spaces, on cities, the five city pages, "Settings", "Routes" and help
- When they are shown at 320, 360, 768, 1023, 1024 and 1280 px, at 200% zoom of a 1280 px window, with larger text spacing (line height 1.5, paragraph 2, letters 0.12, words 0.16) and in forced colours dark and light; and the window is turned 1280 → 360 → 1280 with a settings value half typed
- Then the page never scrolls sideways, nothing is cut off or covered, and every control is reachable; text has contrast 4.5:1, icons, field edges and the focus frame 3:1 (block edges keep the pale decorative line); in forced colours blocks and badges keep a visible edge and only the current tab has a line; the typed value and the focus stay

**AC-NFR-03** (P2) Checks, weight and other applications ← NFR-02, NFR-03, NFR-05

- Given the story checks of the three applications (Chromium), the panel stories also in WebKit, and the browser journeys (Chromium and WebKit), all run locally
- When they run, and then with a fault seeded one at a time on a panel page: tabs that do not wrap at 360 px, a badge with too low contrast, a settings field covered by the general message
- Then all pass without the faults and each fault makes a check fail; no check is loosened and no story opts out; the panel's compressed code and styles grow by at most 10 kB with no new dependency and nothing loaded from another site; the portal and the residents' site look as before
