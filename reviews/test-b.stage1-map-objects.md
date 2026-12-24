# Acceptance, Tester B: stage1-map-objects (validation and impact regression)

**Current verdict (Round 2): ACCEPTED, 0 blockers, three open non-blocking defects (D-03 to D-05).** Round 1 below is kept as written; its verdict is superseded.

## Round 2: retest of D-01 and D-02

New build, copy `b` (domain `blf8p.example.test`), real Kyiv data, 2026-12-24 about 22:01 to 22:09. Headless Chromium at 360 x 740 and 360 x 640 with touch, and desktop. No screenshots in this round (scripts were inline and wrote no files): results come from measured scroll position, map position and focus, so how it looks and moves was not judged by eye, and not on a real phone.

### R2.1 Results

| Case (phone, both heights unless said) | Result |
|---|---|
| D-01: search result, building: open, close | **Fixed.** Map stays at the top of the screen |
| D-01: park result | **Fixed** |
| D-01: street result | **Fixed.** Map fully visible |
| Section chosen from the street list | Opens with the map in view. Closing returns to the list position, map off screen (D-03) |
| Nearby object | PASS |
| D-02: district from the list | **Fixed.** Page starts at the top |
| City from the city list | PASS, top of page, focus on the heading |
| "До карти міста" and browser Back between city and district | PASS, top of page |
| Browser Back to close a window | Window closes; the previous scroll position returns, so the map can be partly or fully off screen (D-03) |
| Failed search, then "Спробувати ще раз" | PASS; the results load and focus stays on the button, now "Показати ще" |
| "Показати ще" | PASS; 20 results, no page jump, focus stays on the button (below the screen edge) |
| Sign in from the window (resident) | PASS; returns to the object with its window open |
| Desktop 1280 x 800: district from list, result, close, street, section, close, other city | PASS; the page never scrolls, only the panel; the panel starts at the top after a page change; focus returns to the chosen result or section |
| Sign-in to registration (scrolled), registration errors, account page | PASS; each page starts at the top, heading or first invalid field focused |
| Staff portal (PL): profile, access requests, staff; scroll, Back, Forward | PASS; new pages start at the top, Forward restores the position |

Judgement: the scrolling on choosing something is right. The phone user now sees what was found. On desktop nothing moves unexpectedly. The cost on a phone is that the focused result is left just below the screen after closing (seen at both heights); touch users will not notice, and at high zoom the next Tab brings it back.

### R2.2 Defect status

- D-01: **closed** as reported.
- D-02: **closed**.

### R2.3 Open defects (non-blocking)

**D-03 (minor): closing from the street list, or with Back, leaves the map off screen.** Linked: AC-08 wording, spec 4.2. At 360 x 640: search "Велика Васильківська", open a street result, scroll down the section list, tap a section, tap "Закрити". The page returns to `scrollY` 877 (740: 887) and the map is above the screen. Same after Back from a window opened from a result, at 640 (`scrollY` 450 in one run; at a smaller scroll position part of the map stays visible). Keeping the place in a list is arguably right; a human should decide whether AC-08 means this case.

**D-04 (medium): choosing the already chosen street again does nothing visible.** At 360 x 740 or 640: search a street, open it, scroll down, search the same street again and tap the same result. Expected: the page shows the map, as for a new choice. Actual: the page stays where it was (`scrollY` 1791 / 1781), map above the screen. This is the old D-01 symptom on a narrow path.

**D-05 (medium): signed in at 360 x 640, closing a window opened by a link scrolls the object away.** Linked: AC-37 together with AC-08. Steps: sign in as a resident, open `/cities/7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01/districts/522f45c4-ef07-434b-a73a-bb3f8503d938?object=89d4b026-7c2e-4e0e-b557-2b68f4a0fa95`, tap "Закрити". Expected: the object stays visible. Actual: focus moves to the search field and the page scrolls to `scrollY` 347; the map is at -234..150, so its middle, where the object is, is off screen. The signed-in header is taller, which puts the field below the fold. Seen twice (direct link, and after signing in from the window). At 740 it moves only 9 px; as a guest it does not scroll. AC-08 names 360 x 740, so I do not count it as a blocker. Focusing the field without scrolling would likely do.

### R2.4 Not run in Round 2

Screenshots and visual judgement, real phone, screen reader, "Show more" to the last page, staff portal at phone width, other Round 1 journeys that the change does not touch. SI-B1, SI-B2 and U-01 to U-07 stand as written.

Leftovers: no map data changed, no accounts created; one or two PL recovery codes were used.

## 1. Build and environment (Round 1)

