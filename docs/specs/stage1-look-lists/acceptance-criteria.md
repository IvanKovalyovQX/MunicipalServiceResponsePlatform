# Acceptance criteria: stage1-look-lists (slice 10c-2)

The staff lists of complaints and their filters. Details and values: `spec.md`; the tables it names are part of the criterion. Whether it looks good is judged by the human, not here.

- **Computer:** a window 1024 px wide or wider. **Phone:** narrower.
- **Lists:** "Звернення", "Нерозподілені", the "Модерація" waiting list.
- EX executor, CT controller, PA portal administrator, PL platform administrator, all of "Тестове місто" except PL. Language `uk` unless said otherwise.

**AC-01** (P1) Tables on a computer ← PRT-02, SLA-03, LIF-10, PRV-04, D-04, D-05, D-12, D-13, D-14

- Given EX with one unit, and PA; a priority complaint in progress taken by EX; a reopened one taken by a colleague of EX; a resolved one; a waiting list with one complaint waiting 3 days and one whose files are processing
- When they open each list open to them at 1280 × 800 and 1024 × 768, in `uk` and `en`, and PA at 1920 px
- Then each list is a table named as its heading, with the four column headers of `spec.md` 4.1 and every fact of that table in its column; EX with one unit and everybody on "Нерозподілені" see no unit; "Ваше", "Взяв колега", "Відкрито повторно", "Пріоритет" (with icon) and the files mark are words; the order line stands above; entries are in the order of `05320a5`; the page is wider than 960 px at 1920 px and at most 1200 px

**AC-02** (P2) Cards on a phone ← NFR-02, D-04, D-13

- Given the data of AC-01
- When the lists are shown at 360 × 640 and at 1023 × 768
- Then there is no table and no column header; each complaint is a card with every fact of AC-01, the order line stands above the cards, and each number link is at least 44 px high

**AC-03** (P1) Opening, returning and the rest as before ← PRT-01, PRT-02, D-11

- Given PA with 60 active complaints, filtered by category and a "from" date
- When PA presses the number link, then in another run a place of the row or card away from the link, goes back by "Back to the list" and by the browser; uses "Show more" and "Refresh"; marks text in a row by dragging the mouse; and views each list empty, filtered to nothing, with `?status=DONE` in the address and with the service stopped
- Then the link and the row open the same full complaint page; both ways back give the same address and filters; marking text opens nothing; 60 different complaints are reached; "Refresh" and returning to the window read the list again; messages and their buttons are those of `05320a5`, and a list without entries shows no column headers

**AC-04** (P2) Filters in sight and behind the button ← PRT-01, D-02, D-06, T-B-2

- Given EX, CT, PA and PL on "Звернення" and, except EX, on "Нерозподілені", with no filter set
- When the list opens at 1280 × 800, 1024 × 768 and 360 × 640, and "Фільтри" is pressed
- Then closed on a computer exactly these are in sight: status, priority, category; also "Лише мої" for EX and city for PL; opened adds district, unit (not on "Нерозподілені"), "Подано з", "Подано по"; closed on a phone no field is in sight, opened shows all offered ones; the fields, their values and their order are those of `05320a5`; with the panel closed on a computer the first complaint starts inside the first window; PL without a city cannot use category and sees why

**AC-05** (P2) A hidden filter is not forgotten ← PRT-01, D-07

- Given PA with links that set (a) district, "Подано з" and "Подано по", (b) status "Вирішено", (c) "Подано з" later than "Подано по"
- When each link is opened at 1280 and at 360 px, in (a) and (b) a complaint is opened from the list and the person returns, and then the options of a filter fail to load
- Then in (a) the panel is closed and the button says "Фільтри (3)" at both widths, and "Скинути фільтри" is in sight; in (b) the button says "Фільтри" at 1280 and "Фільтри (1)" at 360; in (c) the panel is open with the message at the field, and the status line says it; after returning the panel is closed; the failure message and "Спробувати ще раз" are in sight with the panel closed

**AC-06** (P1) "Overdue by N days" ← D-03, D-08, SLA-01

