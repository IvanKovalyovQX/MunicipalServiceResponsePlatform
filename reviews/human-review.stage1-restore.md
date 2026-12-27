# Human review: stage1-restore (slice 9b-1)

**Built:** `pnpm backup:restore`, `pnpm backup:verify`, `--lost-2fa-key`, the restore part of `docs/app-core/BACKUP.md`, tests of the whole platform after a restore, and a CI job for them.

**Verdicts:** code review PASS (3 of 3 rounds). Performance ACCEPTED in round 1. Tester A, tester B and security ACCEPTED in round 2 (2 of 3 rounds). All 12 criteria pass. Details: `acceptance.stage1-restore.md`.

**Changed on the way:** D-11, approved by the human: deleted accounts come from all readable backups.

**Accepted by the human on 2026-12-27**, with both changes below. They are made.

**Decided**

1. Complaint numbers (backlog 1): take the highest number of all readable backups. Recommended.
2. A missing backup ends with exit code 2; the table in spec 4.2 says 1. Default: keep the code, correct the table.

**Known issues:** 20 open minors in `backlog.stage1-restore.md`. Recommended before the first real use: 10 to 13 and 17 (messages that can mislead), 7 (memory: 291 of 300 MB).

**Not verified:** see the end of `acceptance.stage1-restore.md`.

**Worth a look**

1. Read sections 5 and 6 of `BACKUP.md` as if the computer had just been lost: is every step clear?
2. Type a wrong name at the question, then press Ctrl+C during a restore, and run it again.
3. Restore the older backup and look for the deleted resident.

**Try it on a disposable system, never on the real one:** from `tools/backup`: `pnpm test:stack up try <new folder> --system --ages 2`. It prints where its settings, keys and people are. Remove it with `pnpm test:stack down try <folder>`.
