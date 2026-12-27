# Tester A report: stage1-help-admin (slice 8c-2), round 1

## 1. Environment
- Disposable copy: admin panel http://localhost:8375, staff portal http://localhost:8374, control page http://localhost:8390 (replace 5175 / 5174 of the criteria). No version or commit is shown in the UI.
- Role: PL (root@example.test) only; the given criteria need no other role.
- Headless browser. Widths: default desktop; 360 x 740 for AC-NFR-01.

## 2. Results
| AC | Result | Evidence |
|---|---|---|
| AC-01 (P1) | PASS | In uk and en the header had "Довідка" / "Help" on the cities list, the five Test City pages and the unknown city page. From departments it opened `/help` in the same tab with that heading, search field, hint and the ten links with the exact titles in the stated order. `aria-current="page"` on `/help`, none on an article. The portal `/help` of PL listed the same ten in the same order in both languages. `ac01-help-UK.png`, `ac01-help-EN.png` |
| AC-02 (P1) | PASS | categories, settings, platform-admin-setup opened at `/help/{slug}`; switching to en on settings and reloading kept the article; "All help articles" led to `/help`; categories, then related "Managing where complaints go", gave `/help/routes` in the panel. `complaints-executor` and `no-such-article` (also `complaints-resident`, `Bad_Slug`) showed the "not found" heading, text and link to `/help` in both languages. All ten articles in both languages had one `h1`, no Markdown signs or front matter, and the same text and counts of headings, lists, tables, code blocks and bold words as the portal rendering. "Whole text" was judged against the portal; `docs/help` sources are not readable for a black-box tester. `ac02-*.png` |
| AC-04 (P1) | PASS (UI part) | In uk and en each of the five pages had exactly one "Довідка: {title} (відкриється в новій вкладці)" / "Help: {title} (opens in a new tab)" with the title of 4.3; it opened the article in a new tab and the first tab stayed put. Settings: term changed 14 to 15 (not saved); after the page link the first tab still showed 15; the header link left in the same tab with no dialog; after Back the field showed 14. No such link on the cities list, the unknown city page or the help pages. `ac04-settings-uk.png`, `ac04-settings-en.png` |
| AC-05 (P2) | PASS | Typed key by key. `набір тексту`: "Знайдено статей: 1", first steps only. `zzz`: "nothing found" text, no list. In en, field cleared (all ten back); `typing in a form`: "Articles found: 1", first steps only; `panel`: "Articles found: 7", first "First steps in the admin panel"; opening it gave `/help/panel-first-steps` in the panel. `ac05-*.png` |
| AC-NFR-01 (P2) | PASS (hand-checkable part) | 360 px, uk and en, keyboard: header link, `/help`, search with results (uk `панел`, en `panel`) and without, panel-first-steps, settings, platform-admin-setup, "not found", city page help link. Page `scrollWidth` 360 everywhere checked. Settings tables and setup commands scrolled with arrow keys inside focusable groups named "Таблиця: …" / "Table: …" and "Команда: …" / "Command: …". Visible focus outline; after same-tab links the focus was on the new `h1`. Interface texts were in the chosen language. Result count and "nothing found" are in a `role="status"` region. `nfr-*.png` |

Screenshots are in `reviews/acceptance-state/stage1-help-admin/`.

## 3. Defects
None. No console errors or warnings were seen in the final console checks of the active tab.

## 4. SPEC-ISSUEs
None.

## 5. Not run / not covered
- AC-04, "by automated tests" part (link while loading, on load error, with an empty list): recorded elsewhere.
- AC-NFR-01, "by automated tests" part (axe A/AA on the stories): recorded elsewhere.
- Screen reader speech: not listened to; the announcement was checked only through the live region (`role="status"`).
- AC-03, AC-06, AC-07, AC-08: not assigned to this tester.

## State left behind
Account language set back to uk in panel and portal. Nothing was saved in the catalog (the settings value 15 was typed only), so RESET was not used.

## Verdict
**ACCEPTED** - 0 blockers, 0 majors, 0 minors.
