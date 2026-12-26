# Pipeline: stage1-admin-routes (Stage 1, slice 8a-3)

## Current state
Stage: closed · accepted by the human on 2026-12-26
Open blocking: none
Next action: none
Waiting for human: no

## Tier
Standard: new endpoints and one new screen under the existing rules for roles and sign-in. To be raised to Critical if the analysis shows that those rules change or that existing rows are migrated; `risk-triage` may raise it.

## Scope
ADM-06 for routes: a platform admin chooses the unit for each category and district of a city, and sees missing routes. Not in this slice: settings and blocking of staff (8b), the Help section (8c), stage 3. At most 12 criteria; if more are needed, split at S4.

## Timeline
- **Intake (2026-12-26):** from commit `a943c97` (8a-2, committed locally at the human's request, not pushed).
- **S1 (2026-12-26):** `ba-business` and `ba-technical` started in one batch.
- **Early agreement (2026-12-26):** the human wrote "agree with all recommendations and defaults" while both analyses were still running. It is applied to ordinary questions; the list is shown afterwards. A question that changes a requirement in an unexpected way, permissions or existing data goes back to the human, and the approval gate stays.
- **S1 result, S2 (2026-12-26):** both MINOR QUESTIONS, no contradictions. 6 questions answered as recommended by the early agreement, defaults applied, 8 points settled: `reconcile.stage1-admin-routes.md`. ADM-06 extended with the agreed text. **S3:** `spec-writer` and `risk-triage` started in one batch.
- **S3 result (2026-12-26):** `spec.md`, 12 criteria (P1 4, P2 8; 1 NFR), 3 open items, none changes a criterion. `risk.md`: tier Standard; accessibility pass only, narrow; no security pass unless the diff touches access rules or other services. Two clarifications from `risk.md` added to the spec by the orchestrator (R-1 in the help, R-3 for the number of missing routes); the open point of `risk.md` on S-4 against S-6 is answered in spec 4.2 (409). **S4:** `test-strategist` started.
- **S4 result (2026-12-26):** `test-plan.md`: integration 8, API 4; acceptance `ui` 11, `automated` 1; E2E 0. Wording points W-1, W-2, W-S1 and W-S2 applied; none changes the intended behaviour. W-2 makes the access criterion able to fail; W-S2 prevents that a second "Save" after a refused unit removes the route. The criteria start from a restored state, not always from a fresh seed. Stopped at the approval gate.
- **APPROVAL GATE (2026-12-26):** the human approved the 12 criteria, the test plan, the risk result and OI-1 to OI-3. Locked with `guard.mjs approve`. **S5** started.
- **S5 done (2026-12-26).** Built as specified, no SPEC-ISSUE. Run on this code: lint, typecheck, unit (all packages), contract tests of the panel, gateway and catalog, 27 stories of the routes page, `guard.mjs verify` intact. API subset: 56 passed, 1 failed (`staff.spec.ts`, AC-39): the filter with `--no-deps` started it before the sign-in setup had finished; the full regression decides.
- **Deliberate breaks (test-plan 6):** 1 to 15 made one at a time in copies of the repository, never in the working tree; each failed at least one planned test for its reason. 5 was tried in the query and in the domain rule, 12 as "same is recorded" and as "record after the commit". For 4 the unit test was run and not the story; for 14 the integration test and not the API matrix.
- One helper moved: `goToHeading` from `departments.tsx` to `go-to-heading.ts`, now used by two pages. `oneAfterAnother` moved from the department race test to `admin-support.ts`.
- **S6, review round 1: PASS.** 0 blockers, 0 majors, 3 minors, all in the backlog (B-04 to B-06). SKILL-IMPROVEMENT proposed (B-07). No code changed after it. All Storybook tests passed (exit 0) on this code.
- **Regression on the final code:** contract 286, integration 978, API 1061, E2E 18, Storybook 496, all passed; no refused database connection. The older API test that failed in the filtered run (AC-39) passes in the full one.
- **Preflight round 1:** three disposable copies (p for `tester-a`, q for `tester-b`, r for accessibility), all accounts signed in, `reset`, `report`, `resolve`, stop and start tried on each. The first attempt found that the residents of the control page were not signed in (environment fault, corrected and the copies made again).
- **S7, acceptance round 1: ACCEPTED** by `tester-a`, `tester-b` and accessibility. 0 blockers, 0 majors, 1 minor, no SPEC-ISSUE; observations in the backlog (B-08 to B-13). No code changed since the regression. Copies p, q and r stopped.
- **S8:** waiting for the human.
- **SIGN-OFF (2026-12-26):** the human accepted the slice ("accepted", typed on the Ukrainian keyboard layout). B-07 was not clearly answered and is not applied. **S9:** traceability, "As built" and SLICES written; `ba-spec-update` started.
- **B-07:** the human approved both rules; `skill-improver` added them to the `developer` skill.
- **S9 result:** `PROJECT-SPECIFICATION.md` describes the slice (new section 3.11); no mismatch between spec and code. Run closed. The human asked for a local commit without a push.
