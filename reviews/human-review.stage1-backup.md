# Human review: stage1-backup (slice 9a)

**Built:** `pnpm backup:create`, `backup:check`, `backup:prune`, the instruction `docs/app-core/BACKUP.md`, a CI job for the tests, and the PostgreSQL image of the local stack pinned to an exact version.

**Verdicts:** code review PASS (3 of 3 rounds); tester A, security and performance ACCEPTED in round 1; tester B REJECTED in round 1 and ACCEPTED in round 2. 12 of 12 criteria passed. Details: `acceptance.stage1-backup.md`.

**Known issues:** 26 open minors in `backlog.stage1-backup.md`. Recommended before the first real use: 24 (advice of `prune` that can mislead), 25 (its lost test), 21 (`TOTP_KEY_ID` is not in the instruction).

**Not verified:** see the end of `acceptance.stage1-backup.md`.

**Worth a look**
1. Read `BACKUP.md` alone: is it clear which keys to keep, and where?
2. Change one byte in a copy of a backup, then check it.
3. Press Ctrl+C during a backup, then look at the folder and run the next command.
4. `backup:prune` with a note of your own and a link in the folder.

**Try it on a disposable system,** never needed on the real one: `pnpm --filter backup test:stack up try <new folder> --ages 45,40,35,1`. It prints where its settings and keys are. Remove it with `pnpm --filter backup test:stack down try`.
