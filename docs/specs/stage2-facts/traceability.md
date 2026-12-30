# Traceability: stage2-facts

Tests without a path are in `services/analytics-service/`, `analytics-history.spec.ts` is in `services/complaint-service/test/integration/service/`. All passed on 2026-12-30.

| Criterion | Priority | Requirement or decision | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-08, ANL-07, D-02, D-05, D-11, D-13, D-14 | `dataset.spec.ts`; rules in `complaint-facts.spec.ts` |
| AC-02 | P1 | ANL-08, D-02, D-05, D-13 | `tests/api/src/analytics-facts.spec.ts` |
| AC-03 | P1 | ANL-08, D-08, D-11, D-12, D-16 | `history.spec.ts`, `analytics-history.spec.ts`; upgrade by hand |
| AC-04 | P2 | D-08 | `history.spec.ts` (shorter outage), `read-history.spec.ts` |
| AC-05 | P2 | D-08, D-09 | `rebuild.spec.ts` |
| AC-06 | P2 | D-09 | `dead-letter.spec.ts` |
| AC-07 | P1 | invariants 4 and 5, D-15 | `tests/api/src/analytics-history-access.spec.ts`, `analytics-history.spec.ts` |
| AC-08 | P2 | SLA-02, ANL-08, D-06, D-17 | `settings.spec.ts`, `overdue/interval.spec.ts` of `complaint-service` |
| AC-09 | P2 | D-17, D-19, D-20 | upgrade and clean installation by hand, `scripts/check-upgrade.mjs` |
| AC-NFR-01 | P1 | NFR-06, D-18 | `tests/api/src/analytics-outage.spec.ts` |
| AC-NFR-02 | P1 | ANL-07, invariant 8, D-11 | `schema.spec.ts`, `analytics-outage.spec.ts`, `log-scan.spec.ts` |
| AC-NFR-03 | P2 | NFR-06, D-19 | `scripts/connections.spec.mjs` |

Not tried: a restore by hand with the new steps, the download of the map in the upgrade run, `test:speed`, `test:e2e`, `test:look` and `test:webkit`.
