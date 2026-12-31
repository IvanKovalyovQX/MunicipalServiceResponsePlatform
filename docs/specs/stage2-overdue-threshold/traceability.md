# Traceability: stage2-overdue-threshold

Accepted by the human on 2026-12-31. All tests below were green on that day. `CS` = `services/catalog-service/src`, `AP` = `apps/admin-panel/src`, `API` = `tests/api/src`.

| Criterion | Priority | Requirements | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-04, ADM-08 | `API/admin-thresholds.spec.ts`; `CS/infrastructure/migrations.spec.ts` (text and journal only) |
| AC-02 | P1 | ANL-04, ADM-08 | `API/admin-thresholds.spec.ts`; pacts of the panel, `api-gateway` and `catalog-service` |
| AC-03 | P1 | ROLE-01, ROLE-02 | `API/admin-thresholds.spec.ts`, `permissions/`, `gateway-bypass.spec.ts` |
| AC-04 | P2 | ADM-08 | `API/admin-thresholds.spec.ts`; `CS/api/threshold-requests.spec.ts`; `packages/contracts/src/overdue-threshold.spec.ts` |
| AC-05 | P2 | ADM-08 | `API/admin-thresholds.spec.ts`; `CS/domain/threshold.spec.ts` |
| AC-06 | P2 | ANL-04, ADM-04, ADM-06 | `API/admin-thresholds.spec.ts` |
| AC-07 | P2 | ADM-10 | `CS/application/threshold-admin.spec.ts` |
| AC-08 | P2 | ANL-04 | `AP/thresholds.stories.tsx`, `city-tabs.stories.tsx`, `session.spec.ts` |
| AC-09 | P2 | ADM-08 | `AP/thresholds.stories.tsx`, `threshold-input.spec.ts` |
| AC-10 | P2 | ADM-08 | `AP/thresholds-states.stories.tsx` |
| AC-11 | P2 | DOC-03, DOC-04, DOC-05 | `packages/ui/src/help/articles.spec.ts`; `scripts/help.spec.mjs` |
| AC-NFR-01 | P2 | NFR-01, NFR-02, NFR-03 | `AP/thresholds.stories.tsx`, `thresholds-states.stories.tsx`, `city-tabs.stories.tsx` |

The tests of the P1 criteria were seen red with deliberate breaks of the code.

Never run in this slice: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:look`, `test:speed`.

Not proven: an upgraded installation, two saves that really overlap, the page in a browser with the real server, a real screen reader.
