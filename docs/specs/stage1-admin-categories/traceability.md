# Traceability: stage1-admin-categories

Made on 2026-12-26 from the layer map of `test-plan.md` and the tests that exist. Results: the full regression on the final code of 2026-12-26 and the acceptance rounds, see `reviews/acceptance.stage1-admin-categories.md`. Testers checked every criterion by hand except the automated parts listed there.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | D-06, D-22, STF-04 | `scripts/env-file.spec.mjs`, `services/api-gateway/src/origins.spec.ts`, `apps/admin-panel/src/session.spec.ts`, `apps/admin-panel/src/sign-in.stories.tsx`, `tests/e2e/src/admin-categories.spec.ts` |
| AC-02 | P1 | ROLE-01, ROLE-02, ROLE-04, D-18, D-20, D-22 | `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `services/catalog-service/test/integration/admin-access.spec.ts`, `services/complaint-service/test/integration/service/category-read.spec.ts`, `apps/admin-panel/src/sign-in.stories.tsx` |
| AC-03 | P2 | ADM-06, D-19 | `services/catalog-service/test/integration/admin-reads.spec.ts`, `apps/admin-panel/src/categories.stories.tsx`, `apps/admin-panel/src/cities.stories.tsx` |
| AC-04 | P2 | ADM-06, LIF-01, D-11, D-14 | `services/catalog-service/test/integration/admin-add.spec.ts`, `services/catalog-service/test/integration/admin-sync-race.spec.ts`, `tests/api/src/admin-categories.spec.ts`, `tests/e2e/src/admin-categories.spec.ts` |
| AC-05 | P2 | CMP-02, D-09, D-12 | `services/catalog-service/src/domain/category-texts.spec.ts`, `services/catalog-service/test/integration/admin-input.spec.ts`, `apps/admin-panel/src/category-form.stories.tsx` |
| AC-06 | P2 | ADM-06, LIF-08, D-03, D-13 | `services/catalog-service/src/domain/routes.spec.ts`, `services/catalog-service/test/integration/admin-change.spec.ts`, `apps/admin-panel/src/category-form.stories.tsx` |
| AC-07 | P1 | ADM-07, API-14, D-04, D-15, D-24 | `tests/api/src/admin-categories.spec.ts`, `apps/admin-panel/src/last-enabled.spec.ts`, `apps/admin-panel/src/categories.stories.tsx`, `services/catalog-service/test/integration/admin-change.spec.ts`, `tests/e2e/src/admin-categories.spec.ts` |
| AC-08 | P2 | ADM-06, ADM-07, D-01, D-02, D-16 | `services/catalog-service/src/domain/deletion.spec.ts`, `services/catalog-service/test/integration/admin-delete.spec.ts`, `services/complaint-service/test/integration/service/category-read.spec.ts`, `tests/api/src/admin-categories.spec.ts`, `apps/admin-panel/src/categories.stories.tsx`, `tests/e2e/src/admin-categories.spec.ts` |
| AC-09 | P1 | ADM-07, D-02, D-16 | `services/catalog-service/test/integration/admin-delete-unclear.spec.ts`, `services/complaint-service/test/integration/faults/category-save-bound.spec.ts`, `scripts/deletion-timing.spec.mjs` |
| AC-10 | P2 | D-17 | `services/catalog-service/test/integration/admin-concurrency.spec.ts`, `apps/admin-panel/src/categories.stories.tsx` |
| AC-11 | P2 | D-05, ADM-10, invariant 7 | `services/catalog-service/test/integration/admin-audit.spec.ts` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-05, D-08 | `apps/admin-panel/src/sign-in.stories.tsx`, `apps/admin-panel/src/cities.stories.tsx`, `apps/admin-panel/src/categories.stories.tsx`, `apps/admin-panel/src/category-form.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs` |

API-14 of `TESTING.md` is the test of AC-07 in `tests/api/src/admin-categories.spec.ts`. The exact texts of spec 4.4 are checked in `complaint-texts.spec.ts` beside the other tables, not in the `admin.spec.ts` of the plan. Not every story carries its criterion in the title; some name it in a comment.

## Not verified

A real screen reader; browsers other than Chromium; large and slow uploads beside a deletion; several instances of `catalog-service` with different clocks; a database that stalls inside a commit; the Ukrainian texts by a native speaker; production hosting. AC-07: by automated tests a taken complaint is not resolved after its category was disabled (B-06).
