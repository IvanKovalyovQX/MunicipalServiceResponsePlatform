# NFR accessibility, stage1-missed-checks (9d-1), parts X1 and X2, round 1

**Verdict: REJECTED. 2 blockers (class by spec 4.5: a P1 criterion fails), 0 majors, 1 minor.**

- AC-NFR-01 (P1): **FAIL** (6 of 8 results passed; "reopening form" and "staff card" failed)
- AC-NFR-02 (P2): **PASS** (zoom by substitute, see below)

## Scope and method

- Copy of base 85 (residents 8573, staff portal 8574, control page 8590), commit `c2acb78`, date of the copy 2026-12-28. No other port, no `.env`, no container, no test suite used. Nothing repaired.
- Headless Chromium (Playwright 1.66.1, already installed). WCAG 2.2 A and AA with the installed axe-core 4.14.1, tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`.
- X1: real key presses only (Tab, Shift+Tab, Enter, Space, arrows, Escape, typing), from sign-in, `uk`, 1280 x 800. Data was prepared through the control page. A direct address load was used a few times to start a path; the rejected public address and the guest map start are such starts.
- X2: **no real 200% browser zoom** (not possible headless). Substitute: viewport 640 x 400 CSS px with device scale factor 2. Clicks were used to reach states (the keyboard is X1's job).
- Zoom check per state: page `scrollWidth` against `clientWidth`, elements outside the viewport, clipped boxes, overlapping controls and texts, plus a visual look at contact sheets of the `uk` screenshots.
- Focus on `body` right after a full document load (first load of an address) is normal browser behaviour and was not counted.

## AC-NFR-01: keyboard walk

| Result | Verdict | Evidence |
|---|---|---|
| Waiting list | **passed** | Nav link + Enter puts focus on `h1`; Help, Refresh, every entry link reachable and named; Refresh keeps focus; "Show more" (53 entries) moves focus to the first new entry and "Показано: 53" is announced; load error: "Спробувати ще раз" by keyboard puts focus on the status line; empty city text shown (PA-B) |
| Decision form | **passed** | Each radio group named by its text or file, arrows and Space choose; missing choice and missing comment move focus to the field, error tied by `aria-describedby`; "Показувати все", Save, change of a decision: focus on "Рішення збережено."; conflict (PA-A2 second) focus on the message, choices kept; lost answer then resend: success; session end: sign-in with focus on `h1`, after sign-in back on the card with the choice kept; rejected meanwhile: focus on the message, "Закрити" returns focus to `h1`; processing: choices disabled, reason text given, Save focusable and described; `media-service` stopped: form replaced by the text |
| Staff card (EX-W, reopened complaint; also the card as PA-A) | **FAILED** (A-2) | All controls reachable and named, focus on `h1` on load, "Відкрито повторно" is a word, earlier evidence and history present, "Взяти в роботу" puts focus on the result. The district map takes focus with no visible indicator |
| Own page | **passed** | Focus on `h1` from the list; object link, reopen button, photos, back link reachable and named; marks "Не показується публічно" are words; after the window: no button, end text shown |
| Reopening form | **FAILED** (A-1) | Passed: button moves focus to the text box; Tab to Send and Cancel; Cancel returns to the opening button; empty and 1001 characters: focus and tied error; double Enter gives one success with focus on it; service stopped, unconfirmed, window ended: focus on the message; Cancel after the window ended: focus on `h1`. Failed: Send with an ended session leaves focus on `body` |
| Public page | **passed** | Object link, follow link, photos reachable and named; `h1` focused on in-app navigation; hidden notes and earlier evidence are text |
| Subscriber view | **passed** | Guest: "Якщо ви стежите..." link reachable; after sign-in focus on `h1`; "Не стежити" by keyboard: focus on `h1`, not-found text announced once |
| History window of an object | **passed** | Opened from the search result and from the own page: focus on the window heading; close button, links, tabs (arrows), "Ваше звернення" mark leads to the own page and Back returns to the heading; Escape and close button leave focus on the page's search box (not on `body`) |

## AC-NFR-02: zoom, axe, announcements

All rows below: **zoom passed** (no horizontal scroll, overlap or clipped box; dialogs scroll vertically and controls are reachable) and **axe passed** (0 violations), in `uk` and `en` unless noted. 1000-character texts without spaces: reopening reason (form, own page, staff card, history) and hiding comment (form and card history).

| Screen | States scanned at 640 x 400 x2 |
|---|---|
| Waiting list | loaded with "Show more"; all entries with a processing mark; empty; load error; refresh error; loading (`uk` only) |
| "Not available" at `/moderation` | EX-W |
| Complaint card, portal admin | undecided; missing choice; missing comment; 1000-character comment typed; unknown outcome; saved; conflict; rejected meanwhile; file processing; files unavailable; video present; history with long comment and reason |
| Staff portal sign-in | after the session ended during a decision |
| Staff list and card, EX-W | list with "Відкрито повторно"; reopened card |
| Own page | signed out; closed with button; form open; empty error; too long; unavailable; unconfirmed; window expired; window ended; success; long reason with earlier evidence; hidden marks; after `city` control action (see Not run) |
| Public page | hidden notes; earlier evidence shown |
| Rejected public address | guest; other resident; subscriber view; after unsubscribe |
| History window | guest; author; "Мої звернення" tab; object no longer on the map (`en` taken in separate loads) |

axe additionally ran at 1280 px, `uk`, on each keyboard-walk state (card states above, waiting list states, my complaints, reopening form states, session ended, public, subscriber, history window, video): 0 violations. 134 scans in total, 0 violations.

axe "incomplete" items (need a person): `color-contrast` and `link-in-text-block` only on the OpenStreetMap attribution over the map (the history window reports the latter too); `video-caption` on resident video (user uploads, no captions exist).

**Announcements (accessibility tree, live regions recorded): passed.** Each decision result (saved, conflict, unconfirmed, rejected meanwhile) and each reopening result (success, unavailable, unconfirmed, expired, session ended) appeared once as `status` or `alert`, "Надсилання…" once before it. Field errors (missing choice or comment, empty or too long reason) are not live messages: focus moves to the field and the error is its description. This is not a screen reader check.

## Findings

### A-1, blocker: focus is left on the page body when the session has ended at "Send" of a reopening
- Criterion: 6b AC-NFR-03 (P1) "is never left on the page body"; state of 6b AC-50.
- Steps: R1 opens a closed own complaint, "Відкрити повторно", types a reason; the session ends (control "endSessions"); Tab to "Надіслати", Enter.
- Expected: focus on the result message or the heading of what replaces the page.
- Actual: the page changes to "Мої звернення / Увійдіть, щоб побачити свої звернення." and `document.activeElement` is `body` (still so after 6 s). The alert "Сеанс завершено. Увійдіть знову." is added and goes away with the form. The next Tab starts at the top of the page. Reproduced twice (complaints 100006 and 100005).
- Not affected: the typed text is kept and comes back after signing in; the staff decision form in the same case goes to the sign-in heading.
- Suggested fix: in `apps/citizen-web`, focus the new heading when the signed-out state replaces the own page (the staff card does this with `useHeadingWhenLost`).

### A-2, blocker: the district map on the complaint card shows no focus indicator
- Criterion: 6b AC-NFR-03 (P1) "focus is visible" (WCAG 2.4.7), screens of AC-51 and AC-54 and the card with the decision form.
- Steps: any complaint card in the staff portal; Tab past "Відхилити" to the map (name "Карта району"), or Shift+Tab from "Наблизити".
- Expected: a visible focus indicator.
- Actual: nothing visible changes. The canvas has `outline: solid 3px` with offset 2px, but the parents have `overflow: hidden`, so the outline is cut off. The map does react to keys; the zoom buttons do show a ring.
- Note for the decision: the map predates 6b and the repair is small (for example a negative `outline-offset` on the map canvas), one application or shared UI. The citizen city map looks the same when focused; it is not a 6b screen and has no result here.
- Screenshot (session scratchpad): `/private/tmp/claude-501/s/779546237886/scratchpad/a11y/f-map-clip2.png`.

### A-3, minor: double full stop in the "window ended" text (`uk`)
- Own page of a closed complaint after the window: "Строк для повторного відкриття минув 4 січня 2027 р.." Not an accessibility barrier; wording of the date inside the sentence.

## Not run or not covered
- Real 200% browser zoom (substitute above). Real screen reader (6b AC-NFR-04, 9e), real phone, Firefox and WebKit (9d-2).
- Switched-off city on the own page: the control action `city HIDDEN` failed with a database check constraint; `DISABLED` answered "Done" but the object link stayed, so the state was probably not reached. The pages scanned after it have no violation, but the state has **no result**. The city was set back to `ACTIVE`. Whether the link should have gone is for the acceptance pass (6b AC-53).
- Reopening with a lost answer by keyboard (success and unconfirmed outcomes were walked through other routes). Playing the video by keyboard (only reached; its controls show a ring). Help article pages (not in these criteria). `en` for the loading state of the waiting list.
- Part X3 (reasons page) is a separate run.

## State of the copy afterwards
Clock back to real time, no service stopped, object and city set to `ACTIVE`. The run added about 60 invented complaints and residents r4 to r8; use a fresh seed where counts matter. Sessions of some persons were ended on purpose.

## X3: reasons page (AC-NFR-03), round 2 (first run of this check)

**Result: AC-NFR-03 (P2) FAIL. 0 blockers, 1 major (A-4), 1 minor (A-5). Verdict of this part: REJECTED.**
Every case the criterion names (360 px, keyboard, long name, field error, last-enabled refusal, conflict) passed, and axe reported no violation. The failure is the focus rule of 8b-2 AC-NFR-01 when a dialog is closed while the list cannot be read.

### Scope and method
- Admin panel 8575 and control page 8590 of base 85, commit `c2acb78`, City A ("Тестове місто" / "Test City"), PL, 2026-12-28. Headless Chromium, viewport 360 x 740, `uk` and `en`.
- Real key presses (Tab, Shift+Tab, Enter, Space, Escape, typing) from sign-in; language switched by keyboard. Long names were inserted as text into the focused field. Some paths started with a direct load of the reasons address.
- axe-core 4.14.1, tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`.

