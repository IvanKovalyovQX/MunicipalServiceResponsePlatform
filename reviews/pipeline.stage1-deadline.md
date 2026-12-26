# Pipeline: stage1-deadline (Stage 1, slice 7b)

## Current state
Stage: done · review 1/3 (PASS) · acceptance 1/3 (ACCEPTED) · accepted by the human on 2026-12-26
Open blocking: none
Next action: none. Slice 8a needs the human's approval
Waiting for human: no

## Tier
Standard: new behaviour under existing rules for roles and personal data. `risk-triage` may raise it.

## Scope
SLA-01, SLA-02, SLA-03, SLA-04, with PRT-02 where the order depends on the priority. Not in this slice: SLA-05 and other settings screens (8b), LIF-11 and NOT-04 (stage 2). At most 12 criteria; if more are needed, split at S4.

## Timeline
- **Intake (2026-12-26):** approved by the human after slice 7a (`8caab70`). Two small fixes from the backlog of 7a (SEC-M1, RG-1) were made first and committed on their own.
- **S1 (2026-12-26):** `ba-business` and `ba-technical` started in one batch.
- **S1 result (2026-12-26):** both MINOR QUESTIONS, no contradictions. **S2:** `reconcile.stage1-deadline.md`, 4 questions, 11 defaults. GATE 1: waiting for the human.
- **GATE 1 (2026-12-26):** the human agreed to Q-1 to Q-4 and DF-01 to DF-11, all as recommended. **S3:** `spec-writer` and `risk-triage` started in one batch.
- **S3 result (2026-12-26):** `spec.md`, 12 criteria (P1 4, P2 8; 2 NFR), no open items. `risk.md`: tier Standard; performance pass (narrow), no security or accessibility pass. R-1 and R-2 are covered by spec 4.3, 4.4 and 5.1.
- **Early approval:** the human wrote "approve all, lock the criteria and start building" before the criteria and the test plan were ready. Nothing was locked; they are shown first. **S4:** `test-strategist` started.
- **APPROVAL GATE (2026-12-26):** the human approved everything a second time, after being told that the 12 criteria were ready and the test plan was still being written, and without waiting for the summary. The lock follows when the plan is in; wording fixes before that are the orchestrator's, changes of behaviour go back to the human.
- **S4 result, lock (2026-12-26):** `test-plan.md` ready. Its P-1 to P-6 were about how to test, not about the product, and were settled in the wording by the orchestrator. Locked with `guard.mjs approve`.
- **S5 (2026-12-26):** built as specified. Deliberate breaks 1 to 9 of the test plan, in a throwaway copy: every one is caught. Break 6 first hung its test instead of failing it; the test now fails with "The run does not end".
- **S6 round 1 (2026-12-26):** PASS, 0 blockers, 0 majors, 4 minors (`backlog.stage1-deadline.md`).
- **Regression before acceptance (2026-12-26, local):** lint, typecheck, unit, contract, build pass; API 979, browser 17, stories 389 pass. Integration 840 pass, but not in one go: run beside lint and type check, `geo-service` and `identity-service` tests timed out; alone, one `identity-service` test got PostgreSQL error 53300 (no free connections, several suites share one server) and one `media-service` test met another file first. Both suites passed in full when repeated. 7b changes neither service.
- **S7 preflight (2026-12-26):** two disposable copies, `i` (tester A) and `j` (tester B), started with the previous version of `complaint-service`; every control was tried.
- **S7 round 1 (2026-12-26): ACCEPTED** by tester A, tester B and the performance pass; 0 blockers, 0 majors. Minors and observations are in the backlog.
- **S8 (2026-12-26):** the human accepted the slice after the three reports were in, before `human-review.stage1-deadline.md` was written.
- **S9 (2026-12-26):** traceability, "As built", SLICES and `docs/PROJECT-SPECIFICATION.md` updated.
