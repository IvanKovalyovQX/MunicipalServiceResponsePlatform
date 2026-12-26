# Traceability: stage1-admin-departments

Made on 2026-12-26 from `test-plan.md` and the tests that exist. Results: the full regression of 2026-12-26 on the accepted code and acceptance round 1, see `reviews/acceptance.stage1-admin-departments.md`. Testers checked every criterion by hand except AC-04, AC-11 and the automated parts listed there.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ADM-06, ROLE-01, ROLE-02, ROLE-04, D-17, D-22 | `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `services/catalog-service/test/integration/admin-department-access.spec.ts`, `apps/admin-panel/src/session.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-02 | P2 | ADM-06, D-13, D-19 | `services/catalog-service/test/integration/admin-department-reads.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-03 | P1 | ADM-06, D-04, D-09, D-10, D-21 | `services/catalog-service/test/integration/admin-department-add.spec.ts`, `services/catalog-service/src/domain/department.spec.ts`, `tests/api/src/admin-departments.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-04 | P2 | ADM-06, D-10, D-14 | `services/catalog-service/test/integration/admin-department-sync-race.spec.ts` |
| AC-05 | P2 | ADM-06, D-07, D-08, D-25 | `services/catalog-service/src/domain/department.spec.ts`, `services/catalog-service/test/integration/admin-department-input.spec.ts`, `apps/admin-panel/src/department-form.stories.tsx` |
| AC-06 | P2 | ADM-06, D-03 | `services/catalog-service/test/integration/admin-department-change.spec.ts`, `services/catalog-service/src/domain/department.spec.ts`, `tests/api/src/admin-departments.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-07 | P1 | ADM-06, D-06, D-11 | `services/catalog-service/test/integration/admin-department-delete.spec.ts`, `services/catalog-service/src/domain/department.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-08 | P1 | ADM-06, ADM-04, LIF-08, LIF-09, STF-03, D-01, D-05, D-12, D-16 | `tests/api/src/admin-departments.spec.ts`, `services/catalog-service/test/integration/admin-department-delete.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-09 | P2 | ADM-06, D-01, D-14, D-21 | `services/catalog-service/test/integration/admin-department-delete.spec.ts` |
| AC-10 | P2 | D-15 | `services/catalog-service/test/integration/admin-department-concurrency.spec.ts`, `apps/admin-panel/src/departments.stories.tsx` |
| AC-11 | P2 | D-18, ADM-10, invariant 7 | `services/catalog-service/test/integration/admin-department-audit.spec.ts` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-05, D-04, D-20 | `apps/admin-panel/src/departments.stories.tsx`, `apps/admin-panel/src/department-form.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs` |

Beside the criteria: the contracts between panel, gateway and `catalog-service` (`consumer.spec.ts`, `catalog.consumer.spec.ts`, `provider.spec.ts`) and the upgrade of existing rows (`upgrade-rows.spec.ts`). Not every story carries its criterion in the title; it stands in a comment.

## Not verified

A real screen reader; browsers other than Chromium; the Ukrainian texts by a native speaker; going back to the previous version after the migration; a deletion beside an approval or role change in `identity-service` (accepted limit, B-05) or beside a submission under way; that the focused button stays in the window after a failed save or deletion is checked by hand only (B-08).
