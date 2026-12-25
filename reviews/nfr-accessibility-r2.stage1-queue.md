# Accessibility retest, round 2 (WCAG 2.2 AA): stage1-queue

**Verdict: REJECTED. 1 blocker (F5, new, introduced with the F3 fix as far as the code shows). F1 to F4 are fixed.**

## Scope and method

Isolated copy `d`, service portal, accounts EX1 and PA-A, sign-in by app codes, `uk` and `en` (F4 removal: `uk` only). Chromium driven by Playwright scripts: DOM focus, live-region changes recorded by a MutationObserver, ARIA snapshots, the Chromium accessibility tree for the file input, axe-core 4.14.1 (WCAG 2.0 to 2.2 A/AA and best practice). **No real screen reader was used**: announcements are inferred from live regions and focus. No visual inspection.

## AC-NFR results

| Criterion | Result | Evidence |
|---|---|---|
| AC-NFR-03 keyboard and focus | PASS (states checked) | Focus stays on "Refresh"; goes to the result after take, release, transfer, reject, close; Escape and dialog "Cancel" return to the opening button (close; reject: Escape only); form "Cancel" with the opening button gone goes to the heading. Controls were driven by script, not a full Tab walk. |
| AC-NFR-04 announcements, automated check | **FAIL** | axe: no violation in any state scanned. F1 to F4 fixed. F5 exposes an outdated status to screen readers. Low: F6. Stories were not checked. |
| AC-NFR-05 narrow screen | PASS (states checked, geometry only) | 320 px: page width stays 320 on the list, the list with the date error, an open card, a closed card and the closing form with a file error. 200% zoom not rerun. |

## Round 1 findings

| Finding | Result | Evidence |
|---|---|---|
| F1 unavailable complaint | Fixed | `uk` and `en`, "Refresh" and window focus: the message is a new `role="alert"`, recorded once; a second re-read is silent. Same with an unsent form and with an unknown outcome (release, close). See F6. |
| F2 wrong date range | Fixed | Set from either field: announced once in the list status; "from" keeps `aria-invalid` and its description; after correction "Loading" and the count or "no match" are announced and both are cleared. |
| F3 repeated status line | Fixed | Take, release, transfer, reject, close: only the result. Each explicit "Refresh" (also the second, unchanged) announces the present status once; a focus re-read is silent. |
| F4 file input invalid | Fixed | On 422 `FILE_UNAVAILABLE` (simulated): `aria-invalid="true"`, focused, name "Choose files", description has limits and error. After removing the refused file (keyboard, `uk`): no `aria-invalid`, description has limits only. |

## Findings

### F5. The hidden copy of the status line stays and becomes outdated (Medium, blocker; WCAG 1.3.1, 1.3.2)

- Steps: open a waiting complaint, press "Refresh", then "Take". Reproduced in `uk` and `en`.
- Expected: the card exposes one status, the present one.
- Actual: accessibility tree, in reading order: visible text "In progress, Submitted ..., Deadline ...", directly followed by the hidden status region "Waiting, Submitted ..., Deadline ...". The old copy stays until the next "Refresh" or leaving the page. A screen reader user reading the page hears two contradicting statuses. Right after "Refresh" the line is also read twice in a row.
- Cause: `refreshes.found` in `apps/service-portal/src/complaints/complaint-card.tsx` is kept after it has been announced (`Facts`).
- Fix: empty the region once the news is out (for example after a short delay, or as soon as `card` no longer equals `refreshes.found`; the delay also removes the double reading). Add a story step: refresh, act, one status only.

### F6. Old news is announced again when a card with an unknown outcome disappears (Low; "announced once")

- Steps: send an action, lose the answer (request aborted), then "Refresh" or return to the window while the card answers 404.
- Actual: "no such complaint" is announced once, but the "could not confirm" alert, already announced when the answer was lost, is mounted again as a new alert and takes focus, also on a silent re-read after window focus. In the closing form the file state "photo.png: Ready" is put into a new status region too. `uk` and `en`.
- Fix: do not move focus or use a live role for the repeated message in `Unavailable`; move focus to the "no such complaint" message instead. Not a blocker: the text stays true and tells why the form remains.

## Not covered

- Real screen reader (VoiceOver, NVDA); whether focus plus a new live region is heard twice.
- Visual checks, 200% zoom, text spacing, forced colours, a full Tab walk, Storybook stories, code-level suites.
- "Unrouted", CO-A and the PL account; dialog "Cancel" after "Escape" for reject; F4 removal in `en`.

## Test data and housekeeping

Complaints, residents and uploaded files created in copy `d` remain. The copy clock was moved forward by 31-second steps for app codes. 404, 422 and lost answers were simulated by request interception. No service or container was touched, no product file changed. One of my own shell tasks hung on a stray stdin read and was stopped by me. A log of one run is in the session scratchpad (`r2-f3.log`). The guard refused nothing.
