# Traceability: stage2-statistics-breakdown

Accepted by the human on 2026-12-31. All tests below were green on that day. `AS` = `services/analytics-service`, `CS` = `services/catalog-service`, `SP` = `apps/service-portal/src`, `API` = `tests/api/src`.

| Criterion | Priority | Requirements | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-01, ANL-02, ANL-03 | `API/analytics-breakdown.spec.ts`; `AS/src/domain/breakdown.spec.ts`, `application/reference-figures.spec.ts` |
| AC-02 | P1 | ANL-01 | `API/analytics-breakdown.spec.ts` (two tests); `AS/src/domain/breakdown.spec.ts` |
| AC-03 | P1 | ROLE-01, ROLE-02, ANL-07 | `API/analytics-statistics.spec.ts`, `permissions/` |
| AC-04 | P2 | ROLE-02 | `API/analytics-breakdown.spec.ts`; `AS/src/api/access.spec.ts` |
| AC-05 | P2 | ADM-04, ADM-06 | `API/analytics-breakdown.spec.ts`; `SP/statistics-breakdown.stories.tsx`; `packages/contracts/src/statistics.spec.ts` |
| AC-06 | P1 | NFR-06 | `AS/src`: `city-structure`, `city-zones`, `summary`, `http-catalog`, `http-cities` specs; `AS/test/contract/catalog.consumer.spec.ts` |
| AC-07 | P2 | ROLE-02 | `API/analytics-breakdown.spec.ts`, `gateway-bypass.spec.ts`, `log-scan.spec.ts`; `settings.spec.ts` of `AS` and `CS`; `CS/src/api/access.spec.ts`; `scripts/env-file.spec.mjs` |
| AC-08 | P1 | ANL-01, ANL-02 | `SP/statistics-breakdown.stories.tsx` |
| AC-09 | P2 | ANL-01 | `SP/statistics-breakdown.stories.tsx`, `statistics/periods.spec.ts`, `access.spec.ts` |
| AC-10 | P2 | ANL-08 | `SP/statistics-breakdown-states.stories.tsx`, `queries.spec.ts` |
| AC-NFR-01 | P2 | NFR-04 | `API/analytics-statistics.spec.ts` |
| AC-NFR-02 | P2 | NFR-02, NFR-03 | The 17 stories of both `statistics-breakdown*` files |

The tests of the P1 criteria were seen red with deliberate breaks of the code.

Never run in this slice: `test:integration`, `test:system`, `test:e2e`, `test:webkit`, `test:look`, `test:speed`.

Not proven: section 6 of the test plan; a real outage of `catalog-service`, an upgraded installation, the page in a browser with the real server, a real screen reader.
