# Accessibility pass (WCAG 2.2 AA): stage1-queue

**Verdict: REJECTED. 2 blockers (F1, F2), both against AC-NFR-04.**

## Scope and method

Isolated copy `d`, service portal: complaint list and filters, "Unrouted", card, take, release, route/transfer, reject, close with files. Accounts used: EX1, PA-A, CO-A. Ukrainian for most flows; English for Unrouted/routing (PA-A), closing with earlier files, and the list and card for CO-A.

Chromium driven by Playwright scripts (keyboard events, DOM focus, ARIA snapshots, live-region text recorded by a MutationObserver) and axe-core 4.14.1 (WCAG 2.0 to 2.2 A/AA and best-practice tags). **No real screen reader was used**: announcements are inferred from the accessibility tree and live regions. No screenshots were taken, so there was no visual inspection.

## AC-NFR results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-03 keyboard and focus | PASS (states checked) | All controls reached by Tab. Focus on the heading of the list and card, on the result or refusal message after take, release, transfer, close, 409, lost answer and "already taken"; back to the opening button after "Cancel" of a form and after "Cancel"/Escape in a window; on the first invalid field on validation and 422; stays in the file list after "Try again", "Remove", "Check again"; first new link after "Show more"; stays on the button after a failed "Show more" or "Refresh". Never left on the body. 3 px outline on keyboard-focused targets. |
| AC-NFR-04 announcements and automated check | **FAIL** | axe: no violation in any state scanned. Loading, counts, results, refusals, file states, "Still processing", removal and the close button's reason are exposed. Failures: F1, F2; see also F3. |
| AC-NFR-05 narrow screen and zoom | PASS, geometry only | 360x740, 320x256 (400%), 640x450 (200%), with 1000-character description and comment without spaces and long names: no horizontal overflow, windows scroll. Text-spacing override at 320 px: no overflow. Overlap was not checked visually. |

Also checked: `lang` and page titles follow the language and complaint number; priority and status are words (priority also has a flag icon); no control under 24 px except the OpenStreetMap attribution link (inline-link exception); the card states the object's address as text beside the map; no sticky or fixed styles in the portal styles that could cover focus; no CSS animations; focus outline present under forced colours; axe clean on the closing form in a dark colour-scheme preference and at 320 px.

A unit without executors is **not marked at all** (spec DF-06, known limit), so there is no colour-only problem and nothing to test.

## Findings

### F1. A complaint that becomes unavailable is not announced (Medium, blocker; WCAG 4.1.3)

- Steps: open a card, press "Refresh" (or let the page re-read on return) while the server answers 404 for the complaint (simulated with request interception).
- Expected: "There is no such complaint or it is not available to you" is announced.
- Actual: focus goes to the heading ("Complaint No. N", or only "Complaint" without an unsent draft). The message is a plain paragraph, neither a live region nor focused; only "Loading" is recorded, or nothing. A screen reader user is not told why the content and actions vanished. Reproduced in `uk` and `en`.
- Fix: in `Unavailable` (`apps/service-portal/src/complaints/complaint-card.tsx`), put the message in an alert that takes focus, or in an always-present status region.

### F2. The wrong date range error is not announced (Medium, blocker; WCAG 4.1.3)

- Steps: list, set "Submitted from" 2026-12-20, then "Submitted to" 2026-12-01.
- Expected: "The first date cannot be later than the second" is announced.
- Actual: the list and count disappear, "Refresh" becomes unavailable, and nothing is announced. The error is attached to the "from" field while focus is in "to". Reproduced twice.
- Fix: put the message in the list's status region (`complaint-list.tsx`) or make the field error live and describe both date fields with it.

### F3. The status line is announced again after an action, twice after closing (Low; AC-NFR-04 "announced once")

- Steps: close a taken complaint with a file.
- Actual: live region text changes to "Complaint resolved.", then "Resolved, Submitted, Deadline", then the same with the "Resolved" date added (optimistic update, then re-read). Take and release also add one state-line announcement after the result message. Reproduced in `uk` and `en`. Audible effect not confirmed with a screen reader.
- Fix: announce the state line only after an explicit "Refresh" (`Facts` in `complaint-card.tsx`), not on every data change.

### F4. File input is not marked invalid on a file error (Low; WCAG 3.3.1, robustness)

- Steps: close with a file, server answers 422 `FILE_UNAVAILABLE` (simulated).
- Actual: focus moves to "Choose files" and the error is in its description, but it has no `aria-invalid`, unlike the other fields.
- Fix: add `aria-invalid` in `packages/ui/src/complaints/files-field.tsx`.

## Not covered

- Real screen reader (VoiceOver, NVDA); visual inspection (overlap, contrast of focus ring and non-text marks by eye, forced-colours appearance).
- Storybook stories in the automated check (AC-NFR-04 says "every screen and story"): code-level suites were not rerun.
- PL account and the city filter; the full keyboard walk in `en`; video files; whether a filter change that leaves the same count is announced; status of the map canvas for keyboard panning.
- 404, 422 and lost-answer states were simulated by intercepting requests in the browser; long names by rewriting responses; the 10-minute processing wait by the browser clock.

## Test data and housekeeping

- Complaints, residents and uploaded files created in copy `d` remain. One routing rule was removed to create an unrouted complaint and restored (checked by count). The copy clock was moved forward by several 31-second steps. No service or container was stopped. No product file was changed.
- A small script `s1.mjs` was written by a shell command into `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/s6-a11y/` before the guard's write limit was known; the guard then refused the Write tool for that folder and the removal of the file. All later scripts were run from standard input.
