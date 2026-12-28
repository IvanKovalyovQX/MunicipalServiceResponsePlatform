# Human review: stage1-missed-checks (slice 9d-1)

**Done:** the 45 checks that slices 6b and 8b-2 had left out, on running copies of the platform. 41 passed at once. 4 faults were found and repaired, each with a test that failed before:

- D-09: a browser could show its own copy of a photo after its link had ended.
- A-1: the keyboard position was lost when the session had ended at "Send" of a reopening.
- A-2: no visible frame when the keyboard reaches a map (staff card, city map, district map).
- A-4: the keyboard position was lost on the reasons page when a dialog closed and the list could not be read.

**Verdicts:** review PASS after 2 of 3 rounds. Acceptance after 3 of 3: the last round was the recheck, all repaired points passed. Record: `reviews/checks.stage1-missed-checks.md`. Backlog: 13 minors.

**Exception:** 6b AC-41 was not done; you said "nobody uses a 6a installation".

**For your judgement:**

- R-3: two windows side by side, one person signs out and another signs in: the first window keeps the first person's page and text until it is used. Nothing can be sent from it.
- R-5: Back to a page whose content was hidden meanwhile shows the old content until the page has read it again, and keeps it if that reading fails.
- R-13: when staff reject within moments, the receipt email can come after the rejection email.

**Suites after the repairs:** lint, typecheck, unit, contract, integration, API 1100, e2e 18, stories 613, build: all passed. The first API run had one failure: a test took the newest email without waiting for the receipt. The test now waits; its checks are unchanged, and the whole suite passed after that.

**Not verified:** Firefox and Safari (9d-2), a real phone (9e), a real screen reader, real 200% browser zoom (a window of 640 px at double scale was used). The two-line wait added to `admin-reasons.spec.ts` was not reviewed independently.

**You can try:**

1. Staff portal, a complaint card: press Tab until the map has the frame.
2. Residents' app, the city map and a district map: the same frame with Tab.
3. Two windows side by side, as in R-3: decide whether it is acceptable.
