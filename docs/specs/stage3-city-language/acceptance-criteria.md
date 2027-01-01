# Acceptance criteria: stage3-city-language (slice 12a-3)

Locked once the human approves. Priority: P1 blocks release, P2, P3. "D-", "O-", "G-" and section numbers refer to `spec.md` and `risk.md`. Every criterion is proven by unit, contract, API or Storybook tests; no integration test, browser journey, look or speed run.

## What replaces earlier criteria

- `stage3-cities` AC-02: the admin read also gives `defaultLanguage`, and the list shows it in a column (O-9).
- `stage3-cities` AC-09: `old_value` and `new_value` are `{name, timezone, enabled, defaultLanguage}`. Its spec O-4 (no `defaultLanguage`) ends here.
- `stage1-look-map`, the criterion on the states of the map: with no published city "today's message" is the new text of spec 4.7, as the heading of the page.
- `stage1-sign-in` spec DF-25 ("interface language at registration"): an automatic language is not sent (O-1). Its criteria stay valid.

Everything else of them stays valid.

## Test conditions

**Alpha** is a city with default `uk`, **Beta** a city with default `en`, both in the public list, given by mocked answers. "No choice" means `localStorage` has no `msrp.locale`. "Loads" means the application starts anew. For API tests, **City A** is a city made by the test (`ownCity()`); seeded cities are only read.

## Criteria

**AC-01** (P1) ← ADM-01, NFR-01, D-01, O-3, O-4, G-3
- Given no choice, Alpha and Beta, and a public complaint of Beta
- When a person loads `/`, which leads to Beta; a district, a street and an object of Beta; the complaint's address; goes to Alpha and back to Beta; goes to an unknown city, "Sign in", "My complaints"; and loads `/sign-in` anew
- Then the map pages and the complaint page of Beta are in English and Alpha in Ukrainian, each by the city of that page; the pages with no city keep the language last shown; the newly loaded sign-in page is Ukrainian.
- Observed by: Storybook.

**AC-02** (P1) ← NFR-01, NOT-08, D-01, O-2, G-1, G-10
- Given no choice, and a signed-in resident whose account language is `uk`, on Beta
- When the page has switched to English; the resident clicks the shown "EN"; in another run clicks "УК" while on Beta, then loads Beta again; a choice is stored by another tab before the city list arrives; and the stored value is `de`
- Then the automatic switch writes no `msrp.locale` and calls no `PATCH /me`; each click writes `msrp.locale` and calls `PATCH /me` with that language, the click on the shown one too; with a stored `uk` or `en` every city and the complaint page show that language, also the one stored meanwhile; `de` counts as no choice and Beta is English. The switches of the staff portal and the panel still save the choice.
- Observed by: unit (`packages/i18n`); Storybook.

**AC-03** (P1) ← NOT-08, AUTH-01, D-01, O-1, G-2
- Given Beta shown in English with no choice; then with a stored `en`; then with a stored `uk`
- When the person goes to registration and submits it, and uses Google sign-in
- Then registration and the Google address carry `locale` `uk` with no choice, `en` with the stored `en` and `uk` with the stored `uk`; the registration page itself stays in the language shown.
- Observed by: Storybook; unit.

**AC-04** (P2) ← NFR-01, NFR-03, D-01, O-5, O-6, G-4
- Given no choice, and the map of a district of Beta whose districts arrive before the city list
- When the person types in the search field and keeps the focus there; the list arrives; later the list is read again and now says Beta's default is `uk`; and, in another run, the list is still loading or has failed
- Then before the list the page is Ukrainian and stays so while it loads or after it fails; on arrival texts, names, map button labels, document title, the pressed switch and `<html lang>` are all English, the typed text and the focus stay; the second read switches nothing, also after going to Alpha and back; after loading anew, Beta is Ukrainian.
- Observed by: Storybook; unit.

