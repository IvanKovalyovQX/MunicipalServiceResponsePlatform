# Traceability: stage2-overdue-alert

Accepted by the human on 2026-12-31. All tests below were green on that day. `AN` = `services/analytics-service/src`, `SP` = `apps/service-portal/src`, `API` = `tests/api/src`.

| Criterion | Priority | Requirements | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-05 | `AN/domain/alerts.spec.ts` |
| AC-02 | P2 | ADM-04, ADM-06 | `AN/domain/alerts.spec.ts`; `AN/application/alerts.spec.ts` |
| AC-03 | P1 | ANL-05 | `API/analytics-alerts.spec.ts`; `AN/domain/alerts.spec.ts`; pacts of the portal and `api-gateway` |
| AC-04 | P2 | ANL-05 | `API/analytics-alerts.spec.ts`; `AN/domain/alerts.spec.ts` |
| AC-05 | P1 | ROLE-01, ROLE-02, ANL-07 | `API/analytics-alerts.spec.ts`, `permissions/` |
| AC-06 | P1 | ANL-05, NFR-06 | `AN/application/alerts.spec.ts`; `AN/infrastructure/http-catalog.spec.ts`; pact with `catalog-service`; `API/analytics-alerts.spec.ts` |
| AC-07 | P1 | ANL-05 | `SP/statistics-alerts.stories.tsx` |
| AC-08 | P2 | ANL-05 | `SP/statistics-alerts.stories.tsx`; `SP/statistics/alert-order.spec.ts` |
| AC-09 | P2 | ANL-05 | `SP/statistics-alerts-states.stories.tsx` |
| AC-10 | P2 | DOC-03, DOC-04, DOC-05 | `scripts/help.spec.mjs` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03 | `SP/statistics-alerts.stories.tsx`, `statistics-alerts-states.stories.tsx` |

The tests of the P1 criteria were seen red with deliberate breaks of the code.

Never run in this slice: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:look`, `test:speed`.

Not proven: an upgraded installation, a real restart without `catalog-service`, the page in a browser with the real server, a real screen reader.
