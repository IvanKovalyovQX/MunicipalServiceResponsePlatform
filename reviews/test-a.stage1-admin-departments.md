# Acceptance, Tester A: stage1-admin-departments, round 1

## 1. Environment

- Disposable copy: panel `http://localhost:8375`, staff portal `http://localhost:8374`, control page `http://localhost:8390`. No version or commit is shown.
- Roles used: PL, guest, R1, EX-W, CTRL-A, PA-A (and the signed-out request form of the portal).
- Left behind: East is ACTIVE again and `catalog-service` is started. City A holds test departments (some added, some renamed, some deleted), "Road surfacing" is disabled, and "Repair works" now has the department "Road service — West District (inactive)" as its main one.

## 2. Results

Screenshots are in `reviews/acceptance-state/stage1-admin-departments/`.

| AC | Result | Evidence |
|---|---|---|
| AC-01 (P1) | PASS | API calls on all four routes: guest and R1 got 401 `UNAUTHENTICATED`; EX-W, CTRL-A and PA-A got 403 `FORBIDDEN`; PL's `POST` without `x-msrp-csrf` got 403 `CSRF_REJECTED`. The table fingerprint was equal before and after. EX-W, CTRL-A and PA-A saw "No access" (checked in `uk`) at `/cities/{A}/departments`. A signed-out PL was sent to sign-in and landed on that address. PL's `GET`, `POST`, `PUT` and `DELETE` got 200, 201, 200 and 204. |
| AC-02 (P2) | PASS | With "Road surfacing" disabled and G added, six departments were listed in order, G last. "Road service" showed "(вимкнена)" / "(disabled)" and G "Немає категорій" / "No categories". Reload stayed on the page, `uk`/`en` switching worked, and both links led to the pages of the same city. The unknown city showed "This city does not exist." / "Такого міста немає." and "All cities". With the catalog stopped there was an error with "Try again" in both languages, and it showed the list after the start. |
| AC-05 (P2) | PASS | In the panel in `uk` and `en`: empty English name and zero-width-only names got "Fill in this field."; 1 and 81 characters got the too short and too long texts; `  дорожня   СЛУЖБА ` / "Curbs", a duplicate English name and the edit "road SERVICE" got "A department with this name already exists.". Each was at its field and the typed text stayed. API: 400 `VALIDATION_FAILED` (`REQUIRED`, `TOO_SHORT`, `TOO_LONG`) and 409 `CONFLICT` `REUSED` on `name.uk` or `name.en`. Fingerprint unchanged. Names of 2 and 80 characters and "Дорожнє покриття" / "Road surfacing" were accepted; extra spaces were saved as "Мостова служба" / "Bridge service". |
| AC-10 (P2) | PASS | Two tabs of one browser, in `uk` and `en`. A stale save got 409 `VERSION_CONFLICT` (code read in the `en` pass) and a stale deletion of a department renamed by A got 409; both showed the "changed in the meantime" text of 4.4. Saving a department deleted by A got 404 `NOT_FOUND` with "This department no longer exists." / "Цієї служби вже немає.". The fingerprint was equal around each of B's attempts. The two simultaneous-call parts are automated and were not checked. |
| AC-NFR-01 (P2) | PASS (UI parts) | See below. |

### AC-NFR-01 detail

- 360 px: no horizontal scrolling on the list or in the dialogs (`scrollWidth` 360; dialog 320 of 320), also with 80-character names without spaces (`a-long-names-360.png`, `a-list-en-360.png`).
- Keyboard: add with a field error and then correctly, edit, refused deletion, cancel, Escape and deletion all worked. Row buttons are named "Edit: name" / "Delete: name". The name fields have `lang="uk"` and `lang="en"`. The delete dialog's `aria-describedby` is the warning.
- Failed save and failed deletion at 360 x 640 (catalog stopped with the dialog open), add form, edit form and delete dialog, both languages: the focused button was fully inside the window and not covered in all six cases (bottom edge at 508 to 623 of 640), the general error was visible, Cancel returned the focus to the opening button and nothing changed (`a-fail-{add,edit,delete}-{uk,en}.png`).
- After a finished action the focus was on the screen heading and the message was in the window. After Cancel the focus was back on the opening button.
- Texts seen matched 4.4 in the chosen language. Not triggered here: the "routes lead to it" refusal (AC-07, other tester) and "This city has no departments." (automated).
- Automated, not checked here: axe on the stories and the content of the help articles (`departments.md`, `staff-management.md`).

## 3. Defects

No blockers and no majors.

| ID | AC | Severity | Description |
|---|---|---|---|
| A-01 (observation) | AC-NFR-01 | minor | At 360 x 640 in `en`, edit "Public amenities" (the first card) with the keyboard and save. The focus moves to the heading, but the heading is just above the window (top -55, bottom -28), so no focus indicator is visible. The message is in the window, so the criterion is met. Expected: the focused heading is visible too. Seen once; in the other finished actions the heading was at top 0 or lower. |

## 4. SPEC-ISSUEs

None.

## 5. Exploratory charters

- Charter 4: with East hidden, two departments were added, and East was returned afterwards; both got units in East and West. A category form that was open while its chosen department was deleted refused the save with "Check this value." and kept the deleted choice in the list (accepted as OI-2). A delete dialog that was open while a category chose the department refused with the "categories" text, and the card behind it then showed the category. The routes in both districts followed the saved category. No false success message and no route to a wrong department was seen.
- Charter 5 (request form only, 360 px, `uk` and `en`): deleted departments were not offered, no two options were identical and there was no horizontal scrolling with 80-character names. Notes, both allowed by D-07 and not defects:
  - A department named "Дорожня служба — Західний район" gives the option "Дорожня служба — Західний район, Східний район".
  - A department named "Road service — West District (inactive)" gives an active unit that reads as inactive.
- Not explored in charter 5: the role dialog, the complaint filter and the complaint card (the copy had no complaints and the scope budget was used on the criteria).

## 6. NOT RUN

None of the assigned criteria. The parts listed as automated by the orchestrator were not checked.

## 7. Verdict

**ACCEPTED.** 0 blockers, 0 majors, 1 minor.
