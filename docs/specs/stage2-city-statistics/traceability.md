# Traceability: stage2-city-statistics

Accepted by the human on 2026-12-31. All tests below were green on that day. `AS` = `services/analytics-service`, `SP` = `apps/service-portal`, `API` = `tests/api/src`.

| Criterion | Priority | Requirements | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-01, ANL-02, ANL-03, LIF-11 | `API/analytics-statistics.spec.ts` |
| AC-02 | P1 | ANL-02, ANL-03 | `AS/src/domain/periods.spec.ts`; `API/analytics-statistics.spec.ts` |
| AC-03 | P1 | ROLE-01, ROLE-02, ANL-07 | `API/analytics-statistics.spec.ts`, `gateway-bypass.spec.ts`, `permissions/`, `log-scan.spec.ts`; `AS/src/api/access.spec.ts` |
| AC-04 | P2 | ROLE-02, NFR-06 | `API/analytics-statistics.spec.ts`, `analytics-outage.spec.ts` (502); `AS/src/application/summary.spec.ts` (503) |
| AC-05 | P2 | ANL-03 | `AS/src/application/city-zones.spec.ts`; `AS/test/contract/geo.consumer.spec.ts` |
| AC-06 | P1 | ANL-08 | `API/analytics-statistics.spec.ts`; `AS`: `freshness.spec.ts`, `completeness.spec.ts`; `packages/service-kit/src/events/event-consumer.spec.ts` |
| AC-07 | P2 | ANL-08 | `AS`: `history-state.spec.ts`, `read-history.spec.ts`; `API/analytics-statistics.spec.ts` |
| AC-08 | P1 | ANL-02 | `SP/src/statistics-pages.stories.tsx`; `packages/contracts/src/statistics.spec.ts` |
| AC-09 | P2 | ANL-02, ROLE-01 | `SP/src/statistics-pages.stories.tsx`, `access.spec.ts`, `statistics/periods.spec.ts` |
| AC-10 | P2 | ANL-08 | `SP/src/statistics-states.stories.tsx`, `queries.spec.ts` |
| AC-NFR-01 | P2 | NFR-04 | `API/analytics-statistics.spec.ts` |
| AC-NFR-02 | P2 | NFR-02, NFR-03 | All statistics stories |

The tests of the P1 criteria were seen red with deliberate breaks of the code.

Never run in this slice: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:look`, `test:speed`. The pictures of `test:look` are taken again in 11h.

Not proven: a page left open for the whole 10 minutes of AC-10, a real failure of the database or the broker, an upgraded installation, a real screen reader.