- Uncommitted working tree on `main`; acceptance copy `b` (web `:4673`, portal `:4674`, gateway `:4600`), real Kyiv data plus both test cities.
- Headless Chromium: 1280 x 900 (1280 x 800 for the blocked-map check), 360 x 740 and 360 x 640 with touch. 2026-12-24, about 21:49 to 21:58.
- No phone hardware and no screen reader.

**Round 1 verdict: REJECTED. 1 blocker (D-01).**

The goal is largely met: by address, name, old name, click, link and keyboard I reached the object on desktop. On a phone, choosing a search result does not show the user what was found.

## 2. Validation: journeys

| Journey (role) | Done? | Notes |
|---|---|---|
| Find own house on desktop: `/`, search "Хрещатик 22", open, close (guest) | Yes | Right building, highlighted and visible; query and results kept; focus back on the result |
| Same on a phone, from the city page: search "Петра Сагайдачного 25" | **Partly** | Window opens; after closing, the map is above the screen (D-01) |
| Park on a phone: "парк Шевченка" | **Partly** | Found; same as D-01 |
| Street by old name on a phone: "Червоноармійська" | **Partly** | Current name found, 16 sections listed, section window opens, Back closes it; highlighted street off screen (D-01) |
| Pick a district from the list on a phone | **Partly** | District map is scrolled out of view (D-02) |
| Click on the map: city, Podilskyi, zoom click, object click (guest, desktop) | Yes | First click zooms, second selects the park; outline clear, window beside the map |
| Tap on the map, then sign in from the window (phone, resident Olena) | Yes | Returns to the same object and window |
| Share a link, open in a fresh browser (ID in capitals), sign in with a wrong then a right password, with Back and Forward in between | Yes | Email kept after the error; same object after sign-in; "Увійти" gone |
| Keyboard only, English: city page, search, open, nearby object, Escape | Yes | Focus on the title; one Escape closes; focus returns to the chosen result; double Escape goes back once |
| Keyboard city change | Yes | 23 tabs to "Тестове місто", focus lands on the new heading |
| Mistakes and recovery: "це", spaces, "вулиця", 200 characters, "крещатик", "Хрещатік 22", then the correct query | Yes | Clear messages; recovery works |
| Case, punctuation, language: "ОБОЛОНСЬКИЙ ПРОСПЕКТ 1", "вул.Хрещатик,22", "Khreshchatyk st 22", "просп. Перемоги 1", "Артема" | Yes | Found |
| Bus stop | Weak | Found by bare name only (U-02) |
| Map archive blocked | Yes | Map error shown; search, street view, section window, Escape and Back work |
| Search and object requests blocked, then restored | Yes | Error with "Try again"; retry works |

## 3. Impact regression

| Workflow | Result |
|---|---|
| City map to district (click), "Back to the city map", browser Back | PASS (desktop) |
| City map to district through the list | PASS on desktop (by link role); phone: D-02 |
| Change city from a district, Back | PASS; search is cleared for the new city |
| Sign in: heading focus, wrong password, return address, `/account` while signed out | PASS |
| Sign out | PASS (lands on the city page) |
| Registration: empty submit, submit, email, confirmation page opens | PASS up to the confirmation form; the final confirm was NOT RUN |
| Account page; delete-account dialog: focus on title, Escape, focus back on the button | PASS (cancelled, nothing deleted) |
| Language switch on map and account pages | PASS |
| Unknown addresses (`/cities/abc`, `/districts/abc`, `/nope`) | PASS, "Такої сторінки немає" |
| Staff portal sign-in with 2FA recovery code (PA-A) | PASS |
| Staff access request: cities listed; executor in Kyiv gets the units per district | PASS (form not submitted) |

## 4. AC cross-check (only what I exercised)

| AC | Result | Evidence or limit |
|---|---|---|
| AC-05 | Partly run | Low-zoom click zoomed with no window; the second click selected a park, not a building |
| AC-08 | **FAIL** in Round 1; visibility at 360 x 740 PASS in Round 2 for results (see D-03, D-05) | Greyscale and contrast NOT RUN |
| AC-10 | Partly run | Link in a fresh browser shows window and object; reload of the same tab not run |
| AC-11 | PASS for what was run | Close button, Escape; Back closed the section window |
| AC-12 | PASS | Desktop and phone, on Kyiv |
| AC-13 | Partly run | Blocked request: loading with Close (still loading at 3 s), later "Try again", retry loaded. 3 s delay run not done |
| AC-31 | Partly run | Hints seen; absence of a request not checked |
| AC-32 | Partly run | Blocked and retry only |
| AC-34 | PASS on a Kyiv analogue | Not the Test City data |
| AC-37 | PASS | Focus on the search field (side effect: D-05) |
| AC-38 | PASS | On a Kyiv street result |
| AC-39 | PASS | List on city and district pages, keyboard switch |
| AC-41 | PASS | Legend in both languages |
| All others | NOT RUN | Left to Tester A and the specialist passes |

