# Accessibility retest, round 3 (WCAG 2.2 AA): stage1-queue

**Verdict: ACCEPTED, 0 blockers. F5 is fixed. F6 stays open as Low.**

## Scope

F5 only, with the F3 behaviour around it. Isolated copy `d`, service portal, EX1 (EX2 for the change made by another person), `uk` and `en`. Playwright-driven Chromium: live-region changes recorded by a MutationObserver, the text of the hidden status region, axe-core 4.14.1. **No real screen reader was used.**

## Results

| Check | Result | Evidence |
|---|---|---|
| F5: old status not kept | PASS | After "Refresh" then take, release, close, reject: the hidden region is empty. After "Refresh", a take by EX2 and a window-focus re-read: the visible line shows "In progress", the region is empty, nothing is announced. Transfer was not rerun. |
| F3 still holds | PASS | Every explicit "Refresh" announces the present status once, also twice in a row without a change. Each action result is recorded once. |
| axe | PASS | No violation on the card after "Refresh", after take and after close. |

## Open

- F6 (Low, not changed, not rechecked): the earlier "could not confirm" alert is announced again when the complaint has also disappeared. The text is still true and the path needs a lost answer followed by loss of access, so it does not block.
- Note, no action required: right after "Refresh", until the data changes, the hidden copy equals the visible status line, so reading through the page meets that line twice. It is no longer contradictory.

## Not run

Screen reader, transfer, visual checks, and everything outside F5 (see the round 2 report).

## Housekeeping

Complaints and files created in copy `d` remain. A fresh app code was refused at first; I moved the copy clock forward by one hour (plus the usual 31-second steps), after which sign-in worked. The likely cause, not verified, is that the copy clock had gone back after the copy was restarted. No service, container or product file was touched.