### Results
| Check | Result | Evidence |
|---|---|---|
| Link to the page | passed | Among the five city links, reached by Tab, Enter opens the page with focus on `h1`; ring visible; current page marked (`aria-current`); no horizontal scroll |
| 360 px | passed | `scrollWidth` = `clientWidth` = 360 and no element outside or clipped in all scanned states; names of 80 characters without a space wrap on the card, in the messages and in the dialogs |
| Texts and language | passed | Texts seen equal spec 4.3 in `uk` and `en`; `html lang` follows the language; name fields are labelled in the page language, inputs carry `lang="uk"` / `lang="en"` |
| Keyboard | passed | Tab order follows the page; every control works; card buttons name their reason ("Редагувати: Спам", "Disable: Spam") |
| Field errors | passed | Empty, 1 and 81 characters, duplicate name: focus on the first wrong field, `aria-invalid`, error is the field's description |
| Focus: dialogs | passed, except A-4 | Opening: dialog heading. Escape and Cancel: back to the opening button (add, edit, disable) |
| Focus: after actions | passed | Add: "Add reason" (A-5). Save: "Edit: <name>". Disable and enable (button gone): `h1` |
| Last-enabled refusal | passed | Dialog stays, focus on the message, announced as `alert`; Escape returns to "Disable: <name>" |
| Conflict (two PL contexts) | passed | Edit, disable (same button stays), disable (button gone), enable: "changed meanwhile" announced once as `status`; focus on the button, or on `h1` where it has gone |
| Other failures | passed | Service stopped at "Disable": focus on the message (`alert`). At "Save": `alert`, focus stays in the form. Lost answer at "Enable": message announced, focus stays on "Enable". Load error and "Try again" work by keyboard, focus then on the list |
| Status not by colour alone | passed | "Стан: Увімкнена / Вимкнена", "Status: Enabled / Disabled" as text |
| Visible focus | passed | 3 px outline on every focused control, message and heading |
| axe | passed | 0 violations |

