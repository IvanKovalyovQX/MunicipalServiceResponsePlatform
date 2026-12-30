# Acceptance criteria: stage1-look-admin-tables (slice 10d-2)

The admin panel: categories, departments and rejection reasons as tables and cards, with state badges. Details and values: `spec.md`; the tables it names are part of the criterion.

- **Computer:** a window 1024 px wide or wider. **Phone:** narrower.
- **The three pages:** "Категорії", "Служби", "Причини відхилення" of a city.
- PL platform administrator; PA portal administrator of "Тестове місто". Language `uk` unless said otherwise.
- **Test data in "Тестове місто":** categories "Стан доріг" (enabled; examples "Яма, тріщина"; "Дорожня служба") and "Графіті" (disabled; same department); departments "Дорожня служба" and "Служба благоустрою" (no categories); reasons "Поза межами міста" (enabled) and "Дублікат" (disabled).
- **Before:** commit `77833be`.
- Checked by unit and Storybook tests in Chromium.
- **Judged by the human, not here:** whether the pages look good and are dense enough; what a real screen reader says.

**AC-01** (P1) Categories as a table ← ADM-06, ADM-07, D-03, D-05, D-06, D-07, D-08, D-10

- Given PL and the two categories, at 1280 × 800 and 1024 × 768, in `uk` and `en`
- When "Категорії" is opened and PL presses a row beside its buttons
- Then under "Add category" stands one table named "Категорії" with the columns of `spec.md` 4.2 and the categories in the order as before; "Стан доріг" shows its examples, "Дорожня служба", a green "Увімкнена" badge with a tick and the buttons "Редагувати", "Вимкнути"; "Графіті" shows a neutral "Вимкнена" badge with a cross and "Редагувати", "Увімкнути", "Видалити"; all buttons are in sight; no name is a link and the press on the row does nothing

**AC-02** (P2) Departments and reasons as tables ← ADM-06, ADM-08, D-03, D-05, D-07, D-10, D-12

- Given PL and the departments and reasons of the test data, at 1280 × 800 and 1024 × 768, in `uk` and `en`
- When "Служби" and "Причини відхилення" are opened
- Then each has one table with the name and columns of `spec.md` 4.2, entries in the order as before; "Дорожня служба" lists "Стан доріг" and "Графіті (вимкнена)", "Служба благоустрою" says "Немає категорій", both with "Редагувати", "Видалити" and no badge; "Поза межами міста" has a green "Увімкнена" badge and "Редагувати", "Вимкнути"; "Дублікат" a neutral "Вимкнена" badge and "Редагувати", "Увімкнути"; the two notes of the reasons page stand above "Add" as before

**AC-03** (P2) Cards on a phone ← NFR-02, D-03, D-05, D-06, D-07

- Given PL and the test data, at 360 × 640 and 1023 × 768, in `uk` and `en`
- When the three pages are opened
- Then there is no table or column header; each entry is one card in a list with the same name as the table, in the same order, with its name as a heading, every fact of AC-01 and AC-02 with its label as before, the same badges and all its buttons in sight; nothing scrolls sideways

**AC-04** (P2) States ← ADM-06, ADM-08, ROLE-02, D-08

- Given PL, and PA, at 360 × 640 and 1280 × 800
- When each of the three pages is loading; its reading fails and "Спробувати ще раз" is pressed; the city has no entries; the city does not exist; the cities are loading or have failed; and PA opens the panel
- Then the messages, buttons, help link and tabs are as before; in none of these states is there a table, a column header or a card; with no entries "Add" is there, and on reasons the two notes; after a successful retry the table or cards appear as in AC-01 to AC-03

**AC-05** (P1) Every action works as before ← ADM-06, ADM-07, ADM-08, D-03, D-06

- Given PL on the three pages at 1280 × 800 and 360 × 640
- When PL adds, edits, disables, enables and deletes wherever the page offers it, presses "Увімкнути" twice while it is busy, and meets: a refused deletion, the refusal to disable the last enabled reason, a change overtaken by another administrator, an entry that no longer exists, and a failed "Увімкнути"
- Then the same windows open with the same texts, the same requests are sent once, and the same messages appear in the same place; the table or cards show the new data and state; the accessible name of each button is "{дія}: {назва}"; the focus ends where it did before this slice

**AC-06** (P1) Width passes 1024 px with a window or typed text open ← NFR-02, NFR-03, D-09

- Given PL at 1280 × 800, and again at 360 × 640, with each of these in turn: the add or edit window of each page with a name half typed; a confirmation to disable or delete, one showing a refusal; an "Увімкнути" not yet answered; no window and the focus on "Редагувати: Стан доріг", or on "Add"
- When the width passes 1024 px, and then the window is cancelled, closed with Escape or saved
- Then at the change the window, typed text, refusal and messages stay, the focus stays in the window or on the same button of the same entry ("Add" keeps it), and no request is sent; after the window closes or the answer arrives the focus is where `spec.md` 4.6 says: the same button of the same entry, or the heading when the page's rule or a gone button asks for it; it is never lost

**AC-NFR-01** (P1) Keyboard and screen reader ← NFR-03, D-06

- Given PL, in `uk` and `en`, at 1280 × 800 and 360 × 640, on the three pages
- When PL uses only the keyboard, and what a screen reader is given (names, roles, states) is read
- Then on a computer it is a named table with column headers, the entry's name is the header of its row, and only one of table or cards exists; on a phone a named list with a heading per entry; Tab goes through the buttons entry by entry in the order of `spec.md` 4.1, with a whole focus frame, never stopping on a row; badges are read as their word only; an automated WCAG 2.2 AA check reports no violation

**AC-NFR-02** (P2) Widths, long names and colours ← NFR-02, NFR-03

- Given category, department and reason names of 80 characters without spaces, examples of 200 characters without spaces, a disabled category (three buttons), and a department used by 20 categories with such names
- When the three pages are shown at 320, 360, 768, 1023, 1024, 1280 and 1920 px, at 200% zoom of a 1280 px window, with larger text spacing (line height 1.5, paragraph 2, letters 0.12, words 0.16) and in forced colours dark and light
- Then the page never scrolls sideways, long text breaks inside its cell or card, nothing is cut off or covered, every button is reachable, and content is at most 960 px wide; text has contrast 4.5:1, icons, button edges and the focus frame 3:1; in forced colours the table or cards, the lines between rows, the badges and the focus keep a visible edge

**AC-NFR-03** (P2) Weight and everything else unchanged ← NFR-02, NFR-05, D-02, D-10

- Given the unit tests and the Storybook checks of the three applications in Chromium, run locally
- When they run, and the panel is built and compared with `77833be`
- Then all pass with no expected behaviour loosened and no story opting out; the complaint lists of the staff portal look and behave as before; header, tabs, "Маршрути", settings, help and sign-in pages of the panel are unchanged; the only new texts are the four column headers of `spec.md` 4.2, in both languages; compressed JavaScript plus CSS of the panel grows by at most 10 kB, with no new dependency
