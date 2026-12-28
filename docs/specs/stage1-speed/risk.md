# Risk triage: stage1-speed (slice 9c)

Date: 2026-12-27. Read: both BA reports, the reconciliation, `tests/perf`, `tools/backup/test/support`, `services/media-service/test/integration/own-scanner.ts`, parts of `tools/osm-import`, `apps/citizen-web/vite.config.ts`. Read-only Docker listing. Nothing was started or measured; `.env` was not read. `spec.md` did not exist.

## 1. Risk labels

| Label                                              | Applies               | Evidence                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-integrity`                                   | **yes, the main one** | `media-reads.mjs` inserts and deletes in the developer's `media` database on `msrp-postgres-1` through `docker compose ... --env-file .env`. `complaint-data.mjs` `connect` checks only the database name, so it accepts `*_api` databases on the shared server and refuses `src_complaint` of a disposable one. The complaint log cannot be emptied |
| `perf`                                             | **yes**               | NFR-04, NFR-05, D-8: the deliverable is a pass or fail verdict on 36 reads and ten districts                                                                                                                                                                                                                                                         |
| `auth`                                             | no                    | No rule changes. The scripts sign in invented people. PRT-04 adds a test only                                                                                                                                                                                                                                                                        |
| `pii`                                              | no                    | All data is generated. The record must still hold no password, token, cookie, address or user path                                                                                                                                                                                                                                                   |
| `money`, `external-input`, `ui`, `public-contract` | no                    | No product code, screen, input or contract changes                                                                                                                                                                                                                                                                                                   |

If a limit is missed and the product is repaired (S-3), label again: an index is `data-integrity` (migration), a resident application change is `ui`.

## 2. Required specialist passes

| Pass          | Required?            | Triggered by                  | Focus                                                                                                                                                                                                                                                     |
| ------------- | -------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| security      | **no**               | none                          | Reaching shared containers, `.env` or working databases is a safety property of test tooling. The code reviewer and testers check it (section 4). There is no new input, permission or personal data                                                      |
| performance   | **yes, one, narrow** | perf, data-integrity at scale | Is the verdict true? Audit the method and record of one full run: throttling of tiles, the mix, sample counts, data volume, database settings, negative controls. No second benchmark of its own design, and never while another run or test system is up |
| accessibility | **no**               | none (`ui` does not apply)    | Nothing a user sees changes                                                                                                                                                                                                                               |

## 3. NFR criteria needed

Names, so that they can be added if `acceptance-criteria.md` lacks them.

1. **SPEED-ISOLATION.** Every address given to any process (environment **and** command-line argument) is a port this run made; anything else is refused before the first write. No script has a default address. No step, the build included, reads `.env`. After success, failure and Ctrl-C there are no more containers, volumes, processes or temporary folders than before, and the developer's databases are unchanged.
2. **SPEED-PROOF.** "Passed" requires: all 36 reads with at least 200 samples each alone, each of the 36 also present in the mix with a stated minimum of samples, expected content in the answers, 100,000 complaints counted in the database, 10 districts x 5 loads of a build made by this run. Anything less, a skipped step, `NaN` or an interruption is "failed".
3. **SPEED-THROTTLE.** The run shows that the map's own requests, including tiles fetched by the map worker, are slowed to the 4G profile (a transfer of known size takes the expected time); otherwise it fails.

## 4. What can go wrong

### Reaching what is not the run's own

- `media-reads.mjs` must use a connection string of the run, not `compose exec`. Its defaults `localhost:3000`, `:3006` and database `media` must go; so must the `:3000` default in `catalog-reads`, `map-reads` and `map-open`.
- `assertOwnTargets` looks only at variables ending in `_URL`, `_ENDPOINT`, `_PORT` (and `CLAMAV_HOST`). Positional arguments and other variable names pass unchecked. Call it with the run's port set; without `ports` it only rejects the known shared ones.
- Start the scripts with an explicit environment, as `Processes` does. A shell that has `TOTAL`, `GATEWAY_URL` or a database address exported must not reach them. Never go through a `pnpm` script that loads `.env` (`tests/api` `prepare:stack` does).
- **`vite build` reads the root `.env`:** `apps/citizen-web/vite.config.ts` sets `envDir: '../..'`. A plain build reads it and bakes the developer's `VITE_*` values (for example the default city) into the measured application. The build needs its own `envDir` override, or an explicit decision that this read is allowed. Build into its own folder, not over `dist`.
- Probe and Docker shim see Node processes started through `Processes`, not Chromium or the runner itself, and `assertOwnConnections` reports only at the end. They are a second line, not the guard.
- A tighter check in `complaint-data.mjs` also hits `complaint-emails`, `complaint-overdue` and `complaint-submit`, which write to `*_api` databases on the **shared** server. Decide which they keep; do not weaken the new command's check to keep them working.

### False passes

- Tiles are fetched by the map worker from the storage port; page-level CDP throttling may not cover them (SPEED-THROTTLE). The earlier 2.32 s cross-check was on an older build.
- Old `dist`; empty district list; `0` loads; small `TOTAL`; zero requests (`NaN >= 500` is false, so it passes).
- A status-only check on an empty list; the easy street in `map-reads` (PERF-2); the same ID asked 200 times.
- Database in `tmpfs` (faster than the disk, and it costs memory). Named volumes avoid both.
- Median of five hides two slow loads by design (S-2). The slowest must be printed and recorded.
- The mix: 30 workers holding one fixed read each cannot cover 36 reads. The proposal in the technical analysis leaves reads out, while S-1 and the business analysis expect all of them. The spec must say how all 36 get into the mix.
- The switch that makes a slow read for the self-test must not be able to stay on in a recorded run.
- A partial or filtered run must not produce a record that says "passed". The record states commit, dirty tree, and that it is no proof for the real servers. Controller reads are not measured.

### False failures

- Cold first requests; automatic vacuum after the bulk insert (use `VACUUM ANALYZE`).
- Default PostgreSQL settings instead of those in `infra/compose` (`shared_buffers`, `work_mem`, `max_wal_size`).
- One-second job intervals left on. But switch to normal intervals **only after** the new city and categories have reached the other services, or their reads answer with errors for minutes.
- Staff sessions expiring (30 minutes idle) during a long preparation.
- A changed `HOME` (as `Processes` sets it) hides the installed Playwright browsers.
- Sleep of the computer, battery mode, the developer's `pnpm dev`, another test run. Record power and load, keep the machine awake, and do not rerun until green: a failed run is recorded too.
- Real, not false: refused database connections in the mix (105 possible against 100, S-6).

### Danger to the computer

- **Memory.** Docker has 7.75 GiB; the six shared containers hold about 1.9 GiB now. One disposable system is estimated at 1 to 1.5 GiB more. A second test system makes it tight and falsifies the timings. Refuse to start if an `msrp-bktest-*` or `msrp-test-clamav-*` container exists; report it, do not remove it. Do not stop the shared containers.
- **Disk.** 204 GiB free on the host. Docker already holds 265 volumes (43 GB). Each run must remove its own volumes (`close()` does not remove named ones) and never `prune`. Check the space Docker has before starting.
- **Left behind.** `SystemWorld` has no signal handler, so Ctrl-C skips `close()`. The scanner is named `msrp-test-clamav-<random>`, so `downSystem(name)` does not remove it. Tile and media tool containers have no run name and can outlive their client. A killed run needs a documented cleanup by exact name. Stop only own process IDs, never `pkill` by name.
- **Developer's files.** The Kyiv import deletes and rebuilds `.cache/osm/tiles-7c0e5a52-...`, the developer's own tile folder, and collides with an import running at the same time (the lock in `Scenario` covers only the test city). Do not use `--refresh`; check all cached layers first and point `OVERPASS_URL` at a dead port of the run.

## 5. Regressions to rerun

If anything under `tools/backup/test/support` changes (`containers.ts`, `system.ts`, `services.ts`, `targets.ts`, `probe.mjs` are shared by the backup tests and `test:stack`), keep today's defaults and run, one at a time and never beside a measurement:

- `pnpm --filter backup typecheck`
- `pnpm test:integration:backup` (includes `safety.spec.ts`, the proof that the guards still refuse)
- `pnpm test:system:backup`
- `test:stack up <name> <folder> --system`, then `down`, if `stack-system.ts` or `stack.ts` changes
- If `own-scanner.ts` changes: the two `scanner-*.spec.ts` of `media-service`

Also: if `complaint-data.mjs` changes, show that the emails, overdue and submission scripts still start, or say that they were not run. The PRT-04 test runs with `pnpm test:api`, which uses `*_api` databases on the shared containers, not the disposable system; report that level.

## 6. Exploratory charters

1. Explore the refusal to touch working data with an exported `GATEWAY_URL` and database addresses pointing at the development system, and with the root `.env` present, to discover any path that writes or reads there. Compare row counts of the developer's databases before and after.
2. Explore interruption with Ctrl-C and a closed terminal during the import, the 100,000 inserts and the map step, to discover containers, volumes, scanners or processes left behind.
3. Explore the map verdict by opening one district by hand on a throttled browser, tapping as soon as shapes appear, to discover a "within 3 s" that a person does not experience (tiles not throttled, shapes drawn but nothing usable).
4. Explore the record page as the person preparing a release, knowing nothing of this slice, to discover what cannot be judged from it: which build, how much data, what was not measured, why it failed.
5. Explore a second start while a first run or a backup test is running, to discover whether it refuses cleanly or disturbs the other one.

## Result

Labels: `data-integrity`, `perf`. Passes required: **performance** only (narrow, run alone). Security and accessibility: not required.
