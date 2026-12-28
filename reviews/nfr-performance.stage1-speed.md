# NFR performance pass: stage1-speed (slice 9c), round 1

Date: 2026-12-28. Narrow audit of method and record (`risk.md`, `test-plan.md` 3.3).

## Scope and what was done

- Read: spec, AC, `risk.md`, `tests/perf/**`, compose file, the system support code, `docs/app-core/SPEED.md`, record `.cache/speed/2026-12-28T08-17-15-120Z/record.md`, and the headers of the three earlier records (all `PARTIAL` trials, so "Earlier runs: None" is not contradicted).
- Run: `pnpm --filter perf-tests test:unit`, 10 files, 94 tests passed.
- Not run: `pnpm test:speed`, containers, services, `test:browser`. No new measurement. `.env` not read.

The record is of the finished code: the newest file under `tests/perf` is older (10:04 local) than the run (10:17 local).

## AC-NFR results

| AC | Result | Basis |
| --- | --- | --- |
| AC-NFR-01 | PASS | 68 rows (2 waiting list, 66 variants), 200 requests each, 0 errors, highest p95 266.3 ms; 100,000 and 100,004 complaints |
| AC-NFR-02 | PASS | 36 rows, 200 to 335 results each, 0 errors, highest p95 302 ms; 77 connections of 100 |
| AC-NFR-03 | PASS for this run | 10 districts, middle time 1.87 to 2.19 s, slowest shown, weak column present. The record itself shows that district bytes were slowed (below). The command would not notice if they were not: finding F-1 |

## Audit answers

1. **Slowing.** One `shaperOf` line is shared by the page/API server and the tiles server: 9 / 1.5 Mbit/s and 170 ms per request, weak 1.6 Mbit/s. `tilesUrl` is built by `geo-service` at request time from `TILES_PUBLIC_URL`, which `restart()` sets to the tiles server. Consistency of the record: the time differences between districts follow the kB differences. 658 to 935 kB gives +0.32 s at 9 Mbit/s (bytes alone 0.25 s) and +1.46 s at 1.6 Mbit/s (bytes alone 1.42 s). District-dependent bytes are tiles, so they passed the slowed line in this run.
2. **Mix.** Groups and workers in `reads.ts` match spec 5.5 read by read (6/9/8/6/7 reads; 5/11/5/7/2 workers). All workers continue until every read has 200. `mix.spec.ts` asserts 30 under way. The rows add up to 9,210. 30 x 7 s / 9,210 = 23 ms mean, consistent with p50 16.5 ms and p95 43 ms.
3. **Data.** Both sets counted in the database. Status mix, 500 unrouted, 500 priority, 5 rare, 500 about one object, 200 of one resident, card (6 files, 100 subscribers, 50 entries), 30 + 30 files, 100 staff and 20 requests match 5.3. `VACUUM ANALYZE` runs after each complaint set and before measuring.
4. **Settings.** The three `-c` settings are read from the compose file and passed to `postgres`; same pinned image; `fsync=off` is disclosed. Job times come from `.env.example`; search, nearby, lease and timeout values equal it. The raised rate limits affect no measured read that I found.
5. **Figures.** p95 is value `ceil(0.95 n)`, compared unrounded (`!(p95 < 500)`), median `<= 3000` unrounded. A wrong status, wrong or empty content, `*Unavailable`, a lost connection and a 10 s timeout are errors. Refused connections are searched in the database log and in the seven service logs (`"code":"53300"`, which `describeError` writes).
6. **Negative controls.** Present for errors, content, the 499/500 and 3000/3001 boundaries, 99,999, per-read judging in the mix, connection count, refused connection, unslowed page or worker, districts and loads, build and missing figures. Missing: F-1, F-2, F-5.
7. **Plausibility.** Read, mix and map figures and stage times are plausible. `SPEED.md` section 3 matches the record. I found no claim that the run contradicts; see F-3, F-4 and F-7 for what is left unsaid.

## Findings

### F-1 (major, AC-05 P2, risk SPEED-THROTTLE): nothing checks that the map takes its tiles over the slowed line

- **Evidence.** `tests/perf/map-measure.mjs`: the probe fetches `http://127.0.0.1:<port of its own tiles server>/speed-probe`. It proves that this server is slow, not that the map uses it. The `tilesUrl` that the API hands out is never compared with that port, and tile requests are not counted. Spec 4.3 asks for the probe "from the address of the map tiles".
- **Reproduction (by reading; not run).** If `TILES_PUBLIC_URL` does not reach `geo-service` (renamed setting, changed `restart()`), tiles come straight from storage at full speed, both probes still pass and the verdict can be `PASSED`. `map.browser.spec.ts` "a map that is drawn, moves and is slowed passes" already shows this: its page makes no tile request at all.
- **Effect.** AC-05 asks for `FAILED` when the tiles of the map are not slowed. This record is not affected (audit answer 1).
- **Smallest fix.** `measureMap` already reads the districts: throw if any `tilesUrl` does not start with `http://127.0.0.1:<tiles port>/`. Give the stand-in districts a `tilesUrl` in `map.browser.spec.ts` and add one case with a foreign address. By `test-plan.md` 3.3 a change in a measuring file needs one more full run.

### F-2 (minor): latency and upload speed are not proven

The probe threshold is `bytes / down` only (889 ms). With `latency: 0` both probes and all tests still pass; no test mentions latency. Fix: a unit test of `shaperOf().begin` (at least 170 ms), or add the latency to `fastest`.

