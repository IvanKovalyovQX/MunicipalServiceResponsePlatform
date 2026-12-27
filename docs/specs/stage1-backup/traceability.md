# Traceability: stage1-backup

Made on 2026-12-27 from the criteria and the tests that name them. Results: `reviews/pipeline.stage1-backup.md` (automated), `reviews/acceptance.stage1-backup.md` (by hand). `NFR-07` is covered here only for the backup; recovery is slice 9b.

| Criterion | Priority | Requirement | Tests in `tools/backup` | Acceptance |
|---|---|---|---|---|
| AC-01 | P1 | NFR-07, PRV-05, D-6 | `src/domain/manifest.spec.ts`, `src/domain/messages.spec.ts`, `src/domain/set-name.spec.ts`, `test/create.spec.ts` | PASS |
| AC-02 | P1 | NFR-07, D-2, D-3 | `src/domain/compose.spec.ts`, `src/domain/messages.spec.ts`, `test/check.spec.ts` | PASS |
| AC-03 | P1 | NFR-07, invariants 1 and 7, D-6 | `src/domain/messages.spec.ts`, `test/check-fails.spec.ts`, `test/docker-input.spec.ts` | PASS (automated) |
| AC-04 | P1 | NFR-07, D-6 | `src/domain/crypto.spec.ts`, `src/domain/manifest.spec.ts`, `test/refused.spec.ts` | PASS |
| AC-05 | P2 | D-6, D-4 | `src/domain/settings.spec.ts`, `test/safety.spec.ts`, `test/settings.spec.ts` | PASS |
| AC-06 | P2 | NFR-07 | `src/domain/folder.spec.ts`, `src/domain/messages.spec.ts`, `test/folder.spec.ts` | PASS |
| AC-07 | P2 | NFR-07 | `src/domain/set-name.spec.ts`, `test/check.spec.ts`, `test/interrupt.spec.ts` | PASS |
| AC-08 | P2 | NFR-07, invariant 1 | `src/domain/manifest.spec.ts`, `test/changes.spec.ts` | PASS (automated) |
| AC-09 | P1 | D-4, PRV-07, NFR-07 | `src/domain/manifest.spec.ts`, `src/domain/retention.spec.ts`, `test/prune.spec.ts` | PASS |
| AC-10 | P3 | NFR-07, D-2, D-5, D-6 | none, checked by hand only | PASS |
| AC-NFR-01 | P1 | NFR-07, PRV-05, invariant 8, D-6 | `src/domain/crypto.spec.ts`, `src/domain/messages.spec.ts`, `test/leak.spec.ts`, `test/safety.spec.ts` | PASS (automated) |
| AC-NFR-02 | P2 | NFR-07, D-3 | `src/domain/crypto.spec.ts`, `src/domain/messages.spec.ts`, `test/connections.spec.ts`, `test/size.spec.ts` | PASS (automated) |

## Not verified

See the end of `reviews/acceptance.stage1-backup.md`. The changes made after the acceptance (backlog 21, 24, 25, 28) were tested by the affected tests and one run without `.env`, not by a tester.