States scanned (53): in `uk` and `en` each: city list, link on the categories page, page, add dialog (empty, field errors empty, short and long, duplicate, long names typed), after add, edit dialog with long name, after save, disable dialog, after disable, after enable, refusal, four disabled, conflicts (edit, disable, disable with button gone, enable), "Disable" and "Save" with the service stopped, load error, after retry, failed enable, unknown city. Plus one scan of the A-4 state (`uk`).

### A-4, major: focus is left on the page body when a dialog is closed and the list cannot be read
- Criterion: AC-NFR-03, that is 8b-2 AC-NFR-01 (P2): "a dialog takes the focus and gives it back, or, when the used button has gone, puts it on the heading of the screen".
- Steps: on the reasons page Tab to "Додати причину" (or "Редагувати: Спам"); the list becomes unreadable (control "stop catalog-service"); Enter; when the reading has failed (within 12 s), "Скасувати" or Escape.
- Expected: focus on the heading of the screen.
- Actual: `document.activeElement` is `body` (still so after 12 s). Opening a form reads the list again; the failed reading replaces the cards and buttons behind the dialog with the error, so there is nothing to return to. In headless Chromium one more Tab still left focus on `body`.
- Second timing: Escape within 0.5 s returns focus to "Додати причину", which disappears a few seconds later with the list; focus is then `body`, and Tab goes to "Спробувати ще раз".
- Reproduced 3 of 3 (add with Cancel, edit with Escape, add closed early); first seen in the `uk` and `en` walks.
- Class: by spec 4.5 a P2 criterion fails. It needs the service or the connection to fail at that moment; the criterion's named cases are not affected, so the human may prefer to move it to the backlog.
- Suggested fix: in `apps/admin-panel/src/reasons.tsx`, move focus to the heading (`goToHeading`) also when a dialog closes, or the list is replaced by the error, and focus is on `body`. Today this runs only after a finished action (`ended`). Not checked on the other city pages.

