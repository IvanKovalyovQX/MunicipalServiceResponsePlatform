# Acceptance: stage1-restore (slice 9b-1)

## Round 1 (2026-12-27)

| Pass        | Verdict      | Open                                               |
| ----------- | ------------ | -------------------------------------------------- |
| Performance | ACCEPTED     | 2 minors                                           |
| Tester A    | NOT ACCEPTED | D-1: AC-10 (P3) fails on one sentence of the guide |
| Tester B    | REJECTED     | B-01 (major, SPEC-ISSUE), 5 minors                 |
| Security    | REJECTED     | N-1 (blocker by the rule), 4 minors                |

| Finding                                                                                                  | State                                                                                                          |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **B-01** A backup of a damaged system has a short list of deletions, and deleted accounts come back      | **Waiting for the human.** The code follows D-11. Recommended: take the lists of all readable backups together |
| **N-1** The compiler that `tsx` starts inherits `BACKUP_KEY`                                             | Fixed in `bin.mjs`; `start.spec.ts` failed before and passes after                                             |
| **N-3** (minor, fixed because hidden files could be exposed) A media bucket that was public stays public | Fixed in `target-storage.ts`; a new case in `restore.spec.ts` failed before and passes after                   |
| **D-1, D-3, D-4** Guide: 2FA key for the check, going back to old data, `.env` on a new computer         | Changed in `BACKUP.md`; to be retested. Going back to old data has not been tried yet                          |
| **B-06** SPEC-ISSUE: a missing backup ends with 2, spec 4.2 says 1                                       | For the human at S8. `check` behaves the same; default: keep the code, correct the table in the spec           |

Not run by testers and covered by automated tests: altered, swapped and unchecked sets, a lost evidence row (`restore-bad-set.spec.ts`), addresses of two servers (`restore-refused.spec.ts`), a failing row (`restore-leak.spec.ts`), a set-password link and a waiting email (`platform.spec.ts`), a set one migration behind (`restore-deleted.spec.ts`). Not run by anybody: a full storage volume.

## Round 2 (2026-12-27)

| Pass     | Verdict                              | Retested                                                                                                                                                                                    |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tester A | ACCEPTED: AC-10 passes, 6 new minors | D-1, D-3, D-4 fixed. The way back to old data was done: all 291 rows and every file equal                                                                                                   |
| Tester B | ACCEPTED, 2 new minors               | B-01 fixed: a newest backup of an emptied system brings nobody back. If the only backup that knows a deletion is damaged, the account comes back, and the restore warns before the question |
| Security | ACCEPTED, 1 new minor (N-6)          | N-1 and N-3 fixed. Altered backups were not tried by the tester; automated tests cover them                                                                                                 |

After tester A, the way back (R2-1 to R2-5) and section 9 (R2-6) were written with exact commands. These commands were taken from the guide and run on the disposable volumes: two `SAME`, and a second run into volumes that hold data wrote nothing.

**All P1 and P2 criteria pass; no blocker or major is open.**

## Automated evidence

| Criterion    | Tests (`tools/backup/test`, unless marked)                                 |
| ------------ | -------------------------------------------------------------------------- |
| AC-01, AC-05 | `system/platform`, `restore`                                               |
| AC-02        | `restore-refused`, `system/platform`                                       |
| AC-03        | `restore-bad-set`, `system/platform`                                       |
| AC-04        | `restore-deleted`, `restore-bad-set`, `system/losses`, `src/deletion-list` |
| AC-06, AC-07 | `restore-events`, `system/losses`                                          |
| AC-08        | `restore-events`, `system/platform`, `src/domain/number-jump`              |
| AC-09        | `restore-interrupt`                                                        |
| AC-NFR-01    | `restore-leak`, `restore-leak-identity`, `start`                           |
| AC-NFR-02    | `restore-size`, performance pass                                           |

Full run after the fix of B-01: 254 passed. After it only two sentences, one comment and one test changed; run again: `restore-bad-set`, `restore-deleted`, `start` and all unit tests (147 passed), identity integration, type check, lint.

## Not verified

- `pnpm infra:down`, `infra:up`, `pnpm dev` and `docker volume rm` with the real names; they would touch the shared containers.
- A storage volume that becomes full during a restore.
- Thousands of events or a very large number of accounts after a restore.
- The CI jobs: there is no remote.