**AC-05** (P2) ← ADM-01, D-02, O-7, G-9
- Given the public city list in each state, in `uk` and `en`
- When `/`, `/cities/{id}` and a district address are opened: while loading; after a failed read; with an empty list, also with `?object=` in the address; and with other cities but not this one; the districts of a district address have not arrived in any of these (when they have, AC-04 applies)
- Then loading shows the loading state and a failure the error with "Try again", neither saying that there is no city or no page; the empty list shows "Зараз немає жодного міста, відкритого для звернень." / "No city is open for complaints at the moment." as the page's `h1` on all three addresses, with no object window; with other cities the city address says "This page does not exist." as before. "This city has no published map yet." appears nowhere.
- Observed by: Storybook.

**AC-06** (P2) ← ADM-01, ROLE-02, S3-3, G-7
- Given the seeded cities, City A, a guest and a platform admin
- When the public city list, the admin list and `GET /internal/cities` are read
- Then each city of the public list and of the admin list has `defaultLanguage`, `uk` for the seeded cities and for City A, which was inserted without it; the internal list has no such field; who may read and change the admin routes is as before.
- Observed by: API; contract (`citizen-web` and `admin-panel` to `api-gateway`, gateway to `geo-service`); unit (public mapping of `en`).

**AC-07** (P2) ← ADM-01, ADM-10, D-03, O-8, G-5, G-6
- Given City A with `version` v and default `uk`
- When a platform admin changes only the language to `en`; sends the same again with the new version; sends a change without `defaultLanguage` that disables it, and one that enables it; sends `de`, `UK`, empty and `null`; and sends a stale version
- Then the first is 200 with `en`, version v+1, the public list gives `en`, and there is exactly one log row, action `updated`, whose `old_value` has `uk` and `new_value` `en`; the same again saves and logs nothing; disable and enable keep `en` and their rows hold it; the four wrong values get 400 `VALIDATION_FAILED` with `defaultLanguage` `INVALID`; the stale one 409 `VERSION_CONFLICT`; none of the refused saves anything.
- Observed by: API (rows read by the test); unit (request reader, change rule).

**AC-08** (P2) ← ADM-01, D-03, O-9, O-10, G-6
- Given the panel in `uk` and `en` with Alpha and Beta
- When the list is read; "Edit" of Beta is opened; only the language is changed and saved; the zone is changed too and confirmed; and "Disable" and "Enable" are used
- Then the list shows "Українська" / "English" per city; the dialog has the select "Основна мова" / "Default language" with its hint and the present value chosen; a changed language is saved with no confirmation and `admin.saved` is shown; every request, after the zone confirmation, disable and enable too, carries the city's language; a 409 `VERSION_CONFLICT` or a 503 behaves as for the names.
- Observed by: Storybook.

**AC-09** (P1) ← ADM-01, NFR-07, D-01, G-8, G-11
- Given the migrations of `geo-service`, the import statement and the backup rule
- When the new migration, its journal entry, an insert without the column and an import of a known city are checked
- Then `0003` only adds `default_language text NOT NULL DEFAULT 'uk'` limited to `uk` and `en`, later in the journal than `0002`; the import inserts without naming the column and on a known city sets only the boundary, so an edited language stays; the triggers that the backup proof demands are the same as before. The API tests run on a migrated database, where City A gets `uk`.
- Observed by: unit (text of the migration, journal, import statement, trigger rule); API. Upgrading a filled database is not proven (spec 7.2).

**AC-10** (P3) ← DOC-03, DOC-05, G-11
- Given the help article "First steps in the admin panel" in `uk` and `en`
- When the help files are read
- Then both have the bullet and the paragraph of spec 4.7; the article list of every role is unchanged.
- Observed by: unit (help checks).

## Non-functional

**AC-NFR-01** (P2) ← NFR-02, NFR-03
- Given the list of cities and the edit dialog of the panel, the map pages of Beta before the automatic switch (`uk`) and after it (`en`) and with each stored choice, and the empty state in `uk` and `en`
- When they are shown at 360 px and 1280 px, checked for accessibility and used with the keyboard only
- Then the accessibility check of Storybook reports no violation, without an opt-out; nothing needs sideways scrolling; `<html lang>` equals the language shown, also after an automatic switch; the select has its label and hint and works by keyboard; the empty state has an `h1` that takes the focus after a move inside the application.
- Observed by: Storybook.
