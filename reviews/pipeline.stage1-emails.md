# Pipeline: stage1-emails (Stage 1, slice 7a)

## Current state
Stage: done · review 1/3 (PASS) · acceptance 1/3 (ACCEPTED) · accepted by the human on 2026-12-26
Open blocking: none
Next action: none. Slice 7b needs the human's approval
Waiting for human: no

## Tier
Standard: new emails under the existing rules for personal data and sending; no change to those rules, no migration of existing data expected. `risk-triage` may raise it.

## Scope
NOT-01, NOT-02, NOT-03, NOT-05, NOT-06, NOT-07, NOT-08. Not in this slice: NOT-04 (stage 2), SLA-01 to SLA-04 (7b), email templates in the admin panel (stage 3). At most 12 criteria; if more are needed, split at S4.

## Timeline
- **Intake (2026-12-25):** from commit `475f306`. Steps 1 to 6b are closed.
- **S1 (2026-12-25):** `ba-business` and `ba-technical` started in one batch.
- **S1 result (2026-12-25):** both MINOR QUESTIONS, no contradictions. **S2:** `reconcile.stage1-emails.md`, 9 questions. GATE 1: waiting for the human.
- **GATE 1 (2026-12-25):** the human agreed to Q-1 to Q-9 and DF-01 to DF-10, all as recommended. NOT-06 reworded in REQUIREMENTS. AC-48 of step 5 is superseded by this slice (its locked file is unchanged). **S3:** `spec-writer` and `risk-triage` started in one batch.
- **S3 result (2026-12-25):** `spec.md`, 12 criteria (P1 6, P2 6; 2 NFR), `risk.md`: tier Standard, passes security and performance (narrow), no accessibility pass. R-4 settled in the spec: `citizen.deleted.v1` is consumed. Fan-out of one closing to 200 subscribers goes to the performance pass, not to a criterion. The spec-writer's first write used the shell instead of the permitted tool; content checked, no other file touched. **S4:** `test-strategist` started.
- **S4 (2026-12-25):** `test-plan.md`: integration 9, API 2, acceptance only 1; acceptance check `ui` 10, `automated` 2; no new E2E test. It raised 8 problems; 7 settled in the criteria and spec, P-4 refused after a check of the code. APPROVAL GATE: waiting for the human.
- **APPROVAL GATE (2026-12-25):** approved by the human: 12 criteria, email and help texts, test plan, risk. Criteria locked. **S5** started.
- **S5 built (2026-12-25):** contracts, two reads, `notification-service` (tables, two consumers, own workers and connection pool), tests, help, ARCHITECTURE, TESTING. Full type check and lint pass. Passing: `notification-service` unit, contract (17) and integration (47); `complaint-service` contract (23) and the three affected integration files (18); `identity-service` contract (11) and two integration files; API `complaint-emails`, `complaint-events`, `gateway-bypass` (16). The full regression has not run yet. `guard.mjs verify`: intact.
- **Deliberate breaks (test plan 6), in a throwaway clone:** all nine failed the named test for the stated reason. 1 repeated read left out: `complaint-state` (2 SENT instead of 1). 2 `resolutionNo` ignored: `notification-recipients` (200 for 410). 3 author's fields for a subscriber: the same file (number, object). 4 deletions not consumed: `complaint-erasure`. 5 whole event repeated: `complaint-retry` (7 emails instead of 3). 6 call inside the consumer: `complaint-isolation`. 7 gateway credential accepted: `gateway-bypass` (200 for 401). 8 full address logged: `log-scan` (9 lines name a resident). 9 dates in UTC: `complaint-templates` (24 instead of 25 December). The clone is deleted; the working tree was not touched.
- **S6 round 1** started.
- **S6 round 1 (2026-12-25): PASS**, 0 blockers, 0 majors, 5 minors in `backlog.stage1-emails.md`.
- **Full regression (2026-12-25), local:** lint, type check, unit, contract, build: pass. API 978 and E2E 17: pass. Integration: the first run, in parallel with the other checks, had a hook timeout in `geo-service`; the second had one failure in `identity-service` `rate-limit.spec.ts` AC-82; the third passed in full (all 9 suites, 809 tests). AC-82 fails now and then because of a rounding error from step 1 (RG-1 in the backlog); the limiter is unchanged in this slice.
- **Upgrade and rollback (AC-10): PASS**; speed script run once. Both in `acceptance.stage1-emails.md`.
- **S7 round 1** started: tester A (copy a), tester B (copy b), security (copy c). Performance follows on its own.
- **S7 round 1, security: ACCEPTED**, 0 blockers, 0 majors, 2 minors (SEC-M1, SEC-M2 in the backlog).
- **S7 round 1, tester B: ACCEPTED**, no defects, 1 usability remark (TB-U1). Performance pass started on the API test stack while tester A was still working on copy a.
- **S7 round 1, tester A: ACCEPTED**, AC-01 to AC-09 all PASS, no defects. Waiting for the performance pass.
- **S7 round 1, performance: ACCEPTED**, 4 minors. All passes accepted in one round; no blocker or major in the whole run after S5.
- **Clean-up:** copies a, b, c with their databases, broker spaces, buckets and mail containers removed. Databases and broker spaces `*_acc_a/b/c` left by earlier steps had been replaced when these copies were made. Copies d to h and the containers `msrp-acc-clamav-*` of earlier steps were not touched.
- **S8:** waiting for the human.
- **S8 (2026-12-26):** 7a accepted by the human, who asked for a local commit without a push. **S9:** traceability, "As built" and SLICES done; `ba-spec-update` started for 7a only, since the description of 6b is on hold.
- **S9 done (2026-12-26):** product specification updated for 7a; 6b still to be described there. Run closed. Commits are local, not pushed.
