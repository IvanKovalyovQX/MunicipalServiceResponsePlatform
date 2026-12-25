# NFR performance pass: stage1-media

Date: 2026-12-25. Verdict: **ACCEPTED, 0 blockers.** One laptop and a test stack; not a production capacity claim.

## Scope

AC-NFR-01, AC-NFR-02, AC-NFR-05 and risk.md section 3.2. Acceptance copy `c`.

## Environment

- Apple M5, 10 cores, 16 GB. Docker: 10 CPUs, 7.748 GiB, aarch64.
- Job containers are limited by the service: video 4 CPUs / 2 GiB, photo 2 CPUs / 1 GiB.
- media-service of copy `c` used the shipped scanner `msrp-clamav-1` (127.0.0.1:3310). No shared container was stopped or reconfigured.
- Background: an editor process used about 1.4 cores before the runs; an idle scanner of another copy was up. No run was repeated.
- Time is from the answer to `complete` until the item is `READY`, polled every 100 ms.

## Test files

Generated with `msrp-media-spike` (testsrc2 plus noise). Videos repeat a 10 s segment (stream copy) and carry AAC sound.

| File | Content | Size (bytes) |
|---|---|---|
| Photo JPEG | 3024x4032 | 2,912,115 |
| Photo HEIC | 3024x4032 (heif-enc, not a phone capture) | 4,446,664 |
| 100 MP JPEG | 11546x8660 | 2,403,408 |
| 100 MP HEIC | 11546x8660 | 2,632,711 |
| 60 s video | H.264 1920x1080 30 fps, 6.9 Mbit/s | 52,031,334 |
| 300 s video | HEVC Main10 3840x2160 30 fps, PQ / BT.2020, 2.7 Mbit/s | 100,600,484 |
| Short video | H.264 1280x720, 3 s | 3,894,838 |

## Results

### AC-NFR-02: PASS

| Case | Runs | Median | Worst | Limit |
|---|---|---|---|---|
| HEIC photo, idle | 5 | 2.61 s | 2.63 s | 10 s |
| JPEG photo, idle | 5 | 2.08 s | 2.16 s | 10 s |
| 60 s 1080p video | 5 | 18.38 s | 19.06 s | 120 s |
| HEIC photo behind the 300 s 4K video | 5 | 2.87 s | 2.99 s | 10 s |
| JPEG photo behind the 300 s 4K video | 5 | 2.19 s | 2.41 s | 10 s |

All items were `READY`. The long video was still `PROCESSING` after the photo runs.

### AC-NFR-05: PASS (with the CPU deviation below)

- 4K HDR video and 100 MP JPEG completed together: video `READY` in 186.21 s (limit 600 s), JPEG in 2.95 s. A second run of the video alone (with the photo and read load above) took 177.13 s.
- Memory peaks (cgroup `memory.peak` for jobs, sampled `docker stats` for the rest):

| Container | Peak | Limit |
|---|---|---|
| Video job | 1455 MiB (anon 1166) | 2048 MiB |
| Photo job (100 MP) | 389 MiB (anon 293) | 1024 MiB |
| msrp-clamav-1 | 1562 MiB | none |
| postgres | 819 MiB | none |
| minio | 380 MiB | none |
| rabbitmq | 304 MiB | none |
| mail, redis | 44 MiB, 6 MiB | none |
| All containers together | 3682 MiB | 7.748 GiB |

- media-service process (on the host): 171 MiB RSS peak.
- Job folder `$TMPDIR/msrp-media-4706`: 202 MiB peak (sampled every 250 ms), 0 bytes afterwards.
- No OOM: job `oom_kill` 0, no Docker `oom` events during the sampled run, `OOMKilled` and restart counts of the running containers unchanged after all runs.

### AC-NFR-01: PASS

`tests/perf/media-reads.mjs`, 1,000 records, 100 requests per group, 10 at a time. Limit: p95 under 500 ms. No errors.

| Group | Idle p50 / p95 | During 4K conversion p50 / p95 |
|---|---|---|
| Own file | 7 / 15 ms | 12 / 28 ms |
| Facts | 2 / 5 ms | 4 / 8 ms |
| Links | 31 / 57 ms | 43 / 65 ms |
| Upload request | 14 / 30 ms | 25 / 39 ms |

The video was `PROCESSING` both before and after the loaded run.

## risk.md 3.2

1. Worst-case times: the 300 s 4K HDR video takes about 3 minutes, against a 1,200 s processing timeout. 100 MP photos alone, 3 runs each: HEIC median 3.04 s, worst 3.36 s; JPEG median 2.03 s, worst 2.04 s.
2. Memory and disk: see AC-NFR-05. A ClamAV reload was NOT RUN.
3. E3: 30 short videos of one account were completed within 0.4 s; then another account's photo took 2.27 s and its video 3.03 s (2.15 s when alone). All 30 were `READY` 35.2 s after the first `complete`. One run.
4. Reads during conversion: see AC-NFR-01.
5. Tools container start (`docker run --rm msrp-media-tools true`): 0.10 s, 3 runs, warm cache. ClamAV start time and CI job duration were NOT RUN.

## Findings

No blocker, major or minor findings.

Observation (information): a 300 s 4K HDR video takes about 3 minutes even on this machine. It is within AC-NFR-05 (10 minutes), which is the criterion for this input; the 2-minute figure of AC-NFR-02 applies to the 60 s 1080p video only. Slower server hardware should be measured before the timeout of 1,200 s is relied on.

## Not covered and deviations

- AC-NFR-05 asks for 4 CPUs and 8 GB for Docker; Docker had 10 CPUs and 7.748 GiB. Conversion is capped at 4 CPUs by the job limit, but the scanner, storage and services had spare cores, so times on a true 4-CPU machine can be longer.
- The simultaneous case of AC-NFR-05 was run once.
- ClamAV reload during conversion, ClamAV start time, CI job duration.
- A real phone HEIC or HDR capture.
- Memory of host Node processes other than media-service.

## Leftovers

The generated files (269 MB) remain in `/private/tmp/claude-501/s/668295872170/scratchpad/acc/work/perf-c`: the pipeline guard does not let this agent delete files. The uploads made by the test residents remain in copy `c` (database and buckets).
