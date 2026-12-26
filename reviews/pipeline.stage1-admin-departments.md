# Pipeline: stage1-admin-departments (Stage 1, slice 8a-2)

## Current state
Stage: S9 · accepted by the human
Open blocking: none
Next action: none, the run is closed. Not committed
Waiting for human: no

## Tier
Standard: new endpoints and one new screen under the existing rules for roles and sign-in. To be raised to Critical if the analysis shows that the rules of roles or of an executor's units change, or that existing rows are migrated; `risk-triage` may raise it.

## Scope
ADM-06 for departments: add, edit, delete; a new department gets a unit in every district. Not in this slice: routes edited by hand (8a-3), settings and blocking of staff (8b), the Help section (8c), stage 3. At most 12 criteria; if more are needed, split at S4.

## Timeline
- **Intake (2026-12-26):** from commit `4ddd01a` plus two uncommitted fixes the human asked for first (B-09 and B-11 of 8a-1): invisible characters are removed from category names, and a dialog that the browser closes while it is still needed opens again. Tests written first and seen failing; afterwards lint, types, stories 441, `catalog-service` unit 78 and admin integration 70, E2E 18 passed.
- **S1 (2026-12-26):** `ba-business` and `ba-technical` started in one batch.
- **S1 result, S2 (2026-12-26):** both MINOR QUESTIONS, no contradictions; 6 decisions for the human. Stopped at Gate 1.
- **Gate 1 (2026-12-26):** all six recommendations and the defaults agreed; ADM-06 extended with the agreed text. The two fixes committed locally on request. **S3:** `spec-writer` and `risk-triage` started in one batch.
- **S3 result (2026-12-26):** `spec.md`, 12 criteria (P1 4, P2 8; 1 NFR), 4 open items, none changes a criterion. `risk.md`: tier Standard; accessibility pass only, narrow; no security pass unless the diff touches access rules or other services. **S4:** `test-strategist` started.
- **S4 result (2026-12-26):** `test-plan.md`: unit 1, integration 8, API 3; acceptance `ui` 10, `automated` 2; E2E 0, provided that the route table of the panel moves to `routes.tsx` and the whole-panel story uses it. P-1 and P-2 were wording of AC-08; applied. Stopped at the approval gate.
- **APPROVAL GATE (2026-12-26):** the human approved the 12 criteria, the test plan, the risk result and OI-1 to OI-4. Locked with `guard.mjs approve`. **S5** started.
- **S5 result (2026-12-26):** built in the planned order. The route table of the panel is in `routes.tsx` and the whole-panel stories use it, so the E2E budget stays 0. One change in a shared component: `useHeadingFocus` takes the heading of `main`, because Storybook has a hidden `h1` of its own before it. Passed: lint, type check, unit (all packages; `catalog-service` 92, panel 32), Storybook 469, contract (first run, all packages), API `admin-departments.spec.ts` 2 of 2, `catalog-service` department integration 41. Criteria intact.
- **Deliberate breaks (test plan 6):** each made alone, seen failing for its reason, and reverted (checksums of the sources compared). Caught: 1 public list, 2 internal list (integration and the API chain: a closed unit was accepted in an access request), 3 submission rules, 4 synchronisation, 5 weaker lock (3 races), 6 active districts only, 7 code from the name, 8a disabled categories, 8b routes, 9 version, 10 role check (integration and 8 matrix cases), 11 audit after the commit, 12 "Try again" for departments only (stories "Failed" and "CategoriesFailed"). None was missed.
- **S6 (2026-12-26):** `code-reviewer` round 1 started; the regression (contract, integration, API, E2E) runs beside it.
- **S6 result (2026-12-26):** PASS, 0 blockers, 0 majors, 3 minors (backlog B-06 to B-08). No security pass needed: access rules, session and CSRF code, `identity-service` and `complaint-service` are untouched. B-08 is given to the testers to try by hand.
- **Regression before acceptance (2026-12-26):** all green at the first attempt, no refused database connection: lint, type check, unit, Storybook 469, contract 272, integration 962, API 1039, E2E 18. No code changed after it.
- **S7 round 1 (2026-12-26):** three copies with a fresh seed (`m` for `tester-a`, `n` for `tester-b`, `o` for accessibility), each with its own databases, ports, buckets and mail server. Preflight passed: all five staff accounts sign in with 2FA, a resident session works, the pages open, the roles get 401, 403 or 200 as they should.
- **Accessibility pass, round 1:** ACCEPTED, 0 blockers, 0 majors, 2 minors (B-09, B-10). The case of B-08 was tried by hand: the focused button stayed in the window. Copy `o` stopped.
- **Browser tests, at the human's request:** all run again headless on the same code: Storybook 469 of 469, E2E 18 of 18. No refused database connection.
- **S7 round 1 result (2026-12-26):** `tester-a` ACCEPTED (1 minor), `tester-b` ACCEPTED (1 minor, 1 wording SPEC-ISSUE), accessibility ACCEPTED (2 minors). All 12 criteria pass. Remarks in B-09 to B-17. Copies `m` and `n` stopped.
- **S8 (2026-12-26):** no code changed since the regression. Stopped for the human. Nothing committed.
- **SIGN-OFF (2026-12-26):** the human accepted the slice and asked for two small changes: the help sentence of B-12 (both languages) and `--headless` for the browsers of `tester-a`, `tester-b` and `nfr-tester`. No product code changed. **S9:** traceability, "As built", SLICES; `ba-spec-update` started.
- **S9 result (2026-12-26):** `PROJECT-SPECIFICATION.md` describes the slice (new section 3.10, older sentences corrected); one mismatch about a time goes to the backlog (B-18). Run closed. Nothing committed.
