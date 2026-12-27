# Tester B: stage1-help-admin (slice 8c-2), round 1

**Verdict: ACCEPTED.** 0 blockers, 0 majors, 0 defects.

## 1. Environment

Disposable copy of the tester: admin panel `http://localhost:8575`, staff portal `:8574`, residents `:8573`, control page `:8590`. Base `8dd30b4` with the uncommitted slice. Headless Chromium, one browser context per person, 1280x900. No suites were run and no product file was changed. City data was reset from the control page during and after the run; account languages were set back to `uk`.

## 2. Validation

| Workflow | Role | Completed | Evidence |
|---|---|---|---|
| "First steps" followed literally, `uk` | PL, EX-W | Yes, all steps in order | Sign-in from `/help/panel-first-steps` returned to it. Added "Служба озеленення" (units in both districts), gave the West unit to EX-W in portal "Працівники" > "Змінити роль", made it the main department of "Благоустрій"; routes followed, "Відсутні маршрути: 0"; settings and reasons opened. Resident complaint 100002 reached EX-W with unit "Служба озеленення, Західний район" |
| Same, `en`, new profile | PL, EX-E | Yes | Wrong password gave "Wrong email or password."; recovery code sign-in worked. Added "Snow service", gave it to EX-E, made it the main department of "Road surfacing", 0 missing routes. Complaint 100003 reached EX-E with "Snow service, East District" |
| Remove a route | PL | Yes | "No unit" on the route shows "Маршрут відсутній" / "Missing route", counter 1. `b-routes-missing-uk.png` |
| Names in bold | PL | All on screen | Email, password, sign-in, code, recovery code, forgot password (leads to the portal), Cities, the five section names, All cities, Missing route, Save, Help, Sign out. "Two-step verification is needed" was not produced (AC-06 does not require it) |
| Read `complaints-view`, `staff-management`, `staff-access` beside the panel | PL | Yes | No instruction sends a panel reader to a page that is not there: each starting point names the portal or is about portal access. See O-2 |
| Help with an ended session, sign-out in another tab, page link without a session | G, PL | Yes | See AC-03. Page help link of `settings` with cookies cleared: the new tab shows sign-in, then the `settings` article. A city page signed out from another tab goes to sign-in with its own return address. Back after "Вийти" on an article shows sign-in |

## 3. Impact regression

| Workflow | Result |
|---|---|
| Panel `settings`: save (14 to 21 and back), reload, invalid value 0 | PASS: success message, value kept, "Введіть ціле число від 1 до 365." |
| Panel dialogs on categories, departments, routes, rejection reasons: open, Escape | PASS: each closes and focus returns to the button |
| Panel category change and route removal | PASS |
| Portal Help, PL | PASS: the ten articles in the order of AC-01; search "панел" gives 7, first steps first; `staff-management` opens |
| Portal Help, EX | PASS: two articles, no first steps in list or search; `staff-access` opens |
| Portal role and unit change, executor complaint list | PASS |

## 4. Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-03 | PASS (UI part) | G: `/help?x=1` led to `/help`, `/help/settings` and `/help/staff-access` to their articles after sign-in; `returnTo=/help/../2fa` ended on the cities list; sign-out in another tab sent the article tab to sign-in with no article. PA, EX (and CT): "Немає доступу" on `/help`, `/help/categories`, `/help/staff-access` and other help addresses, no article text, no "Довідка" link. No link on sign-in and code pages. `b-noaccess.png`. "By automated tests" part: recorded elsewhere |
| AC-06 | PASS | `uk` and `en`, panel and portal: all 29 text blocks in order, one `h1`, six related articles in the listed order; both article files are byte-equal to spec 5.6; steps and bold names as above; EX gets "Статтю не знайдено" |
| AC-07 | PASS | G on portal `staff-access`, `uk` and `en`: the whole text in file order, the new paragraph directly after the warning and 12-hour paragraph; `git diff` shows only that line added. PL in the panel: the four places of 5.8 read as "New" in both languages (rendered text equals the files, the diff equals the table of 5.8). `b-staff-access-uk.png`, `b-staff-access-en.png` |

Touched in passing: help link of the `settings` page (AC-04): no problem seen.

## 5. Defects

None.

## 6. SPEC-ISSUEs and usability observations (not defects)

No SPEC-ISSUE.

- **O-1 (minor, text of 5.6).** Step 2 of "Set up a city" says to give executors the units but not where in the portal. The control is "Staff" > "Change role", which a new administrator may not guess from the word "role". The related articles of `panel-first-steps` do not include `staff-management`, which describes that page.
- **O-2 (minor).** `complaints-view` in the panel begins "You can see complaints and their history" and names the portal only under "The list". The reader is told in time, but the first lines could be read as being about the panel.

## 7. NOT RUN

- The "by automated tests" part of AC-03: recorded elsewhere.
- AC-01, AC-02, AC-04, AC-05, AC-NFR-01: assigned to the other tester. AC-08: build check of the developer.
- The "Two-step verification is needed" screen, the five-minute session warning and real 30-minute and 12-hour expiry (an ended session was simulated by clearing cookies and by signing out).
- 360 px, keyboard-only and axe checks.

Note: the throwaway script `reviews/acceptance-state/stage1-help-admin/b-check.js` could not be removed (the guard blocks `rm`); it can be deleted.
