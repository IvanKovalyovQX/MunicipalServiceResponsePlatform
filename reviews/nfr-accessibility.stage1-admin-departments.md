# Accessibility pass: stage1-admin-departments, round 1

Date: 2026-12-26. Target: WCAG 2.2 A and AA, AC-NFR-01 and the focus areas of risk.md section 4. Environment: the disposable copy (admin panel localhost:8775), signed in as the platform admin, Chromium through Playwright, keyboard input. axe-core 4.14.1 from the repository `node_modules`, injected into the live page with tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa.

**Verdict: ACCEPTED.** Blockers 0, majors 0, minors 2.

## AC-NFR-01: PASS (axe on the Storybook stories NOT RUN, see "Not covered")

| Clause | Result | Evidence |
|---|---|---|
| Texts in the chosen language, equal to 4.4 | PASS | uk seen live: title, added, deleted, changed meanwhile, already gone, categories refusal, delete warning. en seen live: title, refusal, delete warning, general error. The routes refusal was not triggered |
| No horizontal scrolling at 360 px | PASS | uk and en, text at 100 % and 200 %: list, delete, refusal and edit dialogs; `scrollWidth` 360 of 360, no element past the edge. Data: 80-character unbroken names, a long spaced name, a card with seven categories |
| Keyboard only | PASS | Tab order: header, "All cities", "Categories", "Departments", "Add department", card buttons; focus outline 3 px. Add, edit, delete, Cancel, Escape and "Try again" all work |
| Current page, title, focus after navigation | PASS | `aria-current="page"` on the current link, also shown in bold; titles "Служби: …" / "Departments: …"; focus on the `h1` after either link, Back and Forward. Sign-in opened from the departments address returns to it |
| Row buttons name their department | PASS | "Редагувати: <name>", "Видалити: <name>" |
| Delete warning is the accessible description | PASS | Accessibility tree: `alertdialog`, name "Видалити службу?", description is the full warning; focus starts on the title |
| Names, `lang`, error association | PASS | Labelled inputs with `lang="uk"` / `lang="en"`; a short and a duplicate name set `aria-invalid` and `aria-describedby`, focus goes to the field |
| Refusal announced | PASS (markup) | A `role="alert"` element with the text is inserted in the open dialog; focus stays on "Delete", which stays in the window |
| "Added" notice announced and not lost | PASS (markup) | Text goes into a `role="status"` region that already existed; it was still there during later dialog work; focus on the `h1`, the notice starts in the window (360 x 640, 100 % and 200 %) |
| Focused button in the window after a failed save | PASS | catalog-service stopped. Add, edit, delete and delete with an 80-character name, uk and en, 100 % and 200 %, pressed twice each: the button was in the window and in the dialog every time. Enter from a field: the field stayed in the window |
| Focus after a finished action and after Cancel | PASS | Added, renamed-elsewhere, deleted, "already gone" (from the delete and the edit dialog): `h1` with the message in the window. Cancel and Escape: back to the opening button |
| No axe A or AA violation | PASS for live states | No violations: list, add, add with errors, edit, delete, refusal, notice, general error in a dialog, list error, unknown city |
| `departments.md` in uk and en with the content of 5.6; `staff-management.md` | PASS | Read both: same sections and statements, every item of 5.6 present, button and page names match the screens. Both staff-management files name the third reason and add the same sentence about a deleted department |

## Findings

### 1. Minor: at 200 % text on 360 x 640 the general error is out of view after a failed save

- Reproduce: 360 x 640, root font size 200 %, open Add or Edit, stop catalog-service, press "Save" with the keyboard.
- Evidence: the alert lies above the window (top -619, bottom -185 px in uk; -523 to -89 in en), and nothing visible changes (`reviews/acceptance-state/stage1-admin-departments/x-err-add-uk-200.png`). In the delete dialog it is only partly visible (uk -143 to 291).
- Impact: a sighted user with large text must scroll up to see why nothing happened. The alert is in the markup for screen readers, and the focused button stays visible as AC-NFR-01 asks. At 100 % both are visible.
- Suggested fix: in the shared form, put the general error next to the buttons (below the fields), or scroll so that the end of the alert and the button are both in view.

### 2. Minor: at 200 % text on 360 px short words break in the middle

- "Скасува/ти", "Зберегт/и", "Видалит/и", "Edit departmen/t" (`x-360-refused-uk-200.png`, `x-360-edit-en-200.png`).
- Nothing is clipped or lost. It comes from the padding of the shared `Dialog` and `Button`, so it is not special to this page.
- Suggested fix: smaller dialog padding and margin at narrow widths (for example in `px`, so that it does not grow with the text).

## Not covered

- No screen reader: announcements are judged from the markup and the accessibility tree. In particular, the order of the polite notice and the move of focus to the heading was not heard.
- The Storybook stories and their axe checks were not run (no test suites in this pass).
- States not opened live: routes refusal, empty department list, loading states, a disabled category on a card.
- 200 % text was emulated by the root font size, not by the browser setting. Only Chromium.
- Out of scope by instruction: sign-in, code screens, city choice, category page, B-12 to B-17.

## Environment left behind

catalog-service is running again. The disposable copy keeps test departments and seven test categories added by this pass, some departments deleted. Screenshots: `reviews/acceptance-state/stage1-admin-departments/x-*.png`.
