# NFR pass: performance. Slice stage1-restore, round 1

## Verdict

**ACCEPTED.** 0 blockers, 0 majors, 2 minors. Part of AC-NFR-02 (the 512 MB video) and the cost of sending events again were not measured, see "Not covered".

## Scope

One timed `backup:restore` of the checked set `20261227T162648Z` (Kyiv map with 132,602 objects, 5,002 complaints, 3,013 photos and videos, 21 staff, 1.7 GB) on the disposable system `msrp-bktest-perf-*`, then the start of the seven services and `backup:verify`. Not a load test.

Computer: macOS, Docker VM with 10 CPUs and 7.75 GiB. No other pass was running. The containers `msrp-*-1` were up and nearly idle. Load average before the run: 2.9 (1 min), 5.6 (15 min).

The command was run as `package.json` defines it (`node --max-semi-space-size=1 tools/backup/bin.mjs restore`) under `/usr/bin/time -l`. The target was read first with a wrong confirmation (exit 2, "Nothing was changed"): container `msrp-bktest-perf-pg`, storage port 64428. The timed run typed the name only after the same check.

## Results

| Criterion / focus | Result | Evidence |
|---|---|---|
| AC-NFR-02: exit code 0 | PASS | exit 0, all proofs PASS |
| AC-NFR-02: tool's process under 300 MB | PASS | maximum resident set 291,143,680 bytes = 291 MB (277.7 MiB) |
| AC-NFR-02: output gives the total duration | PASS | "is restored in 48 s" |
| AC-NFR-02: restored 512 MB video has the same SHA-256 | NOT RUN | The set's largest files are 100 MB. The tool read back every file and compared size and SHA-256, so this holds for the 100 MB videos only |
| Files streamed | PASS | Peak RSS in the file phase about 164 MiB (sampled) with files of 100 MB; no new entry in the temporary folder |
| Peak disk | Measured | see below |
| Nothing temporary left | PASS | no `msrp_restore*` database, no check container, no new container, volume or temporary file |
| Time until the system is usable again | Measured | see below |
| Events sent again consumed | NOT MEASURABLE | "Events to send again: 0": the set has no outbox rows |
| Duration recorded in `BACKUP.md` | Not done | finding P-1 |

### Time

| Phase | Time |
|---|---|
| Opening and verifying the backup, up to the question | 3.5 s |
| After the name: list of deleted accounts, second look, closing databases | 2.1 s |
| Six databases | 2.5 s |
| 6,039 files (1.7 GB), each written and read back | 42.2 s |
| Proofs | 0.5 s |
| Migrations and clean-up | about 1.0 s |
| Putting the databases in place | about 0.25 s |
| **Command, start to exit** | **51.9 s** (the tool reports 48 s, from the typed name) |
| Start of the services until all are ready | 5.0 s |
| First public API answer with a complaint, from the start command | 5.1 s |
| `verify` ended with 0 (first run, itself 4.1 s), from the start command | 9.1 s |

Restore plus start until the public API answered is about **57 s of machine time**. The pause between the two commands (my analysis) is left out, and so is the time an operator needs. A working sign-in was not timed.

The times of the phases come from the time stamps of the output lines and from sampling `pg_database` every 0.25 s.

Estimate, not measured: the file phase is 84 % of the run (about 140 files/s, 40 MB/s, one file at a time). Ten times the files would take about 7 minutes. D-3 sets no limit.

### Memory

| What | Peak |
|---|---|
| Restore's node process | 291 MB (277.7 MiB); 100 ms `ps` sampling saw 250 MiB, in the first phase |
| PostgreSQL (`docker stats`) | 262 MiB (97 before) |
| Object storage (`docker stats`) | 363 MiB (79 before) |
| RabbitMQ / Redis / mail / scanner stub | about 210 / 53 / 17 / 22 MiB, flat |
| Check container (list of deleted accounts) | 236 MiB, measured during `verify`, which does the same work. The one of the restore was seen but not measured |
| `verify` node process | 256 MiB (no limit set for it) |

The cgroup `memory.peak`, which includes page cache, rose to 740 MiB for PostgreSQL and 2,049 MiB for the storage.

### Disk

| Volume | Before | Peak | After |
|---|---|---|---|
| PostgreSQL | 129 MiB | 529 MiB | 502 MiB (databases about 230 MiB; the rest is expected to be write-ahead log, not measured apart) |
| Storage | 0.1 MiB | 1.66 GiB | 1.66 GiB |

The temporary databases become the real ones by rename, so the data is not held twice. The check container keeps its data in memory.

### After the start

- The public API (`GET /complaints/:id`, `GET /objects/:id/complaints`, one request of each every 0.5 s for about 65 s): 123 + 123 answers of 200, none failed after the first 200. p50 / p95 / max: 11 / 22 / 39 ms and 8 / 14 / 48 ms. One signed evidence file opened with 200.
- Outbox rows unpublished: 0 in every sample. Queues: all 14 queues and dead-letter queues of the target's vhost held 0 messages when read after the run.
- Emails at the mail stub: **0**.
- One pending notification row of the data was marked `CANCELLED` by the running services within about 6 s. The restore itself cancelled none, its data being minutes old.
- No line of the service logs matched error, warn or exception.
- Since no events were sent again, "answers normally while the events are consumed" is **not shown**.

## Findings

### P-1 (minor): the city-size restore time is not recorded in `BACKUP.md`

`risk.md` section 3 asks to record it. `docs/app-core/BACKUP.md` section 12 has a restore row only for the small platform (7 complaints, 25 files, "Restore 4 s"). An operator has no figure for a restore of a city.

Suggested row: `2026-12-27 | 20261227T162648Z | disposable copy: Kyiv map, 5,002 complaints, 3,013 photos and videos, 21 staff, 1.7 GB, no events to send again | age 4 min | Restore 48 s (52 s with opening the backup), Verified 9 s after the start | Passed`.

### P-2 (minor): small memory margin of the restore's process

291 MB against a limit of 300 MB (3 % in decimal MB, 7 % if MiB was meant). The limit holds, but a new dependency or migration set loaded by the restore could cross it, and the run without `--max-semi-space-size=1` was not measured. Suggested: keep `test/restore-size.spec.ts` in the gate and note the measured value beside it. One run, so the spread between runs is unknown.

## Not covered

- **512 MB video** (the exact condition of AC-NFR-02). `tools/backup/test/restore-size.spec.ts` is mapped to it; this pass did not run it.
- **Cost of sending events again and the emails after it** (R18, R19 under volume). The set was filled without outbox rows and has no deleted account, so erasure, event marking and the 24-hour rule did no work. Their time on a city with thousands of events is unknown.
- Time to a working sign-in.
- Queue depth over time: my sampler read the default vhost instead of `/dst`, so it saw nothing. The queues were read correctly only after the run.
- A second restore, a repeat after an interruption, and `pnpm dev` with the web applications.

## Left behind

- Containers `msrp-bktest-perf-{pg,s3,mq,redis,mail,clamav}` and volumes `msrp-bktest-perf_{postgres,minio}`, running, with the restored data. Services stopped (`test:stack stop perf`).
- Service logs in `/private/tmp/claude-501/s/779546237886/scratchpad/st-perf/logs/`.
- Raw samples: `/private/tmp/claude-501/s/779546237886/scratchpad/perf-restore-run.json` and `perf-restore-start.json`.
- Measuring scripts: `reviews/acceptance-state/nfr-perf.stage1-restore.mjs` and `nfr-perf.stage1-restore-start.mjs`.
- No product source, test, spec or criterion was changed.
