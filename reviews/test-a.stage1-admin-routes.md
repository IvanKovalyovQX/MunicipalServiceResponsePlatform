# Tester A: stage1-admin-routes, round 1

## 1. Environment

- Disposable copy: admin panel http://localhost:8375, control page http://localhost:8390. No version or commit is shown in the UI. 2026-12-26.
- Roles: guest, R1, EX-W, CTRL-A, PA-A, PL (API through the control page; panel sign-in for PL, EX-W, CTRL-A, PA-A).
- City A was reset before each criterion and after the run.
- Evidence screenshots: `reviews/acceptance-state/stage1-admin-routes/a-*.png`.

## 2. Results

| AC | Result | Evidence |
|---|---|---|
| AC-01 (P1) | PASS | Guest and R1: 401 `UNAUTHENTICATED`; EX-W, CTRL-A, PA-A: 403 `FORBIDDEN`, on both reads and the `PUT`; PL: 200 on all three (`PUT` with U as `unitId`). PL without `x-msrp-csrf` and with V: 403 `CSRF_REJECTED`. PL `GET /cities/{A}/routing-rules`: 404. The table fingerprint was the same before and after. EX-W, CTRL-A, PA-A on `/cities/{A}/routes` see "Немає доступу" (`a-ac01-*.png`). Signed-out PL was sent to sign-in with `returnTo` and landed on the routes page |
| AC-02 (P2), UI parts | PASS | Link "Routes" from categories, marked current; reload stays; both notes equal 4.4 in `uk` and `en`; "Missing routes: 0"; five categories in order with main department; East, West in name order of each language, no marks; filter gives "There are no missing routes."; filter off after leaving and returning; links to Departments and Categories of the same city; unknown city: "Такого міста немає." and "Усі міста"; with `catalog-service` stopped: error and "Спробувати ще раз", which shows the page after the start (`a-ac02-en.png`, `a-ac02-stopped.png`). `limit=2` paging: automated, not checked |
| AC-08 (P1) | PASS | Dialog offers "No unit" and six departments; option values are the West units (G's checked in a later run). API: East unit of Repair, City B unit, random UUID, `"abc"`: 400 `unitId` `INVALID`; no `unitId`: `unitId` `REQUIRED`; no `seenUnitId`: `seenUnitId` `REQUIRED`; City B district, unknown category: 404; fingerprint unchanged. G deleted in a second tab, then "Save": "Цей підрозділ уже не можна обрати. Оберіть інший." at the field, focus on it, list unchosen, G gone, nothing stored; a second "Save" gives "Заповніть це поле.". After the direct database change the row shows "Ремонтна служба, Східний район (інший район)" and the dialog offers West units only, nothing chosen (`a-ac08-*.png`) |
| AC-10 (P2), UI parts | PASS | B opened West, A set Repair, B saved Electrical: 409 message equal to 4.4 in `uk` and `en`, focus on the heading, message in the window, route stays Repair (`a-ac10-409.png`). East save after a rename by A succeeds. Save after a main department change that moved the route: the same 409 message. Category disabled and deleted by A, B saves: "Цієї категорії вже немає." and, in a second run, "This category no longer exists." (the 404 status itself was not captured) (`a-ac10-gone.png`). The simultaneous calls: automated, not checked |
| AC-NFR-01 (P2), UI parts | PASS, except the parts in section 5 | 360 x 640, four districts (one long name), 80-character category name, `uk` and `en`: no horizontal scroll on page or dialogs; buttons named "Change: {category}, {district}"; marks are text ("Missing route", "Hidden district", "Not the main department"); texts seen equal 4.4 (notes, count, filter, dialog, warning, Saved, Saved was missing, Removed, refused unit, 409, category form text, department deletion refusal). Warning is in a `status` region. After save and removal the focus is on the heading and the message is in the window; after Escape or Cancel on the opening button; after a refused unit on the field; after a general error on "Save", inside the window with the warning also shown (`a-nfr-uk-general-error.png`, y 579 to 623 of 640; `en` 569 to 613) (`a-nfr-*.png`) |

Keyboard limitation: links, buttons, the checkbox and the dialog controls were reached and activated with Tab, Enter, Space and Escape. The unit list is a native `select`; headless Chromium on macOS did not change its value on arrow keys, so the value was set by automation after the list had focus.

## 3. Defects

No blocker, major or minor defects.

Observation, not counted (seen once): with a route dialog open in one tab, the category was renamed in another; the "Route saved" message after "Save" named the category by its old name, while the list below showed the new one. The route itself was saved correctly.

## 4. SPEC-ISSUEs

None.

## 5. NOT RUN / NOT UI-CHECKABLE

| Item | Result | Reason |
|---|---|---|
| AC-NFR-01: help files (`routes.md`, `categories.md`, `departments.md`, `uk` and `en`) | NOT UI-CHECKABLE | The panel shows no help, and the black-box hook blocks reading `docs/help` (one read attempt was refused). Needs automated or reviewer evidence |
| AC-NFR-01: "This city has no districts." | NOT UI-CHECKABLE | No city without districts can be produced in this copy; stories cover it |
| AC-NFR-01: no axe violation in new stories | NOT RUN | Automated, excluded by the task |
| AC-02 `limit=2` paging; AC-10 simultaneous changes | NOT RUN | Automated, excluded by the task |
| AC-11 | NOT RUN | Automated, not assigned |

## 6. Exploratory charters

- Charter 3 (two admins, unsaved choices): run for routes. With B's dialog open, A changed the same route; B's tab then got `focus`, `visibilitychange` and `online` events (dispatched by script) and reread the lists. B saving the untouched choice, the same unit as A, and "No unit" each sent the `seenUnitId` from the moment of opening and got 409; nothing was silently overwritten. Not run: an open department deletion dialog or category form left unsaved across a change.
- Charter 4 (phone, many districts, long names): partly, within AC-NFR-01 (four districts, one long district name, 80-character category name, both languages). No wrong-row save or lost place seen. Not run: several look-alike category names, more than four districts.

## 7. Verdict

**ACCEPTED**. Blockers: 0. Majors: 0. The help files still need evidence from outside this black-box run.
