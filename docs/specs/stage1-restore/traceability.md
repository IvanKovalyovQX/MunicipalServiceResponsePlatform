# Traceability: stage1-restore

Made on 2026-12-27 from the criteria and the tests that name them. Paths are in `tools/backup`; `identity` is `services/identity-service/test/integration/restore.spec.ts`. Results: `reviews/pipeline.stage1-restore.md` (automated), `reviews/acceptance.stage1-restore.md` (by hand). With slice 9a this covers `NFR-07`; going back one version is slice 9b-2.

| Criterion | Priority | Requirement                     | Tests                                                                                                                                                 | Acceptance       |
| --------- | -------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| AC-01     | P1       | NFR-07, invariant 1, D-07, D-15 | `src/domain/content-types.spec.ts`, `test/restore.spec.ts`, `test/system/platform.spec.ts`                                                            | PASS             |
| AC-02     | P1       | NFR-07, D-02, D-07, D-10, D-15  | `src/domain/target.spec.ts`, `test/restore-refused.spec.ts`, `test/restore.spec.ts`, `test/restore-interrupt.spec.ts`, `test/system/platform.spec.ts` | PASS             |
| AC-03     | P1       | NFR-07, invariant 1, D-12, D-13 | `src/domain/restore-keys.spec.ts`, `test/restore-bad-set.spec.ts`, `test/system/platform.spec.ts`, `identity`                                         | PASS             |
| AC-04     | P1       | PRV-07, D-09, D-11, P-8         | `src/deletion-list.spec.ts`, `test/restore-deleted.spec.ts`, `test/restore-bad-set.spec.ts`, `test/system/losses.spec.ts`, `identity`                 | PASS             |
| AC-05     | P1       | NFR-07, D-03, D-12              | `test/system/platform.spec.ts`, `identity`                                                                                                            | PASS             |
| AC-06     | P2       | NFR-07, STF-06, CMP-02, P-3     | `src/domain/event-window.spec.ts`, `test/restore-events.spec.ts`, `test/restore-deleted.spec.ts`, `test/system/losses.spec.ts`, `identity`            | PASS             |
| AC-07     | P2       | NOT-07, D-04, P-2, P-3          | `src/domain/event-window.spec.ts`, `test/restore-events.spec.ts`, `test/system/losses.spec.ts`, `identity`                                            | PASS             |
| AC-08     | P2       | D-08, DF-07, SLA-02             | `src/domain/number-jump.spec.ts`, `test/restore-events.spec.ts`, `test/system/platform.spec.ts`                                                       | PASS             |
| AC-09     | P2       | NFR-07, D-14, P-5               | `src/domain/target.spec.ts`, `test/restore-interrupt.spec.ts`                                                                                         | PASS (automated) |
| AC-10     | P3       | NFR-07, D-02, D-03, 9a D-6      | none, checked by hand only                                                                                                                            | PASS             |
| AC-NFR-01 | P1       | NFR-07, PRV-05, invariant 8     | `test/restore-leak.spec.ts`, `test/restore-leak-identity.spec.ts`, `test/start.spec.ts`                                                               | PASS             |
| AC-NFR-02 | P3       | NFR-07, 9a D-3                  | `test/restore-size.spec.ts`                                                                                                                           | PASS             |

## Not verified

See the end of `reviews/acceptance.stage1-restore.md`. The complaint numbers of all readable backups (P-4) were changed at the sign-off: tested by automated tests, not seen by a tester or by the code review.
