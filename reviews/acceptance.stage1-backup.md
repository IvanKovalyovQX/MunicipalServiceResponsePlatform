# Acceptance: stage1-backup (slice 9a)

**Result: every criterion passed; no blocker or major is open.** Acceptance rounds used: 2 of 3. Code review rounds used: 3 of 3. Waiting for the human sign-off.

| Pass | Round 1 | Round 2 |
|---|---|---|
| Tester A (black box) | ACCEPTED, 3 minors | not needed |
| Tester B (workflows and impact) | REJECTED: D-1 blocker, D-2 major, 5 minors | ACCEPTED, 1 minor |
| Security | ACCEPTED, 7 minors | not repeated after the fixes |
| Performance | ACCEPTED | not repeated after the fixes |

The type `tester-a` has no command line, so a general agent did its work under the same rules (no code, diff or reviews).

## Criteria

| AC | Result | Evidence |
|---|---|---|
| AC-01 | PASS | Tester A; `create.spec.ts` |
| AC-02 | PASS | Tester A; `check.spec.ts` |
| AC-03 | PASS (automated) | `check-fails.spec.ts`, `docker-input.spec.ts` |
| AC-04 | PASS | Tester A, security; `refused.spec.ts`, `crypto.spec.ts`, `manifest.spec.ts` |
| AC-05 | PASS | Tester A, security; (f) with a second real server only in `settings.spec.ts` |
| AC-06 | PASS | Tester A (a), (b), (d); security (a) to (e) and the full disk; the default folder only in `folder.spec.ts` |
| AC-07 | PASS | Tester A, tester B (round 2); SIGKILL of `create` only in `interrupt.spec.ts` |
| AC-08 | PASS (automated) | `changes.spec.ts` |
| AC-09 | PASS | Tester A, tester B (round 2); `prune.spec.ts`, `retention.spec.ts` |
| AC-10 | PASS | Tester A followed `BACKUP.md` alone; recovery test recorded there |
| AC-NFR-01 | PASS (automated) | `leak.spec.ts`; security pass |
| AC-NFR-02 | PASS (automated) | `size.spec.ts`, `connections.spec.ts`; performance pass: 209 MiB, at most 7 connections |

Last regression, on the final code: install with the frozen lockfile, lint, typecheck, `test:unit` (96 of `backup` among them), 99 integration tests of `backup`: all exit 0.

## Blocking defects

- **D-1** `prune` deleted stored files that only a renamed or linked set needed. Fixed, retested.
- **D-2** The check of a copied folder ended the check of the original. Fixed, retested.

## SPEC-ISSUEs (tester B; the criteria stay as they are)

1. AC-09 and spec 4.6 do not name unknown folders in `sets/`. The fix applies the rule of 4.6 for sets that cannot be read. To be recorded in `spec.md` "As built".
2. Spec 4.3 finds leftover containers by the ID of the folder only. The same.
3. No criterion covers proving a backup without `.env`. In the backlog (21).

## Not verified

- Linux and the CI job on GitHub: there is no remote yet.
- A backup disk without Unix permissions or hard links (exFAT), a slow or network disk, a power cut.
- Load of real users during a backup; data near 100,000 complaints.
- Integration, API and contract tests of the services: not run, as the test plan says.
- The cause of one early sample of 8 connections. It was not seen again.
