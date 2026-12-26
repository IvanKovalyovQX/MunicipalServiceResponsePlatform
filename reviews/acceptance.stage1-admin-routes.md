# Acceptance: stage1-admin-routes (slice 8a-3)

**Round 1 of 3: ACCEPTED.** All 12 criteria passed. 0 blockers, 0 majors, 1 minor and some observations (backlog B-08 to B-13). No SPEC-ISSUE.

| Checker | Verdict | Report |
|---|---|---|
| `tester-a` | ACCEPTED, no defects | `test-a.stage1-admin-routes.md` |
| `tester-b` | ACCEPTED, no defects | `test-b.stage1-admin-routes.md` |
| Accessibility | ACCEPTED, 1 minor | `nfr-accessibility.stage1-admin-routes.md` |

## Criteria

| AC | Priority | Checked by | Result |
|---|---|---|---|
| AC-01 | P1 | `tester-a` | PASS |
| AC-02 | P2 | `tester-a`; pages with `limit=2`: `admin-route-reads.spec.ts`, `admin-panel/src/api.spec.ts`; no districts: story `NoDistricts` | PASS |
| AC-03 | P1 | `tester-b` | PASS |
| AC-04 | P1 | `tester-b`; the 409 of both transfers: `tests/api/src/admin-routes.spec.ts` | PASS |
| AC-05 | P2 | `tester-b` | PASS |
| AC-06 | P2 | `tester-b` | PASS |
| AC-07 | P2 | `tester-b` | PASS |
| AC-08 | P1 | `tester-a` | PASS |
| AC-09 | P2 | `tester-b`; simultaneous calls: `admin-route-races.spec.ts` | PASS |
| AC-10 | P2 | `tester-a`; simultaneous calls: `admin-route-races.spec.ts` | PASS |
| AC-11 | P2 | automated: `admin-route-change.spec.ts` | PASS |
| AC-NFR-01 | P2 | `tester-a` and the accessibility pass; axe on the stories: Storybook run; help files: `scripts/help.spec.mjs` | PASS |

`admin-route-*.spec.ts` are in `services/catalog-service/test/integration/`. All automated tests passed in the regression of this code: contract 286, integration 978, API 1061, E2E 18, Storybook 496, and unit, lint and type check.

## Limits of the checks
- The testers chose units in the native list by script, because headless Chromium does not change it with arrow keys.
- `tester-b` submitted complaints through the control page, not the form for residents.
- Charter 3 was tried without an open deletion dialog or category form, charter 4 with four districts only.
