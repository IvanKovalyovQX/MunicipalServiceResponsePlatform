# Traceability: stage1-admin-routes

Made on 2026-12-26 from the criteria and the tests that name them. Results: the full regression of 2026-12-26 on the accepted code and acceptance round 1, see `reviews/acceptance.stage1-admin-routes.md`. Testers checked every criterion by hand except AC-11 and the automated parts listed there.

| Criterion | Priority | Requirement | Tests |
|---|---|---|---|
| AC-01 | P1 | ADM-06, ROLE-01, ROLE-02, ROLE-04, D-15, D-16 | `tests/api/src/permissions/permissions.spec.ts`, `tests/api/src/gateway-bypass.spec.ts`, `tests/api/src/admin-routes.spec.ts`, `services/catalog-service/test/integration/admin-route-change.spec.ts`, `apps/admin-panel/src/session.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-02 | P2 | ADM-06, D-05, D-08, D-09, D-16, D-17 | `services/catalog-service/test/integration/admin-route-reads.spec.ts`, `tests/api/src/admin-routes.spec.ts`, `apps/admin-panel/src/api.spec.ts`, `apps/admin-panel/src/route-state.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-03 | P1 | ADM-06, LIF-01, LIF-08, LIF-09, D-01, D-04, D-09 | `tests/api/src/admin-routes.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-04 | P1 | ADM-06, LIF-02, D-02, D-04, D-06 | `tests/api/src/admin-routes.spec.ts`, `services/catalog-service/test/integration/admin-route-change.spec.ts`, `services/catalog-service/src/domain/routes.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-05 | P2 | ADM-06, LIF-02, LIF-08, D-04, D-08, D-20 | `tests/api/src/admin-routes.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-06 | P2 | ADM-06, ADM-04, D-07, D-08, D-19 | `services/catalog-service/test/integration/admin-route-change.spec.ts`, `services/catalog-service/test/integration/admin-route-reads.spec.ts`, `services/catalog-service/src/domain/routes.spec.ts`, `apps/admin-panel/src/route-state.spec.ts`, `apps/admin-panel/src/api.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-07 | P2 | ADM-06, D-03, D-06 | `services/catalog-service/test/integration/admin-route-change.spec.ts`, `apps/admin-panel/src/route-state.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-08 | P1 | ADM-06, D-01, D-07, D-13, D-18 | `services/catalog-service/test/integration/admin-route-change.spec.ts`, `services/catalog-service/src/domain/routes.spec.ts`, `apps/admin-panel/src/route-state.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-09 | P2 | ADM-06, D-07, D-19, D-22 | `services/catalog-service/test/integration/admin-route-change.spec.ts`, `services/catalog-service/test/integration/admin-route-races.spec.ts` |
| AC-10 | P2 | D-10, D-11, D-14 | `services/catalog-service/test/integration/admin-route-change.spec.ts`, `services/catalog-service/test/integration/admin-route-races.spec.ts`, `services/catalog-service/src/domain/routes.spec.ts`, `apps/admin-panel/src/routing.stories.tsx` |
| AC-11 | P2 | ADM-10, D-12, invariant 7 | `services/catalog-service/test/integration/admin-route-change.spec.ts` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03, DOC-05, D-05, D-22 | `apps/admin-panel/src/routing.stories.tsx`, `packages/i18n/src/complaint-texts.spec.ts`, `scripts/help.spec.mjs` |

Beside the criteria: the contracts between panel, gateway and `catalog-service` (`consumer.spec.ts`, `catalog.consumer.spec.ts`, `provider.spec.ts`).

## Not verified

A real screen reader; browsers other than Chromium; choosing a unit with the arrow keys; the Ukrainian texts by a native speaker; a city with many districts and categories; the order of the deployment. That the focused button stays in the window after a failed save is checked by hand only (B-05).
