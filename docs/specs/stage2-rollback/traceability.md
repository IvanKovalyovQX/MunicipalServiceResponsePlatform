# Traceability: stage2-rollback (11h-4)

Results of 2026-12-31. Integration suites and browser journeys were not run (owner's rule); API, contract, Storybook, `test:look` and `test:speed` were not run, because no product code changed.

| Requirement | AC | Evidence | Result |
|---|---|---|---|
| `TESTING.md` 9, NFR-06, NFR-07 | AC-01 | Trial, record in `ROLLBACK.md` 7 | pass |
| `TESTING.md` 9, NFR-07, ANL-01, ADM-08, NOT-04 | AC-02 | Trial, record in `ROLLBACK.md` 7 | pass |
| NFR-07, NOT-04 | AC-03 | Trial, record in `BACKUP.md` 12. Of the people, two signed in; the other accounts were not compared one by one (for them only the number of rows was compared, by `backup:check` and again by the restore) | pass |
| `TESTING.md` 9 | AC-04 | `tools/backup/test/support/service-list.spec.ts`; the start of `e28fb1a` in the trial | pass |
| `TESTING.md` 9 | AC-05 | The command of `ROLLBACK.md` 2 printed the seven listed files; code review | pass; review PASS (round 2) |
| `TESTING.md` 9 | AC-NFR-01 | Lists of containers (with start times) and volumes before and after | pass |

Accepted by the owner on 2026-12-31 with one gap in AC-03: after the recovery two people signed in, and the contents of the other accounts were not compared. The next recovery trial can compare them all.
