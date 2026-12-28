# Pipeline: stage1-missed-checks (slice 9d-1)

## Current state

Stage: done · review round 2/3 (PASS) · acceptance 3/3
Open blocking: none
Next action: none, 9d-2 follows (`pipeline.stage1-browsers.md`)
Waiting for human: no

Tier: Standard. Checks and tests of finished behaviour; the only expected product changes are small repairs of what they find.

## Log

- **S1 (2026-12-28).** Started after the human's "yep, start 9d with the analysis".
- **S2.** Both analyses: minor questions. Experiments settled the language of the stories, cookies and Tab in WebKit; Firefox does not start on this computer.
- **Gate 1 (2026-12-28).** The human: "agree with all eight recommendations, nobody uses a 6a installation". Split into 9d-1 and 9d-2 (`stage1-browsers`).
- **S3, S4 (2026-12-28).** 12 criteria (P1 6, P2 6), 45 single checks (B 29, S 6, X 10), no new browser journey. Added after comparing spec and risk: charters, markup, texts, announcements, two tabs. Open for the human: D-09 (cache header of stored files).
- **Gate 2 (2026-12-28).** The human: "approve all, lock the criteria, repair the photo links first".
- **S5 (2026-12-28).** D-09: test in `links.spec.ts` failed (header missing), passes after `ResponseCacheControl` in `link`; media integration 173/173.
- **S6 round 1 (2026-12-28).** PASS, 2 minors to the backlog.
- **2026-12-28.** The human wrote "accept 9d-1, commit locally, then start 9d-2" before the round had started. Not taken as the sign-off: no check has a result yet (AC-09). Asked again at S8.
- **Regression after the repair (2026-12-28).** Integration (media 173, complaint, backup 236 and 20), API 1100, e2e 18, stories 609, unit, contract, typecheck, build: passed. `pnpm lint` stops on 4 errors in untracked old scripts of `reviews/acceptance-state/`; the changed service and Prettier are clean.
- **S7 round 1 started (2026-12-28).** Preflight of copies y and z passed.
- **S7 parts.** B1: 4 of 4 passed. Security: 6 of 6 passed, D-09 proven in the browser with a control file; 1 minor (R-3).
- B2: 9 of 9 passed; 1 minor (R-4). Copy y rebuilt for B3.
- **Counting.** The guard allows two runs of a tester in one round, and the test plan has four parts for tester B and three for accessibility and security together. B3, B4 and X3 therefore count as round 2; they are the first run of these checks, not a repetition. Round 3 is left for the one recheck.
- **X1, X2.** Six of eight keyboard screens passed, also zoom, axe and announcements. Failed: A-1 (reopening form: focus lost when the session has ended at "Send"; `citizen-web`) and A-2 (staff card: no visible focus on the map; `packages/map`, shared, so the human was asked). **B3:** 7 of 7 passed (six help articles, S-EXPLORE with three charters), minors R-5 to R-7.
- **X3:** failed by A-4 (major, `admin-panel`: focus lost when a dialog is closed and the list cannot be read); the rest passed, 53 axe states without a violation; minor R-8. Copy z stopped.
- **B4:** 9 of 9 passed. **The full round is over:** 45 checks, 42 passed, 3 failed (A-1, A-2 blockers; A-4 major). Copies y and z stopped. Repairs of A-1 and A-4 started; A-2 waits for the human.
- **Repairs (2026-12-28).** A-1: `complaint-pages.tsx`, story `SessionEndsAtReopening`. A-4: `reasons.tsx`, stories `ListFailsUnderDialog`, `ListFailsAfterDialog`. All three stories failed before the repair (focus on the body) and pass after it; both story files 50 of 50, lint and typecheck of both applications passed. Not reviewed yet: one review together with A-2.
- **A-2 (2026-12-28).** The human: "yep" (typed as "нуз") to the repair in the shared map code. `packages/map/src/map.css`; story `Staff/Complaint map › FocusIsVisible` failed before (outline 5 px outside) and passes after it; the picture shows the frame. It covers both maps, because both use `use-map.ts`.
- **S6 round 2.** PASS, 4 minors (R-9 to R-12).
- **Wider regression 2 (2026-12-28).** ESLint, Prettier, typecheck, unit, contract, integration, e2e (18), stories (613), build: exit 0. **API: exit 1** (1095 passed, 1 failed, 4 did not run); the cause is being looked for. An earlier version of this line wrongly said that API had passed. The rule of `map.css` is in the built applications.
- **API failure, cause (2026-12-28).** `admin-reasons.spec.ts:104` (8b-2 AC-03): all three emails of the author had arrived, but the receipt came after the rejection. By reading: `notification-service` sends with several workers at once, and no requirement promises an order. The test took the newest email without waiting for the receipt first, as `complaint-emails.spec.ts` does. Repair: the test waits for the receipt before it rejects; no assertion changed, no product code changed. The four tests after it in the file did not run. **Not run again yet:** the whole API suite runs when copy z has stopped.
- **S7 round 3 (recheck).** Accepted, 0 blockers, 0 majors: A-1, A-2 (staff card, city map, district map) and A-4 (8 of 8) passed. Copy z stopped. The whole API suite is running again.
- **Record (AC-09).** 45 checks and the exception: 41 passed, 4 repaired, 1 exception; checked by a script. Backlog R-13 added.
- **API suite again (2026-12-28).** 1100 passed, exit 0, with the repaired test. **S8:** summary given to the human, waiting for the sign-off.
- **S8 accepted (2026-12-28).** The human: "yep, run the complete set once at the end" (acceptance of 9d-1 with R-3, R-5 and R-13 left in the backlog; the second half is the way of testing in 9d-2). **S9:** as built, traceability and SLICES written.
- **S9 done (2026-12-28).** `PROJECT-SPECIFICATION.md` updated (the agent wrote it with a script instead of the file tools; the difference was read and touches only that file). Slice closed, committed locally.
