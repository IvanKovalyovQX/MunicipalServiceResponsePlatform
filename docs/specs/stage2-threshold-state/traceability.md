# Traceability: stage2-threshold-state

Accepted by the human on 2026-12-31. `AN` = `services/analytics-service/src`, `API` = `tests/api/src`, `BK` = `tools/backup/src`.

| Criterion | Priority | Requirements | Evidence |
|---|---|---|---|
| AC-01 | P1 | ANL-05 | `API/analytics-thresholds.spec.ts`; `AN/domain/alerts.spec.ts` |
| AC-02 | P1 | ANL-05 | `API/analytics-thresholds.spec.ts`; `AN/domain/alerts.spec.ts` |
| AC-03 | P2 | ANL-04, ANL-05 | `API/analytics-thresholds.spec.ts`; `AN/application/check-thresholds.spec.ts`, `city-structure.spec.ts` |
| AC-04 | P1 | ANL-08 | `AN/application/check-thresholds.spec.ts`; `API/analytics-statistics.spec.ts` (`INCOMPLETE`) |
| AC-05 | P2 | ADM-04, ADM-06 | `AN/application/check-thresholds.spec.ts`; `AN/domain/alerts.spec.ts`; `API/analytics-thresholds.spec.ts` (emptied city). Switched-off city: review only |
| AC-06 | P2 | ANL-05 | `API/analytics-outage.spec.ts`; `AN/application/check-thresholds.spec.ts` |
| AC-07 | P2 | ANL-05 | `AN/settings.spec.ts`; `AN/application/check-thresholds.spec.ts` |
| AC-08 | P2 | ANL-07 | `packages/contracts/src/events.spec.ts`; `AN/application/check-thresholds.spec.ts`; `API/analytics-thresholds.spec.ts` |
| AC-09 | P1 | NFR-06 | `API/analytics-outage.spec.ts`, `analytics-thresholds.spec.ts` |
| AC-10 | P2 | NFR-07, NOT-07 | `BK/domain/event-window.spec.ts`, `databases.spec.ts`, `messages.spec.ts` |
| AC-NFR-01 | P2 | NFR-04 | `API/analytics-statistics.spec.ts` |
| AC-NFR-02 | P2 | NFR-06 | `scripts/connections.spec.mjs` |

All were green on that day. The last full API run (1148 of 1148) was before the fixes of the review, which changed one test file, one test title and comments; the statistics project was run again on the final code (9 of 9). 16 deliberate breaks of the code turned the tests red.

Never run in this slice: integration and system tests, browser journeys, WebKit, Storybook, pictures.

Not proven: a real restore, the message "not migrated" on a real database, the migration on a database with data, two instances, a crash while saving, a broker outage.
