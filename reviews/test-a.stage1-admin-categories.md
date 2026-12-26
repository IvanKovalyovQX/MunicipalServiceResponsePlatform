# Tester A: stage1-admin-categories, round 1

**Verdict: REJECTED.** Blockers: 0. Majors: 1 (D-01). Minors: 0.

(Superseded by "Round 2" at the end: D-01 FIXED, verdict ACCEPTED.)

## 1. Environment
- Disposable copy: control page http://localhost:4790, admin panel 4775, staff portal 4774, residents 4773. Version after UPGRADE: "NEW (8a-1)". No commit shown.
- Upgrade note: .env had none of the new variables; ADMIN_PANEL_URL, COMPLAINT_CATALOG_TOKEN, VITE_SERVICE_PORTAL_URL were added; older lines unchanged; ALLOWED_ORIGINS names only 4773 and 4774. Writes from the panel worked.
- Roles used: PL (root@), N (n1@), R1, EX-W, EX-E.

## 2. AC results
| AC | Result | Evidence |
|---|---|---|
| AC-01 (P1) | PASS | Deep link to /cities/1111... led to /sign-in?returnTo=...; wrong password: "Wrong email or password."; password + app code opened City A categories; "Sign out" led to /sign-in; recovery code landed on "/" (Cities); after portal sign-out, "Edit: Repair works" led to sign-in with "Your session has ended, so you need to sign in again."; with 1790 the alertdialog "...the session ends in 30 min." with "Stay signed in" appeared after about 10 s and the button closed it; n1 got "Two-step verification is needed" with a portal link and no key or QR (only request: POST /staff/auth/login), then set up 2FA in the portal (QR, key, recovery codes) |
| AC-03 (P2) | **FAIL** | Passing parts: both cities listed; City A in order with name, examples, department and Enabled/Disabled (Увімкнена/Вимкнена), disabled one included; reload stays; unknown id shows "This city does not exist." + "All cities"; with catalog-service stopped, an error with "Try again". Failing part: after the start, "Try again" shows the list without any main department (D-01) |
| AC-05 (P2) | PASS | Empty English name, 1 char, 81 chars, examples of 201, no department, duplicate "  дорожнє   ПОКРИТТЯ " / "Curbs", edit of Repair works to "road SURFACING": each refused at its field with the 4.4 text ("Fill in this field." for empty), typed values kept, tables and audit log unchanged. Names of 2 and 80 chars and examples of 200 saved; spaced names saved as "A1 spaced name" / "A1 пробіли тут" |
| AC-10 (P2) | PASS | Three tabs. A renamed to "Repairs"/"Ремонт"; B's save and C's "Disable" got 409, dialog closed, "The category has changed in the meantime..." above the list, A's data shown, version 2 with one "updated" row. A deleted the disabled "Z1" while B edited it: B got 404 "This category no longer exists." |
| AC-NFR-01 (P2) | PASS for the UI parts; help article NOT RUN | 360 px, keyboard only: sign-in with recovery code, city choice, add with field errors, edit, disable, delete (too soon, later success), enable. Page and dialog scrollWidth equal the client width, also with an 80-char unbroken name. Dialogs take focus and return it to the opener, or to the screen heading when the opener is gone; focus moves to the first invalid field; errors and results use alert/status; row buttons are named "action: category". The uk and en texts seen equal 4.4 |
| AC-04 (P2) | PASS | East set HIDDEN, "Вуличні меблі" added with Road service: "Category added: Street furniture.", last and enabled. East set ACTIVE; R1's form offered it with "Зламана лавка"; complaint 100001 went to West District / Road service and 100002 to East District / Road service; EX-W saw only 100001 and EX-E only 100002. A district "A1 North" added afterwards got a route to Road service |
| AC-06 (P2) | NOT RUN (partly observed) | Seen on "Street furniture" instead of the criterion's data: both edit hints shown; after rename to "A1 Park benches" and move to Repair service, routes led to Repair service in every district, and the two OPEN complaints kept "Вуличні меблі" and Road service. W2 (closed, reopened) and W3 not checked |
| AC-08 (P2) | NOT RUN (partly observed) | Seen: immediate delete refused with the "10 seconds" text; delete after the wait succeeded ("Category deleted: ..."); a disabled category with OPEN complaints refused with "There are complaints in this category..." and stayed. E/F/G setup, REJECTED and transferred complaints, resident list after deletion not checked |

