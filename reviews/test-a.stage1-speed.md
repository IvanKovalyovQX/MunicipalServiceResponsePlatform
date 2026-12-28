# Test A: stage1-speed (slice 9c), round 1

## 1. What was checked and how

- Date: 2026-12-28. Documents only; no browser, no application, no accounts, no run of anything.
- Commit: not verified from the run record (it could not be read). HEAD at session start was `4f272ec` with uncommitted changes.
- Read: `docs/specs/stage1-speed/acceptance-criteria.md`, `traceability.md`, `spec.md`, `test-plan.md`, `.claude/skills/delivery-pipeline/SKILL.md`.
- **ENV-BLOCKED for AC-08:** `pipeline-guard` allows this role to read only `docs/specs`, `docs/product`, `reviews/test-a.*`, `reviews/acceptance-state`, `.claude/skills` and `README.md`. It refused `docs/app-core/SPEED.md`, `docs/app-core/TESTING.md` and `.cache/speed/2026-12-28T08-17-15-120Z/record.md`, and it refused the three file-name searches for the traced tests. No other tool was used to get at them. This is a limit of the test setup, not a product defect.

## 2. Results

| AC-ID | Result | Evidence |
|---|---|---|
| AC-08 (P2) | **NOT RUN** | None of the three documents could be read. No figure was compared; no statement about contents, limits, secrets or `TESTING.md` section 7 is made. |
| AC-09 second part (P2) | **FAIL** (A-01) | `traceability.md` names a file for each part, but not a test for each. Existence of the files and fit of their titles: NOT RUN (refused by the guard). |

AC-09 detail, from `traceability.md`:

- Named for NFR-06: `broker-outage.spec.ts` (with AC numbers of other slices), `complaint-retry.spec.ts`, `dependency-down.spec.ts`. The email part is there, analytics is noted as "Not built: stage 2", API-16 as "a gap for 9f". These three notes satisfy the AC.
- Named for PRT-04: `status-seen.spec.ts` (take, return, transfer), `staff-close.spec.ts` (close), `admin-reasons.spec.ts` and `complaint-emails.spec.ts` (reject). All five actions have a file.

## 3. Defects

### A-01: traceability does not name the tests (major)

- AC: AC-09.
- Steps: open `docs/specs/stage1-speed/traceability.md`, tables "NFR-06" and "PRT-04".
- Expected: "names file and test" for NFR-06 and PRT-04.
- Actual: no row gives a test title. `complaint-retry.spec.ts`, `dependency-down.spec.ts` and `status-seen.spec.ts` are file names only. Some other rows add an AC number (`AC-28 of 6a`, `AC-03`) or a short description ("reads the reason on the own page"), which narrows the search but is not given for every row.
- Severity: major, because a P2 criterion is not met as written. The fix is a few lines in one document: add the title (or a distinctive part of it) to every row. The title planned in `test-plan.md` for `status-seen.spec.ts` is "stage1-speed AC-09 PRT-04: the resident reads each new status after take, return and transfer"; whether the file really has it was not checked.

## 4. SPEC-ISSUEs

None against the acceptance criteria.

Setup issue (not a SPEC-ISSUE): `test-plan.md` 3.3 and row AC-08 expect a tester to read `SPEED.md`, `TESTING.md` section 7 and the run's `record.md`, but the guard for this role does not allow any of them.

## 5. NOT RUN

| Item | Reason | Who can still do it |
|---|---|---|
| AC-08, all of it, including the figure-by-figure comparison of `SPEED.md` section 3 with `record.md` | Read refused by the guard | A checker whose permitted paths include these files, or the human at S8. The human may also widen this role's read list. |
| AC-09: existence of the named test files and fit of their titles | File search and source refused by the guard | Same |
| Release preparer's reading of `SPEED.md`: follow it start to end, recovery after a failed or killed run, no mistaking it for proof about real servers, figures consistent with verdict and limits | `SPEED.md` could not be read. `spec.md` 5.8 says what the page should hold, which is not evidence that it does. | Same |

## 6. Verdict

**REJECTED.** Blockers: 0. Majors: 1 (A-01). Minors: 0.

The rejection rests only on A-01. Fixing it would not make the slice accepted by this tester: AC-08 has not been checked at all and still needs a result.
