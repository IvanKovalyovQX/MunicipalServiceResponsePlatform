# Pipeline log: stage1-restore (slice 9b)

## Current state

Stage: done · review round 3/3 (PASS) · acceptance 2/3 (ACCEPTED) · accepted by the human on 2026-12-27
Open blocking: none
Next action: none. Slice 9b-2 only with the human's approval
Waiting for human: no

## Log

- **Intake (2026-12-27).** Started with the human's "yep" after 9a was closed. Tier: **Critical**: it writes personal data into a working system, ends sessions and deletes accounts. The decisions D-1 to D-6 of `reconcile.stage1-check.md` are made and are not asked again.
- **S1, S2 (2026-12-27).** Both analyses: MINOR QUESTIONS. Six decisions asked.
- **Gate 1 (2026-12-27).** The human: "agree with all six recommendations and the defaults". 9b is split; this log is for 9b-1.
- **S3 (2026-12-27).** Specification with 12 criteria and 12 proposals; OI-1 (lost 2FA key) goes to the human. Risk: security and performance passes mandatory. Corrected after comparing both: `ANALYZE` before the databases are closed, foreign objects in a repeat, forgotten deletions, server log, another key in the shell, the limit of the number jump.
- **S4 (2026-12-27).** Test plan: 6 criteria on a whole disposable system, 5 by integration, AC-10 by hand; `ui` 6, `automated` 6; E2E budget 0; 25 deliberate breaks. Its 13 SPEC-ISSUEs were applied.
- **Gate 2 (2026-12-27).** The human: "approved" (criteria, plan, risks, P-1 to P-12 with `--lost-2fa-key`). Criteria locked.

- **S5 (2026-12-27).** Built. Deviations from the plan: the cases of `email-age.spec` are in `event-window.spec` and `restore-events.spec`; `test:stack start|stop` also takes the folder; `up --system --from <folder>` was added for large data.
- **S5, memory.** A 512 MB video took 310 to 386 MB. Now pieces of 64 KB, the code of the services loaded before the copying, and `--max-semi-space-size=1` in `backup:restore`: 167 and 208 MB in two runs beside other tests (limit 300).
- **S5, runs.** Unit: 19 of 19 packages. Integration of `backup`: 225 of 226; the one time-out is a sleep of the computer (`pmset`: 184 s from 17:48:14, the test took 184.5 s), and its file passed twice afterwards; `restore-refused` rerun with one more case, 22 of 22. System 20 of 20. Identity: integration 131, contract 11. API: 13 (`resident`, `complaint-deletion`, `media-deletion`). Lint and type check clean. The CI jobs have not run: there is no remote.
- **S5, deliberate breaks.** All 25 (29 runs of variants) were caught in copies of the repository. Break 16 was first made with the real clock and was then seen only by the unit test; with the clock of the restore the integration test fails too.
- **S5, instruction.** Tried on two disposable systems: restore, start, verify, create, check; copying of volumes, removal of the originals, start from the copy.
- **S6, round 1 (2026-12-27).** Changes requested: 0 blockers, 2 majors, 7 minors. M1: the target is now looked at again after the question and after the list was read, before anything is written; three new cases failed before the fix and pass after it. M2: a leak test of an interrupted restore was added; it passed at once, so there was no leak. Run after the fix: `restore-refused` 25, `restore` 7, `restore-interrupt` and `restore-bad-set` 20, `restore-leak` 4 (before the fix of M1), type check, lint of the package.
- **S6, round 2 (2026-12-27).** PASS: M1 and M2 closed, one minor to the backlog.
- **Rerun after the fix (2026-12-27).** System 20, `restore-deleted` 7, `restore-events`, `restore-leak`, `restore-leak-identity`, `restore-size`: 45 of 45 in two lanes. With the 52 before, every test of the restore ran on the final code.
- **S7 preflight.** Large set `20261227T162648Z`: Kyiv map (132,602 objects), 5,002 complaints, 3,013 photos and videos, 21 staff with 2FA, 1.7 GB.
- **S7, round 1, performance (2026-12-27).** ACCEPTED, 2 minors. Restore 48 s, tool 291 MB, API 5 s after the start, `Verified` 9 s. The row for `BACKUP.md` is added.
- **S7, round 1, others (2026-12-27).** Tester A not accepted (AC-10), tester B rejected (B-01), security rejected (N-1). N-1, N-3 and the guide are fixed; run after it: `start`, `settings`, `restore` 23, `restore-interrupt` 7. See `acceptance.stage1-restore.md`.
- **Fix of B-01 (2026-12-27).** The human approved: lists of all readable backups together (D-11 changed in the spec). Test of the scenario failed before and passes after. Full run: 254 backup, restore and system tests, 124 unit tests, type check and lint pass; 4 breaks caught.
- **S6, round 3 (2026-12-27).** PASS, 4 minors. Two sentences of the guide and the missing test (a list that does not load) were done at once, because AC-10 is retested and the test is the only guard of that rule; the test fails with the mistake put in. The upload bucket went to the backlog.
- **S7, round 2 (2026-12-27).** Tester A, tester B and security ACCEPTED. All disposable systems are removed.
- **S8 (2026-12-27).** The human: "accepted", with both proposed changes. Complaint numbers now go on from the highest value of all readable backups (P-4): the new case in `restore-events.spec` gave 110008 before the change and 110501 after it. The exit code of an unknown set is 2 in the spec and the guide. Run on the final code: `restore-events`, `restore-deleted`, `restore`, `restore-interrupt`, `restore-bad-set` 49 of 49; `system/platform` 11 of 11; unit 125; type check and lint of the package. Not run again: `restore-refused`, `restore-leak`, `restore-leak-identity`, `restore-size`, `system/losses`. No code review or tester has seen this change.
- **S9 (2026-12-27).** "As built", `traceability.md`, `PROJECT-SPECIFICATION.md` (10.2), `SLICES.md` and four rows of the 9a backlog updated.