## 3. Defects
### D-01: "Try again" does not reload the main departments (AC-03, major)
Steps:
1. Sign in as PL.
2. Stop catalog-service.
3. Open or reload /cities/11111111-1111-4111-8111-111111111111. The error "The service is temporarily unavailable. Try again a little later." with "Try again" appears.
4. Start the service and wait until it is up.
5. Press "Try again".

Expected: the list with name, examples, main department and state.

Actual: the "Main department" line is missing on every category and does not come back by itself (checked 8 s later). "Try again" repeats only the categories request; the departments request that failed with 502 is not repeated. A page reload, or opening the Edit dialog, restores the line. Reproduced twice.

Screenshot: reviews/acceptance-state/stage1-admin-categories/ac03-retry.png

## 4. SPEC-ISSUEs
None.

## 5. NOT RUN
- AC-NFR-01, help articles docs/help/{uk,en}/categories.md: this role may not read docs/help.
- AC-NFR-01, stories and axe: automated tests (excluded by the task).
- AC-06, AC-08: remaining parts as listed above; not reached within the scope budget (tester B walks these workflows).
- AC-10 simultaneous POSTs, AC-05 API codes, AC-11: automated tests (excluded by the task).
- AC-02, AC-07, AC-09: not assigned.

## 6. Note on test data
The disposable copy is no longer in its seed state: "Public amenities" deleted, "Road surfacing" disabled, "Repair works" renamed to "Repairs", A1 categories and district "A1 North" added, two complaints created, n1 has 2FA, several PL recovery codes used. East is ACTIVE, all services are started and the warning setting is normal.

## Round 2 (retest of D-01 / AC-03)

**D-01: FIXED. AC-03: PASS. Verdict: ACCEPTED.** Blockers: 0. Majors: 0.

Environment: the round 1 copy with the fix (control page 4790, admin panel 4775), role PL (root@). No commit shown. Data compared with the control page table.

### AC-03: PASS
- "/" listed both cities (Друге тестове місто, Тестове місто).
- City A showed 7 categories in the table's order (positions 2, 3, 4, 5, 7, 8, 9), each with name, examples, main department and state as text, including the disabled "Дорожнє покриття" and "A1 Лавки парку".
- Reload stayed on City A with identical content.
- EN showed the same list in English with "Enabled"/"Disabled"; back to УК the content was identical to the first view.
- /cities/00000000-0000-4000-8000-000000000000 showed "Такого міста немає." and "Усі міста"; the link led to "/".
- With catalog-service stopped, the error "Сервіс тимчасово недоступний. Спробуйте трохи пізніше." with "Спробувати ще раз" appeared; after the start, the button showed the list.

### D-01: FIXED
- Reload while stopped, start, "Try again" once: 7 of 7 categories with their main department. Both the categories and departments requests were repeated and returned 200. No page reload.
- Reload while stopped, "Try again" while still stopped (the error stayed; 502 responses), start, "Try again": 7 of 7 with their main department, both requests 200, no page reload.

### Regression on the same page: PASS
- "Edit" and "Add category" offered five departments (Служба благоустрою, Сантехнічна служба, Електрослужба, Дорожня служба, Ремонтна служба); Edit had the current one selected.
- One edit saved (examples of "A1 пробіли тут" changed to "Приклад два, раунд 2"): "Зміни збережено: A1 пробіли тут.", list and control page table updated (version 2).
- "Disable" opened and cancelled; nothing changed.
- The list stayed on screen throughout (never fewer than 7 categories during the dialogs and the save).

The service is running (Stopped: none). The only data change in this round is the edit above.