### A-5, minor: after "add" the focused button can be below the window
- Steps: 360 x 740, `en`, add a reason by keyboard (short or 80-character name).
- Actual: focus returns to "Add reason" as required, but the success message pushes the button out of the window (top at 743 px with a short name, 839 px with the long one), so no focus indicator is on screen until the next Tab. The message itself is visible. Not seen out of the window in the `uk` run with a short name. Depends on the window height; no criterion is clearly broken.
- Suggested fix: scroll the focused button into view (`scrollIntoView({ block: 'nearest' })`) after the dialog closes.

### Not run
- Real screen reader, real phone, Firefox, WebKit. The empty list (only possible by SQL), the loading and "saving" states, "This reason no longer exists" (a reason cannot be deleted). The help article. Other window heights.

### Evidence, state and notes
- Scripts and screenshots of the conflict, failure and A-4 runs: `reviews/acceptance-state/stage1-missed-checks/x3/`. Screenshots of the main walk: `/private/tmp/claude-501/s/779546237886/scratchpad/x3/shots/`.
- The first scripts of this part were created in the scratchpad with shell heredocs before the guard showed that this agent may write files only with the Write tool; no product or repository file was touched by them. The scratchpad folder `x3` also holds `state.json`, the session of PL on this disposable copy; it was not removed and can be deleted.
- Copy afterwards: `catalog-service` started, lost-answer count 0, reasons reset to the start. The account language of PL may be `uk` or `en` (last used `uk`).
- A headless browser of another run (`node repl.mjs`) was still running and was left alone; the processes of this part have ended.

## Round 3, recheck (A-1, A-2, A-4)

**Verdict: ACCEPTED. 0 blockers, 0 majors.** All three findings are repaired. A-3 and A-5 (minor) were not rechecked. No new remark.

Method: fresh copy of base 85 built from the repaired working tree (residents 8573, staff portal 8574, admin panel 8575, control page 8590), 2026-12-28. Headless Chromium, 1280 x 800, `uk`, real key presses from sign-in. Page loads by address were used to open each application and to restore the reasons page between the A-4 runs. Screenshots are in `reviews/acceptance-state/stage1-missed-checks/r3/`.

| Point | Result | Evidence | Screenshot |
|---|---|---|---|
| A-1, "Send" of a reopening with an ended session | **passed** | Own complaint 100003: text typed, `endSessions`, Tab to "Надіслати", Enter. Focus on `h1` "Мої звернення" with a ring after 0.5 s and after 5.5 s; next Tab goes to "Увійти". After signing in: back on the same complaint, focus on `h1`, form open with the typed text | `a1-session-ended.png`, `a1-after-signin.png` |
| A-2, district map on the staff card (EX-W, 100002) | **passed** | Tab from "Відхилити" and Shift+Tab from "Наблизити" both reach "Карта району"; a 3 px frame (offset -3 px) is visible on all four sides | `a2-staff-tab-map.png`, `a2-staff-shifttab-map.png`, `a2-staff-tab-page.png` |
| A-2, resident city map | **passed** | Same frame on "Карта районів міста" with Tab and Shift+Tab | `a2-city-tab.png`, `a2-city-shifttab.png` |
| A-2, resident district map | **passed** | Same frame on "Карта району" (West District) with Tab and Shift+Tab | `a2-district-tab.png`, `a2-district-page.png`, `a2-district-shifttab.png` |
| A-4, closed after the reading failed: add and edit, each with Cancel and with Escape | **passed** (4 of 4) | `catalog-service` stopped before Enter; reading failed after about 3 s; after closing, focus on `h1`, still so 2 s later, error and "Спробувати ще раз" shown | `a4-late-add-cancel.png`, `a4-late-add-escape.png`, `a4-late-edit-cancel.png`, `a4-late-edit-escape.png` |
| A-4, closed within 0.5 s: add and edit, each with Cancel and with Escape | **passed** (4 of 4) | Closed 0.1 to 0.2 s after opening, list still shown: focus back on the opening button; after the list was replaced by the error, focus on `h1` | `a4-early-add-cancel.png`, `a4-early-add-escape.png`, `a4-early-edit-cancel.png`, `a4-early-edit-escape.png` |

### Resulting state of the criteria
- **AC-NFR-01: PASS.** The two failed results, "staff card" and "reopening form", now pass at the failing points; the other six results passed in round 1 and were not run again.
- **AC-NFR-03: PASS.** The failing focus rule (8b-2 AC-NFR-01) now holds in all eight runs; its named cases passed in round 2 and were not run again.
- AC-NFR-02 was not part of this recheck.

### Not covered and state afterwards
- The card with the decision form (PA-A) was not opened again; only the EX-W card was looked at. Firefox, WebKit, real screen reader and real phone were not run.
- Copy afterwards: `catalog-service` started (no service stopped), clock at real time. One closed complaint (100003) was added; the sessions of r1 were ended on purpose.
- The helper browser of this run has ended. Its two files `r3/server.mjs` and `r3/server.log` remain (this agent may not delete files) and can be removed.
