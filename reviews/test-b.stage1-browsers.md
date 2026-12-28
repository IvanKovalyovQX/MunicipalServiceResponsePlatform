# Test B: stage1-browsers

**Current verdict (round 2): ACCEPTED.** D-1 is fixed. 0 blockers, 0 majors. Details in "Round 2" at the end.

## Round 1

**Verdict: REJECTED.** 0 blockers, 1 major (D-1), 2 minors. D-1 is in product code that this slice does not change; it was found by charter 2. All nine main journeys could be finished.

## 1. Environment

- Date 2026-12-28, about 15 minutes; commit `e6ca867` with the uncommitted work of the slice.
- Held https stack (ports 5373, 5374, 5375, 5379), headless WebKit of Playwright through the kit; headless Chromium only to compare selects and the date field.
- No test suites run, no code changed, stack left running, own processes ended. Test data (accounts, complaints) stays in the test stack; the category I added was deleted by the journey.

## 2. Validation: the nine journeys in `uk`, 1280 and 360 px

| Journey | Role | Completed (1280 / 360) | Notes (screenshots `tb/w<width>-j<N>-*.png`) |
| --- | --- | --- | --- |
| J-1 register, confirm, land on district | resident | yes / yes | Empty and wrong values, wrong password on confirm, recovery: messages clear; token left the address bar |
| J-2 password and Google | resident | yes (Google) / yes | Back from the stand-in works; delete-account dialog opens and Escape closes it. Password sign-in was walked inside J-1, J-4, J-5 |
| J-3 map and object window | guest | yes / yes | City and district map drawn, search, window, Escape, click on the map reopens the object |
| J-4 submit with photo and video | resident | yes / yes | Back asks and keeps the text; file chooser opens on click (multiple); long file name wraps; own page shows photo and video preview, video plays |
| J-5 own and followed rejected | resident | yes / yes | Follower does not see the author's comment; after unsubscribe the page is gone |
| J-6 access request to portal | staff | yes / yes | Selects, checkboxes, approve, reject dialog, password, QR, 10 recovery codes, profile |
| J-7 queue to evidence | executor, guest | yes / yes | Map with highlight, transfer and reject forms, photo and video evidence, confirm dialog, public gallery; video plays in the portal. Date fields: see D-1. At 360 the card part was walked by `tb/tb-date.mts` |
| J-8 hide, reopen, resolve | portal admin, author, executor | yes / yes | Hidden evidence and its comment not shown to a guest |
| J-9 categories | platform admin | yes / yes | Add, disable, "too soon" alert, delete, routes page, sign out; address stays protected |

Layout: no sideways overflow and no clipped text found by the automatic check on any captured screen, none seen by eye. Focus was visible on headings, fields, dialogs and checkboxes where captured.

## 3. Charter 1: network and console

| Check | Result | Evidence |
| --- | --- | --- |
| `http:` requests from https pages | Only the expected full-page visit to the Google stand-in (`localhost:4099`) | `tb/log-*.txt`, lines `HTTP-FROM-HTTPS` |
| Blocked or failed requests | None besides `cancelled` ones on navigation and reload | 0 `REQFAILED` lines without `cancelled` |
| Origins used | The three https applications, `https://localhost:5379`, `blob:`, the stand-in | totals at the end of each log |
| Page errors | None | no `PAGEERROR` line |
| Console errors | Only resource messages for expected answers: 401 (guest "who am I", wrong password, wrong 2FA code), 404 (rejected complaint), 400 (empty category form), 409 (delete too soon) | `tb/log-*.txt` |

## 4. AC cross-check

| AC | Result | Evidence |
| --- | --- | --- |
| AC-02 | NOT RUN (the command was not run by me). By hand: photo of J-4 and evidence of J-7 load from storage, map drawn, sign-in of all roles works over https | section 2 |
| AC-06, cookies | PASS for `__Host-msrp_resident` (password and Google) and `__Host-msrp_staff` (portal and admin): Secure, HttpOnly, SameSite=Lax, Path=/. The other two short-lived cookies were not observed | `COOKIES` lines in logs |
| AC-06, ports | PASS: listening on 127.0.0.1 and ::1 only; 5373, 5374, 5375, 5379 refuse the network address of the computer | `lsof`, `curl` (connect error 7) |
| AC-06, keys | PASS: no `*.pem`, `*.key`, `*.crt` outside node_modules, tracked or ignored | `find`, `git ls-files` |
| AC-06, rest (directory gone, proxy stopped, trust settings) | NOT RUN: the stack is held; trust settings not inspected | |

## 5. Defects

### D-1 (major): a date typed into the queue filter is not accepted

- Workflow: staff portal, queue, filters "Подано з" / "Подано по" (PRT-01).
- Steps: sign in as an executor, open `/complaints`, click the day part of "Подано по", type 31, 12, 2026.
- Expected: the list is filtered up to 31.12.2026.
- Actual, WebKit: the field ends as `31/12/0006`, the address gets `to=0006-12-31`, the list disappears and the page says "Фільтри в адресі неправильні." (2 of 2 attempts). The same in "Подано з" gives `from=0006-12-28`. A plain date field in the same engine takes the same keys correctly (`2026-12-28`).
- Actual, Chromium: day and month are wiped, the field ends as `dd.mm.0026`, the value stays empty, so no filter is applied. A plain field gives `2026-12-31`. So this is not a WebKit-only fault.
- Likely cause (not proved): `filter-panel.tsx` holds the field controlled by the address; the first year digit already makes a full date (`0002-...`), the field is rewritten and the typed segments are lost.
- Why no test sees it: the journeys and my first pass set the value with `fill`.
- Evidence: `tb/date-to-webkit-1.png`, `tb/date-to-chromium-straight.png`, `tb/tb-date2.mts`, `tb/tb-date3.mts`, `tb/tb-date5.mts`.
- Limits: headless engines; the calendar popup was not tried; real Safari not tried.
- Route: by spec 4.6 a major in one application with no contract change may be repaired in this slice; the product change itself is older than the slice.