## 5. Defects found in Round 1 (both closed in Round 2)

### D-01 (major, release blocking): on a phone, choosing a search result leaves the map off screen

Linked: AC-08 ("at 360 px it is visible after closing"), spec 4.2, spec section 1.

Steps (360 x 740, touch, `uk`):
1. Open `/cities/7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01`.
2. Tap the search field, enter "Петра Сагайдачного 25", press Enter.
3. Tap the first result; the window opens.
4. Tap "Закрити".

Expected: the map with the highlighted building is visible.
Actual: the page is scrolled to `scrollY` 440; the map canvas is at y = -379 with height 444, so only a 65 px strip shows and the building (middle of the map) is above the screen.

Reproduced twice, with "парк Шевченка" too. A street result behaved the same.

### D-02 (medium): on a phone, choosing a district from the list opens the district scrolled past its map

Linked: MAP-01/MAP-02 (AC-49).

Steps: at 360 x 740 (or 360 x 640) open the Kyiv city page, tap "Подільський район" in the list.
Expected: the district page starts with its map.
Actual: the scroll position was kept (`scrollY` 330 at 740, 370 at 640); the map was mostly above the screen. Reproduced three times.

## 6. Usability remarks (not defects against the criteria)

- U-01: an address typed as people write it finds nothing: "Хрещатик, 22, Київ", "м. Київ, вул. Хрещатик 22", "вулиця Хрещатик будинок 22 кв. 5", "хрещатик22". The "nothing found" hint helps, but ignoring the city name and flat number would help more.
- U-02: "зупинка Арсенальна" and "зупинка Хрещатик" find nothing. Stops carry the type "Парк, площа або зупинка", so a user cannot tell a stop from a park or square. Stops named after streets read like streets ("вул. Жилянська"; in English "Arsenalna vulytsia" next to "Arsenalna Street").
- U-03: unaddressed buildings crowd the answers: "Хрещатик 22" gives 1 real house and 8 "Будівля без адреси (поруч: ... 22) (n з 8)"; the nearby list is often mostly such entries, which cannot be told apart.
- U-04: "Shevchenko park" and "Taras Shevchenko park" find nothing: the OSM English name is "Schevchenko Park" (misspelt). Only "Shevchenka park" (transliteration) or Ukrainian works. Data quality, but it affects a central park.
- U-05: an old name shows only the current one with no explanation. "Льва Толстого" lists "вулиця Гетьмана Павла Скоропадського" first, which looks like a wrong answer to someone who does not know of the renaming. This follows AC-23.
- U-06: in the street view the section list is placed above the search field. For a long street (Берестейський проспект, 90 sections in one district) searching again means scrolling past the whole list, above all on a phone; the entries differ only by the small detail line.
- U-07: after sign-in from a shared link, close the window, then browser Back reopens it. Harmless, but slightly surprising.

## 7. SPEC-ISSUEs

- SI-B1: AC-NFR-06 says "when the language is switched with a window and results open". The window is modal, so the header language switch cannot be used while it is open (in the same tab). The criterion should say how the switch is made, or be limited to results. I did not test the window case.
- SI-B2: nothing in the criteria covers the phone case beyond "visible after closing" (AC-08). AC-21 asks for "fully visible" without a screen size, so a desktop-only check passes while a phone user does not see the found object. Consider stating 360 px in AC-21 and AC-29.

## 8. NOT RUN (Round 1)

- Touch pinch and drag (AC-06), greyscale/contrast, AC-04 across all districts, AC-14 to AC-16, AC-17 to AC-20 on Test City, AC-35/36: left to Tester A, time box.
- Upgrade and import criteria (AC-42 to AC-48, AC-NFR-11): need changes to installations; outside this role and copy.
- Performance, security, log privacy (AC-NFR-01, 02, 07 to 10): specialist passes.
- Final step of email confirmation, access request submission, password reset: not affected enough by the diff to spend the time box on.
- Real phone, screen reader.

## 9. Data and leftovers (Round 1)

- No map data changed (only reads). One unconfirmed test account `tb-014803a9db@b5c0o.example.test` was registered in the old copy `b`; one PA-A recovery code was used.
- Round 1 scripts and screenshots are in the session scratchpad `acc/work/tb2/` and `acc/work/tb2/later/` (the coordinator moved the later ones out of the repository).
