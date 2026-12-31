# Specification: stage2-speed (slice 11h-3)

Tier: fast. Only `tests/perf`, its tests and documents change; no product code. If the measurement shows a limit missed, that is a finding for the human, not a reason to change the limit.

## 1. Why

`pnpm test:speed` measures all 37 reads of the API with 100,000 complaints, but writes them without events. So `analytics-service` has almost no facts, and its fast answer proves nothing. No run has included the statistics read yet ([SPEED.md](../../app-core/SPEED.md), section 2).

## 2. Scope

**In scope:** events for the generated complaints; facts read from them by `analytics-service` itself; the statistics read in several forms; a check that the facts are complete before measuring; one full run and its record in SPEED.md.

**Out of scope:** any change of a limit, of the product or of the maps; the speed of making files, which happens in the browser; the real servers; the time of the history reading as a limit (it is written down only).

## 3. Behaviour

- **Events.** Each of the 100,000 complaints of the main set gets the events that its state needs (created, taken, closed, rejected, overdue), with the same times, unit, district and version as the complaint, stored as already published. They have the form of the contract.
- **Facts.** After the data are written, the statistics database is made anew and `analytics-service` started. It reads the history as after an installation; nothing writes facts directly. The run waits until the reading has ended.
- **Check before measuring.** The number of complaints and closings in the facts equals that in `complaint-service`, and the history is complete. If not, the run fails with this as the reason.
- **Forms of the statistics read**, each measured 200 times on its own and all of them in the mix:

| Form | Who |
|---|---|
| present month | portal admin |
| a finished quarter | controller |
| a finished year | portal admin |
| a finished year, one district | controller |
| a finished year, one district and one department | portal admin |
| a finished year of a chosen city | platform admin |

- An answer counts only if it is for the wished period, has figures, districts, departments and units above their threshold, and is not marked incomplete.
- **Verdict:** as for every read, 95% under 500 ms, on its own and in the mix, without an error.
- **Record:** SPEED.md gets the new run, the time of the history reading, and loses the sentence that the statistics are not covered.

## 4. Runs

- While building: runs of one part, `pnpm test:speed --only reads`, to see that the data and the facts are right. They are no release result.
- At the end: **one** full `pnpm test:speed`, as the human allowed, on mains power with nothing else running. If it fails, the cause is reported and the human decides; it is not repeated until it passes.

## 5. Open points

| ID | Choice made | Reason |
|---|---|---|
| O-1 | Short runs of one part are allowed while building, besides the one full run | Without them, the first mistake in the data would use up the full run |
| O-2 | The full run waits until the computer is on mains power | SPEED.md asks for it; the last run was on battery |
| O-3 | The time of the history reading is written down, without a limit | Stage 2 set none (stage2-facts) |

## 6. As built

- `speed/history.ts` makes the events (changes with the event builder of `complaint-service`; submission and overdue by hand, in the same form) and waits for the reading; `speed/statistics.ts` has the six forms and what each answer must hold.
- The check compares overdue complaints too, not only complaints and closings.
- By default a unit is above its threshold at 20%, and the executor's unit has 4.9% overdue. The run sets the threshold of this unit to 1% through the API; the complaints, and so the other 36 reads, stay as they were.
- After the reading the planner statistics of the facts are renewed (`ANALYZE`), as `VACUUM ANALYZE` is done for the complaints. A real system does this by itself within minutes.
- **Found on the way:** the disposable system could not start since slice 11e-3, because it lacked the new `CATALOG_NOTIFICATION_TOKEN`. That also stopped the integration tests of the backup, which are not run by the owner's rule. The token is added (`tools/backup/test/support/system-env.ts`), and a unit test compares the list with `.env.example`.
- In the mix the six forms take turns and are judged as one read, as the forms of every other read.
- The full run must not go over midnight in Kyiv at the end of a month: the new month would have no complaints yet, and the form "present month" would fail.
- `perf-tests` names `@msrp/contracts` as a dependency (a package of this repository).
- Partial runs on battery, no release result: 95% of the six forms on their own within 140 to 231 ms, in the mix 376 ms; the history is read in 9 s.
- **The full run** of 2026-12-31 20:32 UTC on `fcbbc0c`, on mains power, made once: `SPEED: PASSED`. The six forms on their own within 166 to 220 ms, the statistics in the mix 413 ms, the history read in 10.5 s. Containers and volumes of the computer were the same before and after.
