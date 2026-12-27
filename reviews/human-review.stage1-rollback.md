# Human review: stage1-rollback (slice 9b-2)

**Built:** a recorded trial of going back from `0a346df` to `176750b` and forward again; `docs/app-core/ROLLBACK.md`; a link in `BACKUP.md`; `test:stack start --code` (test support). No product code.

**Verdicts:** tester A and tester B ACCEPTED (2 of 3 rounds). Code review: everything fixed, one contradiction for the human (2 of 3 rounds).

**Accepted by the human on 2026-12-27**, with the step kept as an exception.

**Decided:** the step `pnpm infra:up` after stopped containers against the sentence of AC-04. See `acceptance.stage1-rollback.md`.

**Known issues:** 5 minors in `backlog.stage1-rollback.md`.

**Not verified:** the list at the end of `ROLLBACK.md`.

**Worth a look:** read `ROLLBACK.md` sections 1 to 5 as if the new version had just failed; check that the table "Go back or restore?" says what you want.
