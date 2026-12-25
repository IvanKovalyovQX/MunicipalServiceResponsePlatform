# Acceptance: stage1-queue (delivery 6a)

**Result: ACCEPTED by the agents after 3 rounds (2026-12-25). Waiting for the human.**

| Pass | Round 1 | Round 2 | Round 3 | Report |
|---|---|---|---|---|
| Tester A, service (AC-01 to AC-45, AC-64 to AC-68) | ACCEPTED, 50 of 50 | - | - | `test-a1` |
| Tester A, screens (AC-48 to AC-62, AC-NFR-05, AC-NFR-06) | ACCEPTED, 16 pass, 1 partly | - | - | `test-a2` |
| Tester B, workflows and regression | ACCEPTED | - | - | `test-b` |
| Security | ACCEPTED | - | - | `nfr-security` |
| Accessibility | REJECTED, F1, F2 | REJECTED, F5 | ACCEPTED | `nfr-accessibility`, `-r2`, `-r3` |
| Performance | ACCEPTED, 4 Low, 2 Info | - | - | `nfr-performance` |

## Defects

| ID | Found by | What | Result |
|---|---|---|---|
| F1 | accessibility only | A complaint that disappears was not announced | Fixed, story, retested |
| F2 | accessibility only | A wrong date range was not announced | Fixed, story, retested |
| F3 | accessibility only | The status line was read out again after an action | Fixed, story, retested |
| F4 | accessibility only | The file field was not marked invalid | Fixed, story, retested |
| F5 | accessibility, round 2 | Outdated status in hidden text, caused by the fix of F3 | Fixed, story, retested |

No SPEC-ISSUE and no P1 criterion NOT RUN by the testers.

## Checked by the orchestrator

- AC-46, AC-47: upgrade from the previous commit on new copies; see the pipeline log.
- Security did not reach four scenarios of `risk.md`; automated tests cover them: reversed block and unblock (AC-42, AC-43), account deletion during staff actions (AC-64), lost answer at closing (AC-31, AC-32), late release of files (AC-34).
- Tester B saw the object at the edge of the card's map in two screenshots. Not reproduced in 24 loads, 6 of them in a browser slowed down 12 times. Left for a check by hand.
- The cancel remark of tester A: when the opening button is gone, the message is gone with the form, so the focus goes to the heading and not to a message as spec 4.8 says.

## Environment notes

- A tester's script for AC-65 sent every `*_TOKEN` variable of its shell, also ones that do not belong to the project, to the local identity-service of copy a. All got 401; the tester found none of the values in the logs. The human was told.
- Four copies started at once built the same map cache and two failed. They are now started one after the other.
- Tester B's scripts in `reviews/acceptance-state/` were moved to the scratch area.
