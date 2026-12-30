# Traceability: stage2-facts-backup

Tests are in `tools/backup/test/` unless a path is given. "Before" means: green on 2026-12-30, but not run again after the last two review fixes (CR-01, CR-02), because the human decided to run no more integration tests.

| Criterion | Priority | Evidence | When |
|---|---|---|---|
| AC-01 | P1 | `create.spec.ts`, `check.spec.ts`, `connections.spec.ts`; `src/domain/manifest.spec.ts` | Before; unit after |
| AC-02 | P2 | `repair.spec.ts`; the three commands by hand on an installation | After |
| AC-03 | P1 | `restore-bad-set.spec.ts`; `src/domain/manifest.spec.ts` | Before; unit after |
| AC-04 | P1 | `system/statistics.spec.ts`, `restore.spec.ts`; restore by hand | Before; by hand after |
| AC-05 | P1 | `system/old-set.spec.ts`, with a backup made by the code of `8b7106d` | Before |
| AC-06 | P2 | `system/old-set.spec.ts` | Before |
| AC-07 | P2 | `restore-refused.spec.ts`, `system/statistics.spec.ts` | Before |
| AC-08 | P2 | `restore-interrupt.spec.ts`, `verify-statistics.spec.ts` | Before |
| AC-09 | P1 | `verify-statistics.spec.ts`; `src/domain/statistics.spec.ts` | Before; unit after |
| AC-10 | P2 | `services/analytics-service`: `read-history.spec.ts`, `dead-letter.spec.ts`, `history.spec.ts`; `packages/contracts/src/events.spec.ts` | Integration before; unit after |
| AC-11 | P3 | By hand, `BACKUP.md` section 12 | After |
| AC-NFR-01 | P2 | (a) `restore-leak.spec.ts`, `verify-statistics.spec.ts`; (b) `tests/perf/analytics-backup.mjs` | Before |

Never run in this slice: `docker-input`, `folder`, `restore-size`, `settings`, `size` and `start` of `tools/backup`, the integration tests of `identity-service` and `media-service`, and the complete ones of `complaint-service`; `test:e2e`, `test:webkit`, `test:look`, `test:speed`.