- Given "Звернення" and "Нерозподілені", with waiting and in-progress complaints whose deadline is, at the time of reading: 1 minute ahead; 1 minute, 23 h 59 min, 24 h, 48 h, 5, 11, 21 and 22 days past
- When the list is read in `uk` and in `en`, on a computer and a phone, with the computer's time zone set to one other than the city's
- Then the first has no such words; the others say, beside the unchanged deadline: "менше ніж на день" twice, then "на 1 день", "на 2 дні", "на 5 днів", "на 11 днів", "на 21 день", "на 22 дні" after "Прострочено"; in `en` "Overdue by less than a day", "Overdue by 1 day", "Overdue by N days"

**AC-07** (P2) Where and when lateness is said ← D-03, D-09, D-10, SLA-02, SLA-04

- Given complaints 3 days past the deadline: resolved, rejected, waiting without priority, in progress with priority, waiting for moderation; and one 23 hours past
- When the lists and each complaint page are opened; the list is left open while 2 hours pass; then "Refresh" is pressed
- Then the resolved and rejected ones have no lateness words; the waiting one without priority has them without "Пріоритет", the priority one has both; the waiting list shows none; no complaint page shows them and each page reads as at `05320a5`; the 23-hour one says "менше ніж на день" until "Refresh", then "на 1 день"

**AC-08** (P3) Help ← DOC-02, DOC-03

- Given `docs/help`, `uk` and `en`
- When the three complaint articles of `spec.md` 5 are read
- Then they say which filters are in sight and which are behind "Фільтри" on a computer and on a phone, what the number on the button means and what "Прострочено на N днів" means, and they match the screens

**AC-NFR-01** (P1) Keyboard and screen reader ← NFR-03, D-11, D-12

- Given PA, in `uk` and `en`, at 1280 × 800 and 360 × 640, with the lists filled and 60 complaints on "Звернення"
- When PA uses only the keyboard, and what a screen reader is given (names, roles, states) is read (real speech is heard by a person in 9e-2): filters, the button, "Refresh", the entries, "Show more"
- Then a computer list is read as a table with column headers per cell and the number as the row's header, a phone list as a list; each entry has one link, "Звернення №…"; Tab goes in the order seen; the button is read as opened or closed, with its number; fields of a closed panel are not reached; after "Show more" the first new complaint's link has the focus; counts and messages are announced once, as today; an automated WCAG 2.2 AA check reports no violation

**AC-NFR-02** (P2) Widths, long texts, colours and width changes ← NFR-01, NFR-02, NFR-03, D-04

- Given PA and PL; category, object, district and unit names of 100 characters without spaces; the panel closed and open
- When the lists are shown at 320, 360, 768, 1023, 1024 and 1280 px, at 200% zoom of a 1280 px window, at 1280 × 400 and 360 × 400, with larger text spacing (line height 1.5, paragraph 2, letters 0.12, words 0.16), in forced colours dark and light; and the window is turned 1280 → 1023 → 1024 with the focus in turn on a complaint link, on "Категорія", on a half-typed "Подано з" and on "Фільтри"
- Then the page never scrolls sideways, nothing is cut off or covered and every control is reachable with a visible focus frame; text has contrast 4.5:1, edges of buttons and fields, icons and the focus frame 3:1 (cards and the lines between rows keep the pale decorative edge); in forced colours rows or cards stay separated; after each turn there is one table or one list, the loaded entries and typed date stay, the focus is on the same complaint or control (the panel opens if needed) and never on the page body

**AC-NFR-03** (P2) Checks, weight and nothing else changed ← NFR-02, NFR-03, NFR-05

- Given the story checks of the three applications (Chromium), the list stories also in WebKit, and the browser journeys (Chromium and WebKit), all run locally
- When they run, and then with a fault seeded one at a time on the table at 1024 px: a cell content wider than its cell, a link covered, a text of too low contrast
- Then all pass without the faults and each fault makes a check fail; no check is loosened and no story opts out; the portal's compressed code and styles grow by at most 10 kB with no new dependency and nothing loaded from another site; the admin panel and the residents' site are as at `05320a5`
