# Pipeline: stage1-admin-categories (Stage 1, slice 8a-1)

## Current state
Stage: closed · accepted by the human · review 1/3 · acceptance 2/3
Open blocking: none
Next action: none. 8a-2 needs the human's go-ahead
Waiting for human: no

## Tier
Standard: a new application and new endpoints under the existing rules for roles and sign-in. To be raised to Critical if the analysis shows that those rules change; `risk-triage` may raise it.

## Scope
ADM-06 for categories, ADM-07, and the first version of `admin-panel` (sign-in of the platform admin, choice of a city). Not in this slice: departments (8a-2), routes edited by hand (8a-3), settings and blocking of staff (8b), the Help section (8c), stage 3 (ADM-01 to ADM-05, ADM-09 to ADM-11). At most 12 criteria; if more are needed, split at S4.

## Timeline
- **Intake (2026-12-26):** from commit `bec1d2e`. Slice 8a was too large; the human agreed to three slices and to start with this one.
- **S1 (2026-12-26):** `ba-business` and `ba-technical` started in one batch.
- **Early agreement (2026-12-26):** the human wrote "agree with all recommendations and defaults" while the analyses were running. It is applied to ordinary questions; the list is shown, and the approval gate stays.
- **S1 result, S2 (2026-12-26):** both MINOR QUESTIONS. 7 questions and 15 defaults as recommended, 4 differences settled by the orchestrator: `reconcile.stage1-admin-categories.md`. **S3:** `spec-writer` and `risk-triage` started in one batch.
- **Early approval (2026-12-26):** the human wrote "approve all, lock the criteria and start building" while `spec-writer` and `risk-triage` were still running and no test plan existed. Nothing is locked; the criteria and the plan are shown first.
- **S3 result (2026-12-26):** `spec.md`, 12 criteria (P1 4, P2 8; 1 NFR), no open items. `risk.md`: tier Standard; security and accessibility passes, both narrow; no performance pass. Two points settled by the orchestrator: a category disabled by hand in the database cannot be deleted before it is disabled again in the panel (R-1), and all-or-nothing saving went into AC-11. **S4:** `test-strategist` started.
- **APPROVAL GATE (2026-12-26):** the human approved everything after seeing the 12 criteria in plain words and the risk result, and after being told that the test plan was still being written and could change wording. The lock follows when the plan is in; fixes of wording and test method before that are the orchestrator's, a change of behaviour or a split of the slice goes back to the human.
- **S4 result, lock (2026-12-26):** `test-plan.md`: unit 1, integration 9, API 2; acceptance `ui` 11, `automated` 1; one new E2E journey, because the panel is a new application. P-1 to P-12 were wording and test method; applied. No split recommended. Locked with `guard.mjs approve`. **S5** started.
- **S5 result (2026-12-26):** built as specified. Passed on the way: lint, type check, unit, build, 49 panel stories, contract tests of the changed pairs, new integration tests, 43 selected API tests, the new journey. Placement that differs from the plan: the exact-text check of 4.4 stands in `packages/i18n/src/complaint-texts.spec.ts` beside the other tables, not in a new `admin.spec.ts`.
- **Deliberate breaks (2026-12-26, test plan 6):** 13 variants of the 10 breaks, each in its own copy of the service in a throwaway clone; the repository was not touched. All caught by the planned tests for the expected reason:

| # | Variant | Failed |
|---|---|---|
| 1 | Weaker lock of the city | `admin-sync-race` 4 of 4 |
| 2 | Deletion without version and state | `admin-delete-unclear` (d) 2 |
| 3 | `<=` for the 10 s; time kept on a second disabling | `deletion.spec` 1; `admin-delete` 1, `admin-change` 1 |
| 4 | Unclear answers allow deletion | `admin-delete-unclear` 3 |
| 5 | No role check | `admin-access` 3 (the API matrix was not run against the break) |
| 6 | Routes not moved; every route moved | `admin-change` 1; `routes.spec` 1, `admin-change` 1 |
| 7 | No audit trigger | `admin-audit` 1 |
| 8 | Record after the commit | `admin-audit` 1 |
| 9 | No limit for the submission; none for staff actions | `category-save-bound` 1 each |
| 10 | Gateway credential accepted | `category-read` 1 (`gateway-bypass` was not run against the break) |

- **S6 (2026-12-26):** `code-reviewer` round 1 started.
- **S6 result (2026-12-26):** PASS, 0 blockers, 0 majors, 6 minors (backlog B-01 to B-06). No code changed after it.
- **Regression before acceptance (2026-12-26), first run:** lint, type check, unit, contract (from an empty `pacts/`), Storybook 438, build and E2E 18 of 18 passed. Two failures, neither in product code:
  1. Integration, `identity-service` `database-outage.spec.ts`: two of 25 answers were 500. The log of PostgreSQL shows two refused connections ("too many clients") in that second. The suites of four services ran together, and the new tests of `catalog-service` made the overlap longer; a repeat passed with 84 of 100 connections in use. Now `identity-service` runs by itself, in `package.json` and in CI.
  2. API, `catalog-sync.spec.ts`: with a third file in the project, one worker got two groups of the same file and ran its `beforeAll` twice. The project now keeps each file whole (`fullyParallel: false`). No assertion changed.
- **Regression, second run:** integration 920 of 920 and API 1016 of 1016 passed, no refused connection (at most 82 in use, during the API suite). Everything else had passed on the same product code.
- **S7 round 1 (2026-12-26):** `tester-b` ACCEPTED, no defects (AC-02, 04, 06, 07, 08, 09, 11). `tester-a` REJECTED: 1 major. AC-01, 04, 05, 10 and the interface part of NFR-01 passed; AC-06 and AC-08 only in part, both passed at `tester-b`.
  - **D-01 (major, AC-03):** after a failure of `catalog-service`, "Try again" repeated only the request for categories, so the main departments were missing. Missed before because the story "Failed" let only one of the two requests fail and did not look at the department. Fix in `apps/admin-panel/src/categories.tsx`: the list needs both answers, and "Try again" asks for both. Stories "Failed" (both fail) and "DepartmentsFailed" failed before the fix and pass after it; 50 of 50 stories of the panel pass.
- **Security pass, round 1:** ACCEPTED, 0 blockers, 0 majors, 3 minors (B-09, B-10). Accessibility pass started on copy `k`, with the fix of D-01.
- **Accessibility pass, round 1:** ACCEPTED, 0 blockers, 0 majors, 7 minors (B-11 to B-17). It also read the help articles in both languages: same content, and true to the screens. Blocking findings of round 1 in total: 1 (D-01). **Round 2** started: `tester-a`, AC-03 only.
- **S7 round 2:** `tester-a`: D-01 fixed, AC-03 passes, ACCEPTED. Blocking findings per round: 1, 0.
- **Regression on the final code (2026-12-26):** lint, type check, unit, build, stories 439, contract 258, integration 920, API 1016, E2E 18: all passed at the first attempt, except lint, which first complained about page snapshots of the testers' browser in the ignored `.playwright-mcp/` (moved out). No refused database connection. Criteria intact.
- **S8:** stopped for the human. Nothing committed.
- **SIGN-OFF (2026-12-26):** the human accepted the slice as it is. **S9:** traceability, "As built", SLICES; `ba-spec-update` started.
- **S9 result (2026-12-26):** `PROJECT-SPECIFICATION.md` describes the slice; the file name of the migration in spec 5.6 corrected. Committed locally at the human's request (`015d215`), not pushed. Run closed.
