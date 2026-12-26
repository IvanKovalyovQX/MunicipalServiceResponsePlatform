# Acceptance: stage1-admin-departments (slice 8a-2)

**Round 1 of 3: ACCEPTED.** All 12 criteria passed. 0 blockers, 0 majors, 4 minors and some usability remarks (backlog B-09 to B-17).

| Checker | Verdict | Report |
|---|---|---|
| `tester-a` | ACCEPTED, 1 minor | `test-a.stage1-admin-departments.md` |
| `tester-b` | ACCEPTED, 1 minor | `test-b.stage1-admin-departments.md` |
| Accessibility | ACCEPTED, 2 minors | `nfr-accessibility.stage1-admin-departments.md` |

## Criteria

| AC | Priority | Checked by | Result |
|---|---|---|---|
| AC-01 | P1 | `tester-a` | PASS |
| AC-02 | P2 | `tester-a` | PASS |
| AC-03 | P1 | `tester-b` | PASS |
| AC-04 | P2 | automated: `admin-department-sync-race.spec.ts` | PASS |
| AC-05 | P2 | `tester-a` | PASS |
| AC-06 | P2 | `tester-b` | PASS |
| AC-07 | P1 | `tester-b` | PASS |
| AC-08 | P1 | `tester-b` | PASS |
| AC-09 | P2 | `tester-b`; last department: `admin-department-delete.spec.ts` | PASS |
| AC-10 | P2 | `tester-a`; simultaneous calls: `admin-department-concurrency.spec.ts` | PASS |
| AC-11 | P2 | automated: `admin-department-audit.spec.ts` | PASS |
| AC-NFR-01 | P2 | `tester-a` and the accessibility pass; axe on the stories: Storybook run | PASS |

The automated tests are in `services/catalog-service/test/integration/` and passed in the regression of this code (integration 962 of 962).

## SPEC-ISSUE
One, wording only (B-13): AC-08 says that the queue shows "(inactive)", but an executor with exactly one unit sees no unit there. The criterion is kept.
