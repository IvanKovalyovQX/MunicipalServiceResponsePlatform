# Traceability: stage1-admin-reasons

Made on 2026-12-26 from the criteria and the tests that name them. Results of the tests: `reviews/pipeline.stage1-admin-reasons.md`. **No criterion was checked by hand:** the human accepted the slice before the acceptance testing.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ADM-08, ROLE-01, ROLE-02, ROLE-04, D-11 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/test/integration/admin-reason-reads.spec.ts`, `apps/admin-panel/src/session.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `tests/api/src/permissions/permissions.spec.ts` |
| AC-02 | P2 | ADM-08, D-01, D-03, D-12 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/test/integration/admin-reason-reads.spec.ts`, `apps/admin-panel/src/api.spec.ts` |
| AC-03 | P1 | ADM-08, LIF-07, NOT-03, HIS-06, HIS-07, D-07 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/src/domain/rejection-reason.spec.ts`, `tests/api/src/admin-reasons.spec.ts` |
| AC-04 | P2 | ADM-08, D-06 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/src/domain/rejection-reason.spec.ts`, `services/catalog-service/test/integration/admin-reason-change.spec.ts`, `services/catalog-service/test/integration/admin-reason-races.spec.ts` |
| AC-05 | P2 | LIF-07, HIS-06, HIS-07, D-04, D-08 | `apps/admin-panel/src/reasons.stories.tsx`, `tests/api/src/admin-reasons.spec.ts` |
| AC-06 | P2 | ADM-08, LIF-07, D-03, D-09 | `apps/admin-panel/src/reasons.stories.tsx`, `tests/api/src/admin-reasons.spec.ts` |
| AC-07 | P1 | ADM-08, LIF-07, D-02, D-10 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/src/domain/rejection-reason.spec.ts`, `services/catalog-service/test/integration/admin-reason-change.spec.ts`, `services/catalog-service/test/integration/admin-reason-races.spec.ts` |
| AC-08 | P2 | ADM-08, D-10 | `apps/admin-panel/src/reasons.stories.tsx`, `services/catalog-service/src/domain/rejection-reason.spec.ts`, `services/catalog-service/test/integration/admin-reason-change.spec.ts`, `services/catalog-service/test/integration/admin-reason-races.spec.ts` |
| AC-09 | P1 | ADM-08, LIF-07, NOT-03, D-01, D-07, D-11 | `services/catalog-service/test/integration/initial-data.spec.ts`, `services/catalog-service/test/integration/upgrade-rows.spec.ts` |
| AC-10 | P2 | ADM-10, D-10, invariant 7 | `services/catalog-service/test/integration/admin-reason-change.spec.ts`, `services/catalog-service/test/integration/upgrade-rows.spec.ts` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-05, D-12, D-13 | `apps/admin-panel/src/reasons.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs` |

Beside the criteria: the contracts between panel, gateway and `catalog-service` (`consumer.spec.ts`, `catalog.consumer.spec.ts`, `provider.spec.ts`).

## Not verified

- By hand, in a browser with the running system: every criterion marked `ui` in `test-plan.md` (AC-01 to AC-08, AC-NFR-01), the five charters of `risk.md`, and the narrow accessibility pass beyond the automated axe check of the stories.
- The rejection form of the staff portal that is open while an admin renames or disables the chosen reason (AC-05, AC-06): the API is tested, the form with this page is not.
- An email that is sent after a rename (AC-05), and closing a dialog with a real Escape key.
- A real screen reader or phone; browsers other than Chromium; the Ukrainian texts by a native speaker; the order of the deployment and a rollback.
