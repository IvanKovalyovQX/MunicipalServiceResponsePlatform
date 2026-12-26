# Acceptance: stage1-admin-categories (slice 8a-1)

**Result: ACCEPTED by the agents after 2 rounds (2026-12-26). Accepted by the human on 2026-12-26.**

| Pass | Round 1 | Round 2 | Report |
|---|---|---|---|
| Tester A: AC-01, 03, 04, 05, 10, NFR-01 | REJECTED, 1 major (D-01, AC-03) | ACCEPTED: D-01 fixed, AC-03 passes | `test-a.stage1-admin-categories.md` |
| Tester B: AC-02, 04, 06, 07, 08, 09, 11, regression | ACCEPTED, no defects | not needed | `test-b.stage1-admin-categories.md` |
| Security, narrow | ACCEPTED, 3 minors | not needed | `nfr-security.stage1-admin-categories.md` |
| Accessibility, new screens | ACCEPTED, 7 minors | not needed | `nfr-accessibility.stage1-admin-categories.md` |

No SPEC-ISSUE. Tester A looked at AC-06 and AC-08 only in part; both passed at tester B.

**D-01:** "Try again" after a failure of `catalog-service` brought the categories back without their main departments. The fix changes one page of the panel, no permission, personal data, migration or contract, so it needed no code review of its own.

## Automated criteria and parts

| AC | Tests | Last run |
|---|---|---|
| AC-11, record that cannot be written | `catalog-service` `admin-audit.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-02, CSRF and internal address | `tests/api` `permissions.spec.ts`, `gateway-bypass.spec.ts`; `catalog-service` `admin-access.spec.ts`; `complaint-service` `category-read.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-05, codes and reasons of the API | `catalog-service` `category-texts.spec.ts`, `admin-input.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-08, 9.999 s and 10.000 s | `catalog-service` `deletion.spec.ts`, `admin-delete.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-09 (c) | `complaint-service` `category-save-bound.spec.ts`; `scripts/deletion-timing.spec.mjs` | PASS, full regression on the final code, 2026-12-26 |
| AC-09 (d) | `catalog-service` `admin-delete-unclear.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-10, two additions at once | `catalog-service` `admin-concurrency.spec.ts` | PASS, full regression on the final code, 2026-12-26 |
| AC-NFR-01, axe and exact texts | stories of `apps/admin-panel` (50); `packages/i18n` `complaint-texts.spec.ts` | PASS, 2026-12-26 |

## Checked by the orchestrator

- **Upgrade:** both testers upgraded a copy of `bec1d2e` whose `.env` lacked the three new variables. The script added exactly those and changed no older line; signing in to the panel works although `ALLOWED_ORIGINS` names only the two old applications.
- **AC-04:** tester B sent both complaints as R2 instead of R1. That makes no difference to the routes.
- **Help article:** tester A may not read `docs/help`; the accessibility pass read both languages against spec 5.8 and the screens, and `scripts/help.spec.mjs` checks the roles and headings.
