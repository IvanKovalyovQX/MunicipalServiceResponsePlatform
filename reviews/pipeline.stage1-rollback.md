# Pipeline log: stage1-rollback (slice 9b-2)

## Current state

Stage: S9 · review round 2/3 · acceptance 2/3 (ACCEPTED)
Open blocking: none
Next action: none, the slice is closed; commit when the human asks
Waiting for human: no

## Log

- **Intake (2026-12-27).** Started with the human's "yep, commit 9b-1 locally, then start 9b-2". Tier: **Standard**: checks and an instruction, no product code expected. Q-6 of `reconcile.stage1-restore.md` is decided and is not asked again: back to `176750b` on the current database, then forward.
- **S1, S2 (2026-12-27).** Both analyses: MINOR QUESTIONS, no blocker. Four questions asked.
- **Gate 1 (2026-12-27).** The human: "agree with all four recommendations and the defaults".
- **S3 (2026-12-27).** Specification with 4 criteria and P-1 to P-10. Risk: Standard confirmed, no specialist pass. From the risk report added to the criteria: proof of the running version, volumes, no `NOTHING TO CHECK`.
- **S4 (2026-12-27).** Test plan: 4 criteria, all by the recorded trial, browser or reading; no new automated test. Its 9 SPEC-ISSUEs were applied (two were blocking: a window of 169 hours is not allowed; `test:stack` cannot run from the older folder).
- **Gate 2 (2026-12-27).** The human: "approve all, lock the criteria and run the trial". Criteria locked.
- **S5 (2026-12-27).** `--code` built; refused values, a start without it, a folder that cannot start: as specified. Comparison shown to fail for a changed row, a missing row, a missing and a changed object. Way back: S1 = S2, all journeys by API pass, both present browser sessions work.
- **S5, end of the trial (2026-12-27).** B6: `create` and `check` from the second folder pass, eight proofs. S3 = S4. All checks forward pass. S1 to S3 and S3 to S5: no missing row or object, every change explained. Shared containers (30) and volumes (265) the same. System removed. Two script mistakes on the way (a missing variable; following a closed complaint, which both versions refuse); no defect of the product. Tester A: AC-02 PASS.
- **S6, S7 (2026-12-27).** Round 1: review M-1 (the command of section 2 printed nothing), M-2 (no way forward after stopped containers); tester B D-1 (= M-1), D-2 (proofs not kept). Fixed in one batch. Round 2: tester B accepted; the review confirms the fixes and escalates that the new step contradicts a sentence of AC-04.
- **S8 (2026-12-27).** The human: "accept 9b-2, keep the infra:up step as an exception". The locked criteria are unchanged; the exception is in `spec.md` section 9 and `acceptance.stage1-rollback.md`. The scratch folder of the trial is deleted.
