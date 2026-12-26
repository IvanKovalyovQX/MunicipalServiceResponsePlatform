# Accessibility (narrow, WCAG 2.2 AA): stage1-admin-routes, round 1

**Verdict: ACCEPTED.** Blockers 0, majors 0, minors 1.

## Scope and method

The "Routes" page of the admin panel, its link on the pages of a city and its dialog, on the disposable copy (panel :8775, control :8790). Chromium driven by Playwright, keyboard, axe-core 4.14.1 from `node_modules` (WCAG 2.x A/AA and best-practice tags), accessibility snapshots, a mutation observer on live regions, computed contrast. No product code changed, no test suites run.

## AC-NFR-01 (parts in this scope)

| Part | Result | Evidence |
|---|---|---|
| Texts in `uk` and `en` | PASS for what was seen | Page, dialog, warning, messages. 409, "gone" and the empty filter were seen in `en` only; texts were not compared one by one with 4.4 |
| 360 px, no horizontal scroll | PASS | `uk` and `en` at 360 and 320 px with an 80-character category and a long district name: `scrollWidth` equals the viewport; dialog too |
| 200 % | PASS | 640x400 in both languages (dialog scrolls vertically only); 200 % text at 360 px in `en`, no horizontal scroll on the page |
| Keyboard only | PASS | Links, checkbox, row buttons, dialog controls in order, visible 3 px outline; Enter, Space and Escape work. Option changes in the list were made by Playwright `selectOption` (see limits) |
| Names in context | PASS | "Change: {category}, {district}" (the visible word begins the name); the dialog is named by category and district, so "Save" and "Unit" are in context |
| Headings and lists | PASS | h1, h2 per category, h3 per district; categories and districts are lists; each block is an article named by its category. Current link has `aria-current="page"` on all three pages |
| Marks as text, contrast | PASS | "Missing route", "Hidden district", "Not the main department", "Disabled" are text. Text 13.81:1, border 6.67:1 (hidden, differs, disabled); the missing mark uses `--danger` on white, axe reports no contrast violation |
| No save by arrow keys | PASS | Arrow keys and choosing an option send no request; `onChange` only sets state; the only write is form submission |
| Removal warning announced | PASS | Appears in a `role="status"` region that already exists in the dialog |
| Focus after save / removal / 409 / gone | PASS | On the `h1`, message in the window (360x640: y 234 to 356 of 640), announced by `role="status"` |
| Saved row leaves the filtered view | PASS | With other rows left and with none left: focus on the `h1`, message shown, next Tab goes to "All cities" |
| Saved, then the list cannot be read | PASS | Focus on the `h1`, message stays, error with `role="alert"` and "Try again" |
| Cancel, Escape | PASS | Focus returns to the opening button. Escape twice during a pending save that fails: the dialog stays and shows the error |
| Refused unit | PASS | Focus moves to the list, `aria-invalid`, error in its description; list unchosen; second "Save" gives "Fill in this field." without removing. A real deleted department in `en`; mocked 400 in `uk` |
| General error, 360x640 | PASS | Real stopped service in `en`, mocked 503 in `uk`: `role="alert"`, focused "Save" stays in the window |
| axe | PASS | No violations: page (plain, all marks, missing row, empty filter; `en` with all marks) and dialog (plain and with the warning) |

## Findings

### Blocker
None.

### Major
None.

### Minor

**m-1. "There are no missing routes." may not be read out when the filter is turned on** (WCAG 4.1.3).
- Reproduce: with no missing route, check "Show only missing routes".
- Evidence: from reading the code, `StateMessage` (`packages/ui/src/state-message.tsx`) puts `role="status"` on an element that is inserted together with its text, which some screen readers do not announce. No screen reader was run. The count "Missing routes: 0" stands above the checkbox, and the case after a save is covered by the success message.
- Fix: keep a live region on the page and put the text into it.

## Observation (not a finding)

Enter on the closed "Unit" list submits the form (standard implicit submission). On systems where arrow keys change a closed list in place, Enter then saves the choice, including "No unit" (the warning is on screen and announced). This is an explicit activation, not a change of context on input.

## Not covered

- No screen reader (VoiceOver, NVDA); announcements were judged from the DOM.
- Headless Chromium on macOS does not change a closed list by arrow keys or type-ahead, so choosing an option by keyboard is the native control's behaviour, not observed here. Windows browsers, Firefox, Safari and forced colours were not tried.
- Parts of AC-NFR-01 outside this pass: category form, refused department deletion, help files, axe on the Storybook stories.
- Open items of the three backlogs were not re-tested; none was seen to be worse on this page.

## Evidence

Screenshots `reviews/acceptance-state/stage1-admin-routes/n-*.png`. The copy was left with all services started, East active and one extra long-named category (RESET clears it).