### F-3 (minor): the record does not show the conditions of the map run

It has no profile values and no probe times, although `MapResult.probes` holds them, so a reader of the record cannot see that slowing was in effect. Database and service settings are not written either. Fix: one line in `report.ts` with 9 / 1.5 / 170 and the probe times.

### F-4 (minor): the kB column is not defined and seems low

It counts only requests that had finished, as the page session sees them, at the moment of the first drawn shape. Comparing the weak and the 4G times gives 124 to 177 kB more through the line than the column shows (for example Podilskyi about 1,036 kB against 859). Fix: say "finished when the map is first drawn" in `SPEED.md`.

### F-5 (minor): two settings of the measured system have no negative control

No test fails if `restart()` drops the job times of `.env.example`, or if `Scenario.build` stops passing the compose settings to the container (`contract-list.spec.ts` checks only that they are parsed).

### F-6 (minor): a passing figure can be shown as the limit

`shown(499.96)` prints `500 ms` (`toFixed(1)`), against the comment in `judge.ts`. In the map table `toFixed(2)` prints a failing 3,001 ms as `3.00 s` (the reason line is exact). No figure of this run is near a limit.

### F-7 (minor): `SPEED.md` section 2 does not say how short the mix is

The mix lasted about 7 s (stage table): a burst of about 9,200 requests, not a sustained load. Spec puts long load out of scope; one bullet under "Not covered" would say it.

### F-8 (minor, observation): statistics are ensured only for the complaint database

The geo, catalog, identity and media databases rely on autovacuum shortly after the import (`publish.ts` analyzes only the staging table). Spec 4.2 requires `VACUUM ANALYZE` only for the complaint sets. Missing statistics would more likely slow a read than hide a slow one. Not verified in a database.

## Not covered

- Live behaviour: nothing was measured, started or loaded; the refused-connection patterns and the slowing were judged from code, tests and the record.
- `test:browser` (Chromium) was not run; F-1 rests on reading the code.
- The waiting-set composition and content checks were read, not checked against a database.
- Items outside this pass: removal, safety of the developer's data, documents (other testers).

## Verdict

**REJECTED**: 0 blockers, 1 major (F-1), 7 minor (F-2 to F-8). AC-NFR-01, 02 and 03 are proven by this record; the major is a gap in the guard of future runs (AC-05), not a wrong figure in this one.

---

# Round 2: retest of F-1

Date: 2026-12-28. Scope: F-1 and AC-NFR-01 to 03 for the second full run. F-2 to F-8 are in the backlog and were not retested.

## Run

- `pnpm --filter perf-tests test:unit`: 10 files, 94 tests passed.
- `pnpm --filter perf-tests test:browser`: 1 file, 6 tests passed, including "map tiles from another address than the slowed one fail".
- Not run: `pnpm test:speed`, containers, services. `.env` not read.

## F-1: CLOSED

- **Check.** `map-measure.mjs` throws `the map tiles of <district> do not come over the slowed line` when any district `tilesUrl` is missing or does not begin with `http://127.0.0.1:<its tiles port>/`. It runs before `chromium.launch()`, inside the `try` whose `finally` closes both servers. The prefix matches what `speed/system.ts` sets (`http://127.0.0.1:<tilesPort>/<bucket>`), and the second run passed with the check in place.
- **Reaches the verdict (by reading; not run end to end).** `map-open.mjs` does not catch the error, so it exits non-zero before `RESULT_FILE` is written. `Programs.measure` removes any old result first and throws `map-open.mjs wrote no figures: <last 500 characters of the output>`. `orchestrate` turns that into the reason `map: ...`, so the verdict cannot be `PASSED`. The uncaught-error output is short enough for the message to stay within those 500 characters.
- **Test fails without the check (by reading; not run).** Its foreign address (port 9) is never requested by the stand-in page, so without the check `measureMap` would resolve and `rejects.toThrow` would fail. A mutated copy was not made: the pipeline guard blocks file-changing shell commands for this agent.

## AC-NFR results for the second run

Record `.cache/speed/2026-12-28T08-27-57-351Z/record.md`, `SPEED: PASSED`. It started after the last change in `tests/perf` (`map-measure.mjs` 10:27:14 local, run 10:27:57 local).

| AC | Result | Basis |
| --- | --- | --- |
| AC-NFR-01 | PASS | 66 rows including the 2 waiting-list rows, 200 requests each, 0 errors, highest p95 311.2 ms; 100,000 and 100,004 complaints |
| AC-NFR-02 | PASS | 36 rows, 200 to 334 results each, 0 errors, highest p95 354.7 ms; 76 connections of 100 |
| AC-NFR-03 | PASS | 10 districts, middle time 1.87 to 2.18 s, slowest shown, weak column present (5.23 to 6.70 s) |

Correction to round 1: "68 rows (2 waiting list, 66 variants)" was a miscount. Both records have 66 rows in total, including the 2 waiting-list rows.

`SPEED.md` section 3 equals the record: the 141 non-empty, non-separator lines match after trimming cell padding. The only difference is the last line (`Verdict: \`SPEED: PASSED\`` against `SPEED: PASSED`). Section 4 lists the 08:17 run as `PASSED`.

## Verdict

**ACCEPTED**: 0 blockers, 0 majors. F-1 is closed; no new blocker found. F-2 to F-8 remain minor, in the backlog.
