# Pipeline: stage1-look-base (slice 10a)

## Current state

Stage: done · review 2/3 · acceptance 2/3
Open blocking: none
Next action: none; the next slice is 10b
Waiting for human: no

## Log

- Tier Standard: a visible change of all three applications and of a shared package; no rule of sign-in, permissions, data or contract changes.
- The human saw the proposal and agreed to the direction, 2026-12-28. The change of `packages/ui` is allowed with that.
- Gate 1: the human agreed to all four recommendations (D-1 to D-4).
- S3/S4: 12 criteria (6 P1, 6 P2), accessibility pass required, no new journeys. Pictures of all 614 stories from before the change are taken.
- Questions of the test plan on AC-01, AC-NFR-01 and AC-NFR-04 settled in the text before approval.
- Gate 2: "approve all 12, lock the criteria and start building".
- Before the change: build sizes (gzip JS and CSS: 601689, 639839, 193135 bytes), pictures and text lists of all 614 stories.
- Early look built: tokens, buttons, fields, badges, header, card on the residents' sign-in page. `tokens.spec.ts` was red on the old colours (15 of 32), now 32 of 32. 94 stories of the touched parts pass in both languages. Not yet: the other card pages, the runner checks, all stories, journeys.
- Early look: the human answered "yes" to "Do you like this look, so that I can build the rest of step 1 with it".
- Rest of S5 built: the card on every page of spec 3.1, runner checks R1 to R6 and hover (`packages/ui/.storybook/look-checks.ts`), header stories of the three applications, `icon.stories.tsx`, U2, waiting states of registration and portal sign-in, the corrected flag check.
- Red runs (temporary change, seen red, reverted): R1 heading size, R2 field height, R3 card cuts off and card where none belongs, R4 covered frame, R5 child too wide, R6 badge edge, chosen tab and QR code, hover, flag (S3), dropped header link (S4), form rebuilt when Google arrives late (S6), wrong status icon (S2).
- Found by the new checks and fixed: the language switch stood above the last links of the header on a phone; Safari showed no frame around a date field; the frame of a unit check box could be cut by its list.
- Found by looking at pictures and fixed: with bold for the chosen tab, the two tabs of the object window took two lines at 1280 px. A check in `BothGroups` was red before the fix.
- Test corrected, `tests/e2e/src/map-object.spec.ts` (AC-08): it looked for the outline of the building while the window dimmed the map on a phone. The colour of the outline, `#17303a`, was also the old text colour, so it had found the text of the window. The outline is now checked after the window closes.
- The first journeys (Chromium 1 failed, WebKit 2 failed) are not counted for WebKit: sources were edited while the development servers were running. The repeated WebKit run without edits passed, all 17 journeys.
- B1: of all 614 old stories, the lists of texts and roles differ only on the residents' sign-in page (order, "or by email"). M1: +1417, +1412 and +1461 bytes of gzip (limit 10000). No dependency added.
- The runner waits one frame after a language change, because in WebKit the title came later than the language.
- Final code of S5: static checks and unit tests pass, 632 stories in `uk` and `en`, all 17 journeys in Chromium and in WebKit, criteria intact.
- The before/after page (17 pages, 80 pictures) was shown to the human while review round 1 was running; no sign-off is asked with it. Admin borders are not in it: they have no story.
- Review round 1: CHANGES REQUIRED, open blocking 1 (CR-1, a missing check on the edge of the language switch; no defect in the product). Five minors to the backlog. CR-1 fixed in `controls.stories.tsx`, seen red with `--line`.
- Review round 2: PASS, open blocking 0. Only a story changed after the full regression.
- S7 round 1 started. Copies y (tester A, 83xx), z (tester B, 85xx), aa (accessibility, 87xx); preflight passed for all three.
- Look: the human answered "all 17 fine, shorten the phone header in the next step". This is the judgement of the look, not the sign-off of the slice.
- Tester B round 1: ACCEPTED, 2 minors (T-B-1, T-B-2) and a remark (T-B-3), in the backlog.
- Accessibility round 1: REJECTED, 1 major (N-1), 3 minors (N-2 to N-4, backlog). N-1: with forced colours both tabs of the object window had a line. Repaired in `tabs.module.css`; R6 now checks the line of each tab, seen red before the repair.
- Tester A round 1: REJECTED by D1, the same as N-1. Full regression after the repair: lint, types, format, unit, build, 632 stories in both languages, all 17 journeys in Chromium and in WebKit. One format warning was a temporary file of the testers' browser.
- S7 round 2: D1 fixed, ACCEPTED, open blocking 0. The three copies are stopped.
- S8: "accept step 1, keep the labels, commit locally" (2026-12-29). S9: as built, traceability, SLICES, product specification.
