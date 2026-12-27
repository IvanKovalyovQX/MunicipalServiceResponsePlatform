# Performance pass: stage1-backup (slice 9a), round 1

Verdict: **ACCEPTED**. Blockers: 0, majors: 0, minors: 0.

## Scope and set-up

- `AC-NFR-02` and the performance focus of `risk.md`: duration, peak memory, size, connections, usability of the source, leftovers. No load test.
- Disposable system only: `msrp-bktest-perf-pg`, `msrp-bktest-perf-s3`, tree copy `copy-perf`. The source line of each `create` named `msrp-bktest-perf-pg`. `msrp-*-1` containers and the repository `.env` were not used.
- Data: Kyiv map (132,602 objects), 5,002 complaints, 3,013 photos and videos, 21 staff with 2FA. The `geo` database is 694 MB.
- `BACKUP_CHECK_MEMORY_MB=2048`. The computer ran nothing else of this pipeline.
- Measuring script: `reviews/acceptance-state/nfr-perf.stage1-backup.mjs`.

## Results

| Run | Exit | Time printed (wall) | Tool peak RSS | Backup folder after |
|---|---|---|---|---|
| `create`, first | 0 | 43 s (43.2 s) | 209 MiB | 1.733 GB, 6,039 files stored |
| `create`, second | 0 | 10 s (10.3 s) | 209 MiB | 1.768 GB (+35 MB), 6,039 of 6,039 reused |
| `check` of the second set | 0, eight `PASS` | 14 s (13.9 s) | 202 MiB | unchanged |
| `create`, planner statistics removed | 0 | 9 s (9.8 s) | 209 MiB | 1.802 GB (+35 MB) |

- Tool memory: from the probe (`maxRSS`), agreeing with `/usr/bin/time -l` (213 to 220 million bytes). The `docker` client processes peaked at about 27 MiB each.
- Check container: cgroup `memory.peak` 529 MiB (46 samples), limit 2 GiB, swap limit equal, network `none`, data on a 1,792 MiB tmpfs.
- One set is 34.7 MB (the `geo` dump is 31.7 MB); files are stored once.
- Durations agree with the recorded recovery test in `BACKUP.md` (45 s and 12 s).

### Connections to the source

| Run | Peak `msrp-backup` + `pg_dump`, sampled every 10 ms | Peak from the server log (`log_connections`) | Other backend types on a database |
|---|---|---|---|
| `create`, first | 7 | 7 | none |
| `create`, second | 7 | 7 | none |
| `create`, without statistics | 7 | 7 | none |
| `check` | 0 | 0 | none |

- Each `create` opened 12 `msrp-backup` sessions and 6 `pg_dump` sessions in total. The six short ones at the start (verifying the source) did not overlap the snapshots beyond the limit.
- A short `psql` session (the server ID of the container) appears at the start. It was not concurrent with the peak: the peak over all application names, without the probe and sampler of this pass, is also 7.
- No parallel worker or autovacuum worker was seen in any sample.
- "Without statistics": rows of `pg_statistic` for user tables deleted and `reltuples`/`relpages` reset in all six disposable databases; `ANALYZE` was run afterwards.

### Usability of the source

A probe read complaints and map objects and ran one update of `complaint` that was rolled back, about every 50 ms. Times in ms, first `create`:

| Query | Idle p50 / p95 / max | During p50 / p95 / max |
|---|---|---|
| complaint by ID | 0.8 / 1.4 / 2.9 | 0.4 / 1.6 / 27.2 |
| latest 20 complaints | 3.0 / 6.4 / 11.5 | 1.5 / 3.8 / 30.7 |
| complaint update, rolled back | 1.9 / 7.0 / 14.4 | 1.1 / 4.5 / 67.0 |
| map object by ID | 0.4 / 0.8 / 1.7 | 0.3 / 1.2 / 7.6 |
| district containing a point | 0.4 / 0.9 / 11.7 | 0.3 / 1.0 / 3.2 |

The source stayed usable: no query failed or waited noticeably; isolated peaks stayed under 70 ms. The other two `create` runs and the `check` showed the same or lower values.

### Leftovers

After each of the four runs: no new or missing container or volume, no new entry in the temporary folder, no client session and no `pg_dump` process left in the source, and no unfinished set in the backup folder.

## AC-NFR results

| AC | Result | Evidence |
|---|---|---|
| `AC-NFR-02` | **PASS** on the data set above; the 512 MB video case NOT RUN here | Both commands exit 0; tool peak 209 MiB, under 300; at most 7 connections; `create` and `check` each print their total duration |
| `AC-10` (performance part: the recorded run) | Consistent | The measured times match the table in `BACKUP.md`. The other parts of `AC-10` belong to another tester |

Duration has no limit (D-3) and is reported only.

## Findings

None.

## Not covered

- The 512 MB video (`size.spec.ts` covers it; it was not run in this pass).
- Peak disk use during a run was not sampled; only the folder size after each run.
- No concurrent application load on the source, no load test, no data volume near the 100,000 complaints of NFR-04, no slow or remote backup disk, no source with fewer free connections.
- `backup:prune` was not measured.

## Left behind by this pass

- The two perf containers are running. Server logging of connections was switched on for the measurement and reset to the default.
- Planner statistics of the disposable databases were removed and rebuilt with `ANALYZE`.
- In `/private/tmp/claude-501/s/779546237886/scratchpad/perf/`: `nfrp-bk` (about 1.8 GB, three sets) and `nfrp-probe`.
