# Acceptance, Tester A (black-box): stage1-map-objects

**Verdict: ACCEPTED** (0 blockers, 0 major, 0 minor defects; 1 SPEC-ISSUE).

Counts over all 62 criteria: 47 PASS, 0 FAIL, 1 NOT RUN (SPEC-ISSUE), 14 NOT RUN (by others).

## Environment

- Application copy `a`, `citizen-web` through the copy's web address, API through its gateway. Date 2026-12-24.
- Headless Chromium driven by Playwright scripts; screenshots read by the tester. Guest, plus Olena for AC-12.
- Screen 1280 x 800, `uk` unless stated. Version or commit is not shown by the application.
- Scripts and screenshots: `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/ta2`.
- Data changes (object status and title, city status) were reverted. Afterwards: all 3 cities `ACTIVE`, no test title left, Test City 33 `ACTIVE` and 2 `HIDDEN` objects, as before the run.

## Results

| AC | Result | Evidence |
|---|---|---|
| AC-01 | PASS | Real clicks: house 4, western section, park. Exact titles, types, "Західний район"; one object highlighted |
| AC-02 | PASS | Click on house 7 inside the park opens house 7; stop over the street opens the stop |
| AC-03 | PASS | "Територія без назви (поруч: вулиця Центральна, 7)" |
| AC-04 | PASS | 360x740 and 360x640: all 10 Kyiv and 4 test districts show shapes on opening and at furthest zoom out (within about 8 s). 1280x800: all 10 Kyiv districts show shapes |
| AC-05 | PASS | Podilskyi: first click opens nothing and zooms in; second click highlights a building and opens its window |
| AC-06 | PASS | Touch emulation 360x740: drag and pinch open nothing; tap opens house 4 |
| AC-07 | PASS | Background click changes nothing; then only house 5 highlighted; nothing after city map and back |
| AC-08 | PASS | Greyscale 1280: dark outline about 4 px on house 4 only, window does not cover it. 360: outline visible after closing (colour screenshot, same dark outline) |
| AC-09 | PASS | All 33 objects: title, type, district, close button; nearby list on sampled windows; "Увійти" for guest; no tabs, no complaint text |
| AC-10 | PASS | `/cities/{c}/districts/{W}?object={id}`; reload and new browser show W, highlight, window |
| AC-11 | PASS | Clicked: button, Escape, Back each close once. Link: button and Escape. `object` removed, district map stays |
| AC-12 | PASS | Sign-in from the window returns to the same district and object, without "Увійти" |
| AC-13 | PASS | "Завантажуємо об’єкт…" with close; blocked: error and "Спробувати ще раз"; retry shows house 4 |
| AC-14 | PASS | "Такого об’єкта немає." twice; hidden: "Цього об’єкта більше немає на карті."; each closes to the district map |
| AC-15 | PASS | Address replaced with W; Back returns to the city page |
| AC-16 | PASS | Before: 200 x4. Disabled: 404 `NOT_FOUND` x4, link shows "Такого об’єкта немає." |
| AC-17 | PASS | All five labels exact in `uk` and `en` |
| AC-18 | PASS | All details exact; south Мар’яна Ґудзя is "45", north is "48" |
| AC-19 | PASS | Northern "(1 з 2)", southern "(2 з 2)"; "(1 of 2)", "(2 of 2)" |
| AC-20 | PASS | `en` titles exact; no Cyrillic in any `en` window |
| AC-21 | PASS | First result exact; choosing opens W, house 4 highlighted, fully visible |
| AC-22 | PASS | All five queries give "вулиця Центральна, 4" first |
| AC-23 | PASS | All seven give one street result, "Східний район", 2 sections, no old name |
| AC-24 | PASS | 7-В three times, 12/2 once, exactly one each |
| AC-25 | PASS | "Нічого не знайдено. Спробуйте ввести лише назву вулиці або номер будинку." in a live status region |
| AC-26 | PASS | "Безiменний проїзд, 1" (stored Latin i) is first for the all-Cyrillic query |
| AC-27 | PASS | 10, 20, 25; 25 unique; streets W and E first; "без" titles last; numbers ascend; count announced |
| AC-28 | PASS | Exact order, 8 and 3 results |
| AC-29 | PASS | E street view: only the two E sections highlighted; west to east; choose, close, Back and reload as stated |
| AC-30 | PASS | Window of вулиця Західна opens directly |
| AC-31 | PASS | Four hints "Введіть щонайменше 3 символи назви або номера.", no request; "цен" searches |
| AC-32 | PASS | Typing sends nothing; "Шукаємо…"; only second query's results; error with retry, query kept; retry works |
| AC-33 | PASS | All returned objects belong to Second Test City |
| AC-34 | PASS | Keyboard only; focus on window title after each opening; one Escape; focus back on the search result |
| AC-35 | PASS | House 6: the 9 objects within 100 m, ascending distance, not itself; choice highlighted in the same window; Back closes. No hidden object after hiding them (AC-36). The limit of 20 was not reached by the data |
| AC-36 | PASS | "Поруч немає інших об’єктів."; blocked: error and retry, rest of window works |
| AC-37 | PASS | After closing a linked window focus is on the search field |
| AC-38 | PASS | Map error "Не вдалося завантажити карту. Спробуйте оновити сторінку."; search and window work |
| AC-39 | PASS | City and district pages list the cities, current marked; choosing by click and keyboard opens its city map. The local set also lists Київ (spec DF-22) |
| AC-40 | PASS | With one active city: no "Міста" list on city or district page |
| AC-41 | PASS | Legend exact in `uk` and `en` |
| AC-42 to AC-48 | NOT RUN | by others |
| AC-49 | PASS | `/` shows Kyiv divided into districts; map click and list link open a district; back works; OpenStreetMap credited. Test City rendered maps show 20 buildings, 10 sections, 3 areas (counted on screenshots, tiles not decoded) |
| AC-50 | NOT RUN | by others |
| AC-NFR-01, 02 | NOT RUN | by others |
| AC-NFR-03 | PASS | 360x740 `uk` and `en`: city, search results, street view, city list, window (longest Kyiv titles, loading, error, not found): no horizontal scroll or clipping; window scrolls, close reachable. Hidden state not shot at 360 |
| AC-NFR-04 | NOT RUN | by others |
| AC-NFR-05 | PASS | 20 random generated-title Kyiv objects found by their `uk` and `en` titles with paging (API); 3 with the deepest positions also searched, paged and opened by keyboard in the UI. All 33 Test City active objects found by title, named sections through street results and section lists |
| AC-NFR-06 | NOT RUN | SPEC-ISSUE-1 for "with a window open". The rest passed: with results open, switching to `en` changed titles, types, district names and texts with no new search request; both languages accepted |
| AC-NFR-07 | PASS | All listed bad inputs 400 `VALIDATION_FAILED` problem+json; accepted bounds 200; unknown city 404 |
| AC-NFR-08 | PASS | 400 or 200 with 0 items; row count unchanged; `<b>X</b>` shown as text in results, window and nearby list; no script dialog; no source or edit fields in responses |
| AC-NFR-09 to 11 | NOT RUN | by others |
| AC-NFR-12 | PASS | One tile request aborted while panning in Podilskyi: map and highlight stay, no full-map error |

## Defects

None found.

## SPEC-ISSUE

- **SPEC-ISSUE-1 (AC-NFR-06):** "When the language is switched with a window and results open" cannot be performed. The object window is modal (spec 4.3, AC-34), has no language switch, and blocks the header: a click on "EN" with the window open does not change the language. The human should decide whether the criterion means "with results open, then open a window", or whether the switch must be available while a window is open.

## NOT RUN

- AC-42 to AC-48, AC-50, AC-NFR-01, 02, 04, 09, 10, 11: by others.
- AC-NFR-06: see SPEC-ISSUE-1.
