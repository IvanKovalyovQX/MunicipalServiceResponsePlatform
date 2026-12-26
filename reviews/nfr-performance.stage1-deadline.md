# NFR acceptance, performance (narrow): stage1-deadline, round 1

**Verdict: ACCEPTED.** Blockers 0, majors 0, minors 3 (all in the measuring script, none in the product).

## Scope and environment

- Criterion: AC-NFR-02 (P2). Focus of `risk.md` 4: R-3, R-4, R-5, plan of a run without work. Also NFR-04 staff reads (test plan 7.4). AC-NFR-01 is a startup rule, unit-tested by the plan; not part of this pass and not run.
- Machine: Apple M5, 10 cores, 16 GB, macOS 27.3, on AC power. PostgreSQL and RabbitMQ in local Docker. Disposable API stack (ports 4000-4099, databases `*_api`, broker space `msrp-api`). Two idle-looking `msrp-acc-mail-*` containers of others were up; load average about 2.3 to 3.3 before the first run.
- Not a load test. Figures below are from a warm local machine and say nothing about production latency.

## AC-NFR-02: PASS

`tests/perf/complaint-overdue.mjs`, two runs, exit 0 both. 100,000 generated complaints, 10,000 overdue (all in EX1's unit, 8,000 of them `OPEN`).

| Measured | Run 1 | Run 2 | Limit |
|---|---|---|---|
| 20 takes by EX1, all 200 (asserted by `done`) | yes | yes | all |
| Unmarked at first take / after last take | 10000 / 9700 | 10000 / 9700 | run still going |
| All 10,000 marked after the start | 11.2 s | 11.2 s | 15 min |
| Longest action, first phase | 82 ms | 76 ms | 4.8 s |
| Longest transaction holding complaint rows (50 ms sampling) | 136 ms | 213 ms | recorded |
| `SIGTERM` to exit | 35 ms | 46 ms | ends by itself |
| Marked / unmarked at the stop | 300 / 9700 | 300 / 9700 | inside a run |
| Half marked (flag, entries, events) | none | none | none |
| Rest marked after the second start, each once | 10.3 s | 10.9 s | 15 min |

The criterion is covered by the second phase of the script (20 takes, `SIGTERM` after the 20th answer, restart). The first phase adds the takes against a run that goes to its end.

Own checks (`probe.mjs`, interval 600 s so that only the run at start works):
- Exit is `code 0, signal null` at every stop (mid-run stops after 100, 900 and 2500 ms included, 22 to 64 ms). Nothing half marked after any of them.
- The run at start alone marked all 10,000 (none left) within about 12 s while 150 takes went on.
- No `error` level or refused-connection line in the output of `complaint-service` during the probe.

## R-3: a staff action waiting for the job: acceptable

- 150 takes aimed at the rows next in line (all 200): p50 50 ms, p95 114 ms, max 149 ms, against 4.8 s. Lock waits were seen in `pg_stat_activity`, so contention did happen.
- Batch intervals of run 2, from the distinct `complaint_log.created_at` of the marks (200 batches of 100): p50 103 ms, longest within a run 240 ms (the two larger gaps, 1.8 s and 461 ms, are around stops and restarts).
- Not measured: the same for transfer, release, return and close (same row lock), a slow database where a batch nears the 5 s statement timeout, two instances.

## R-4: closing email behind the backlog: small here

| Case (own probe) | Unpublished events ahead at the closing | Time from the close request to the email |
|---|---|---|
| No backlog | 0 | 0.67 s |
| Right after 10,000 were marked | 0 | 0.71 s |
| At the end of a second 10,000 run | 400 | 1.24 s |

- Measured: with a healthy local broker the relay keeps up with the job, so little backlog builds.
- Estimated, not measured: after a broker outage, 10,000 waiting events would delay a later email by roughly the time to publish them, of the order of 10 s on this machine (from the relay finishing within about 0.5 s of the job in the script runs).
- Unknown: production broker latency and backlog size. The script's own email figure must not be used (finding 1).

## R-5: index build: negligible at this size

- Script: 19.7 ms and 15.4 ms (100,000 rows, 10,000 in the index). Probe: 21, 18, 20 ms (120,000 rows, about 40,000 to 50,000 in the index). Warm cache, no concurrent writes.
- Unknown: a larger or cold production table. The write block of a plain `CREATE INDEX` stays as the spec states.

## Plan of a run without work: PASS

The job's query with a forced generic plan, 120,003 rows, 40,000 active complaints not yet due, 30,000 active ones marked (marked by a direct update in the disposable database, only to get this state).

- `Index Scan using complaint_overdue`, `Index Cond: (due_at <= $1)`, 0 rows.
- Before vacuum (dead entries from the update): 0.56 ms, 6062 buffers. After `VACUUM ANALYZE`: 0.016 ms, 3 buffers.

## NFR-04 staff reads: PASS

`tests/perf/complaint-staff-reads.mjs` (adjusted), one run, exit 0: 100,000 complaints, 500 priority; 22 reads of 200 requests, 10 at a time. Highest p95 36 ms (card), next 30 ms (`mine`), limit 500 ms; 0 errors. The header's search of service logs for refused connections was not done: this stack start discards service output.

## Findings

All minor, in `tests/perf/complaint-overdue.mjs`; the product behaved as specified.

1. **Email and "all published" figures are not measurements.** Polling for the email starts only after all complaints are marked (lines 185 to 196), so "email of the closing" (10.7 s in both runs) is the marking time plus a poll. The closing is also sent before the first batch (10,000 left at the closing), so it has no backlog ahead and is the best case for R-4. Real figures are in R-4 above. Fix: close after the marking ends, record the unpublished count at that moment, and time from the close request to the email with no wait in between.
2. **The stop does not check how the process ended** (`stop()`, lines 52 to 67). A service with no `SIGTERM` handler would die of the signal and still pass "ends by itself". Fix: require `exitCode === 0` and no `signalCode`. Checked separately here: it holds.
3. **Settings and data differ from real use.** The stack sets `COMPLAINT_OVERDUE_SECONDS=1`, not the 300 of an installation, so a skipped row is retried almost at once. All active complaints of the script are overdue, so its "query without work" runs on an empty index (printed as 0 ms). Neither changes the verdict: see the probe and the plan above. Fix: override the interval to 300 in the script and seed active complaints that are not yet due.

## Not covered

AC-NFR-01; the items listed under R-3; a broker outage; production-like hardware, data volume and network; repeated runs of the staff reads.

## How it was run

- `bash <scratchpad>/perf7b.sh` twice, one after the other.
- `probe.mjs` once, through a copy of that launcher (`probe.sh`), in `/private/tmp/claude-501/s/779546237886/scratchpad/nfr7b/` with the outputs. The staff reads were prepared by inline code, with the cookies kept in memory only.
- Note on the pipeline guard: `probe.mjs`, `probe.sh` and the run logs in that scratchpad folder were written by shell commands before the guard first objected to one. After that no further file was written there; only this report was written.
- All started processes are stopped, ports 4000-4099 are free, shared containers are running, and `git status` was the same before and after the measurements (this report is the only file added afterwards).