### m-1 (minor): select lists are 23 px high in WebKit

- All select fields measured (queue filters, access request; the same look on transfer, reject, review and category forms) are 23 px high, at 360 and 1280 px. In Chromium they are 44 px, like the text fields beside them.
- They work, but look out of place and are a small touch target (under the 24 px of WCAG 2.5.8; its spacing exception may apply).
- Evidence: `tb/cmp-webkit-360-queue.png` against `tb/cmp-chromium-360-queue.png`, `tb/tb-sel.mts`. The fix would probably be in `packages/ui`: ask first (spec 4.6).

### m-2 (minor, usability): field errors stay after the value is corrected

- "Заповніть це поле" / "Оберіть службу" remain under filled fields until the next submit (`tb/w1280-j6-3-filled.png`, `tb/w1280-j9-4-dialog-filled.png`). Not compared with Chromium; sending with correct values works.

## 6. Observations and SPEC-ISSUE

- No SPEC-ISSUE.
- An empty date field in WebKit shows today's date in pale text (`tb/w1280-j7-2-filters.png`). This is how the engine draws it; a user may take it for a chosen date.

## 7. Not covered

- `pnpm test:webkit`, `pnpm test:storybook` and every other suite (not mine to run); AC-03, AC-04, AC-05, AC-07, AC-08.
- English; 320 px; a keyboard-only walk; the opened list of a select and the calendar popup (headless engine does not show them).
- Screens outside the journeys (staff list, unrouted queue, departments, reasons, settings), apart from one look at the routes page.
- Real Safari, a real phone, Firefox, video sound.
- Run of my walk was not repeated after a failed or interrupted run (charter 3).

## Round 2

Recheck of D-1 only, 2026-12-28, same held stack with `day-field.tsx`. Real key presses, headless WebKit and Chromium, both date fields. Scripts `tb/tb-d1.mts` and `tb/tb-d1b.mts` to `tb-d1e.mts`, screenshots `tb/r2-*.png`.

**Verdict: ACCEPTED.** D-1 is fixed. 0 blockers, 0 majors, 2 new minors for the backlog.

| Case | WebKit | Chromium | What was seen after leaving the field |
| --- | --- | --- | --- |
| Date typed from empty, "з" and "по" | PASS | PASS | Field, address and list agree (also at 360 px) |
| Existing date changed: day, month, year | PASS | PASS | Year retyped as 2025 is kept and applied |
| All segments emptied with the keyboard | PASS | PASS | Filter removed from the address, list unfiltered |
| "з" after "по" | PASS | PASS | "Перша дата не може бути пізнішою за другу." |
| Page opened with dates in the address | PASS | PASS | Fields show them, list filtered |
| "Скинути фільтри" after typing, with the cursor in the field, and in the middle of a year | PASS | PASS | Fields empty and stay empty after leaving |
| Two-digit year, then leave (click or Tab) | see m-3 | see m-3 | Field, address (`0026-...`) agree; recovery with four digits works |
| Enter in the field; reload with the cursor in the field | PASS | PASS (Enter; reload not run) | Date kept |
| Two-digit year, then click a complaint | PASS | PASS | The complaint opens |
| Platform admin: locked without a city, typing after a city is chosen, another city, no city | PASS | PASS | Dates locked without a city and removed on a change of city; also by Shift+Tab to the list |
| Calendar popup | NOT RUN: does not open headless | PASS | Popup opens, today chosen with Enter is applied |

Made worse by the repair: nothing found. While a year is being typed (`0002`, `0020`, `0202`) the address is no longer touched, and the list changes once the year is complete.

### m-3 (minor): a two-digit year shows "filters in the address are wrong"

- Type the year as `26` and leave the field: address `from=0026-12-01`, the list disappears, "Фільтри в адресі неправильні." (`tb/r2-webkit-two-digit.png`). The field shows `0026`, so the cause can be seen; four digits or "Скинути фільтри" recover. The message speaks of the address although the person typed into the field.

### m-4 (minor): a half-deleted or impossible date stays in the field without a filter

- Delete one segment, or type 31.11: the field keeps the other segments, the date filter is removed, the list is unfiltered. In WebKit the deleted segment is filled with pale text of today, so it can be taken for a full date (`tb/r2-webkit-part-deleted.png`). This is how a native date field behaves.

Note, no user path found: `DayField` keeps what was typed until the field is left. A filter changed by a script while the cursor stays in the field (Playwright `selectOption` on the city list without moving the focus) leaves the old date in the field, or puts it back into the address without a city. With a real click or Shift+Tab the field is left first and all is right.

Not covered: real Safari, a real phone and its date wheel, English, browser Back while the cursor is in a date field. No suites run, no code changed, own processes ended, stack left running; test accounts and complaints stay in the test stack.
