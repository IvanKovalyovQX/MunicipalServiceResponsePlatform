# Test plan: stage1-speed (slice 9c)

Date: 2026-12-27. Sources: `spec.md`, `acceptance-criteria.md` (12 criteria, not locked), `risk.md`, `tests/perf`, `tools/backup/test/support`, `tests/api`. Nothing of the platform was started. The only experiment was a throw-away pnpm project in the session scratch folder (exit codes and Ctrl+C, section 6).

## 1. Layer map

Unit and integration test files are new, in `tests/perf/speed/` (package `perf-tests`). Every title starts with `stage1-speed`. Where an AC has two behaviours, the row names both and is counted once, by the first layer.

| AC-ID     | Behaviour                             | Layer                                 | Why this layer                                                                                          | Test location (planned): title                                                                                                                                                                                                                                                            | Acceptance check                         |
| --------- | ------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| AC-01     | One command, one summary, one verdict | integration (+ unit for the verdict)  | Only a real run proves that it prepares itself; verdict lines and "goes on after a miss" are pure logic | full run record; `verdict.spec.ts`: "AC-01 one line for each reason, exit 1, and the other figures are still taken"                                                                                                                                                                       | automated                                |
| AC-02     | Working data cannot be reached        | integration (+ unit)                  | Refusals are process behaviour and need no Docker; "unchanged" needs one real run                       | `safety.spec.ts`: "AC-02 %s refuses %s before any request or write", "AC-02 nothing of the caller's environment reaches a measuring program or the build", "AC-02 the build does not read .env", "AC-02 a missing map file is named and nothing is started"; snapshot around the full run | automated                                |
| AC-03     | No pass without proof                 | unit                                  | The command's own measuring and judging against a stub server                                           | `judge.spec.ts`: "AC-03 %s fails and names the read"                                                                                                                                                                                                                                      | automated                                |
| AC-04     | A new read cannot be forgotten        | unit                                  | Comparison of the list with `packages/contracts/openapi/api.yaml` (38 `GET` paths today, 36 measured)   | `contract-list.spec.ts`: "AC-04 an added or removed public GET is named and nothing is started"                                                                                                                                                                                           | automated                                |
| AC-05     | The map cannot pass without proof     | integration (+ unit)                  | Drawing, tap and throttling need a real browser; counts are pure                                        | `verdict.spec.ts`: "AC-05 %s districts or loads fail"; `map.browser.spec.ts`: "AC-05 a map that is never drawn / does not move / is not slowed fails"; `build.spec.ts`: "AC-05 a failed build measures nothing, an old dist is not used"; `--only map`                                    | automated                                |
| AC-06     | Only its own things are removed       | integration (+ unit)                  | Containers, volumes and signals are real; the failure paths are orchestration                           | `lifecycle.spec.ts`: "AC-06 removal runs after %s"; live cases of section 3.2                                                                                                                                                                                                             | automated                                |
| AC-07     | One part is not a release result      | unit                                  | Options, stage plan, last line, exit code                                                               | `cli.spec.ts`: "AC-07 --only %s runs stages %s and never says PASSED", "AC-07 an unknown part ends before anything starts"                                                                                                                                                                | automated                                |
| AC-08     | Record and release rule               | acceptance-only (+ unit for secrets)  | A document is read; secret filtering is pure                                                            | `report.spec.ts`: "AC-08 summary and record hold no password, token, cookie, address or user path"; reading `SPEED.md` and `TESTING.md` section 7 against the run's `record.md`                                                                                                           | tester (document)                        |
| AC-09     | NFR-06 and PRT-04 traced              | api                                   | Status as the resident sees it, through the public API                                                  | `tests/api/src/status-seen.spec.ts`: "stage1-speed AC-09 PRT-04: the resident reads each new status after take, return and transfer"; `traceability.md`                                                                                                                                   | automated (the file is read by a tester) |
| AC-NFR-01 | Each read alone under 500 ms          | integration (+ unit for the boundary) | Needs real data and services                                                                            | full run; `judge.spec.ts`: "AC-NFR-01 190th of 200: 499 passes, 500 fails"                                                                                                                                                                                                                | automated                                |
| AC-NFR-02 | The same in a mix                     | integration (+ unit)                  | Pools and connections are real; scheduling and judging are not                                          | full run; `mix.spec.ts`: "AC-NFR-02 every read gets 200 results, one slow read fails although the total passes", "AC-NFR-02 a refused connection fails"                                                                                                                                   | automated                                |
| AC-NFR-03 | District maps within 3 s              | integration (+ unit for the boundary) | Real build, browser, tiles                                                                              | full run (or `--only map` for the mechanics); `verdict.spec.ts`: "AC-NFR-03 median 3000 passes, 3001 fails, the weak connection never fails"                                                                                                                                              | automated                                |

## 2. Placement rules

- Judging, list comparison, stage plan, addresses and record text: `unit`. Vitest, no Docker, no `.env`, no browser, because `pnpm test:unit` runs them in CI. Timeouts and limits are function parameters, never environment variables or a command line switch of `test:speed`.
- `map.browser.spec.ts` needs Chromium, so it is a separate script (`test:browser`), outside `test:unit`. It serves a stand-in gateway with 10 districts and a tiny stand-in page. `map-open.mjs` takes the load timeout as an argument (default 30 s), otherwise the "never drawn" case waits 5 minutes.
- API: one new test. It reuses `member`, `authors`, `waiting`, `done` from `fixtures/staff-work.ts`; "return" is the `release` action.
- No UI E2E and no contract or Storybook test: no contract or screen changes.

## 3. Negative controls and what proves which case

Each refusal test has a passing twin with a healthy stand-in; without it the test proves nothing.

### 3.1 Fast tests (no Docker)

| AC           | Must be shown to fail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01        | two missed limits give two reason lines and exit 1; a failed read is followed by the figures of the next                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| AC-02        | for each of `media-reads`, `complaint-moderation-reads`, `map-open` and the new check of `complaint-data`: port 5432 with `media` or `complaint_api`, `localhost:3000`, a non-loopback host, no address. Error names the setting and `probe.mjs` records **no connection**. Twin: an own port is connected. A shell with `GATEWAY_URL`, `TOTAL=10`, a database URL and a marker `VITE_DEFAULT_CITY_ID` passes none of them on. The vite config, called for `build`, never calls `loadEnv`. Missing or empty `areas`, `districts`, `streets`, each `buildings-<id>` in a **temporary copy** of the list (never the developer's `.cache`). The present check of `connect` still accepts `*_api` for emails, overdue and submit |
| AC-03        | stub answers 500, 401, 404, refused, silent; 200 empty; `filesUnavailable`; only answer 150 of 200 wrong; 99,999 counted (both sets); a variant without result; a program that exits 0 without a figures file; zero requests (`NaN >= 500` must not pass)                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| AC-04        | an added `/cities/{cityId}/holidays`; a removed contract path; a fake `docker` on `PATH` records no `run`. The two Google paths are the only exclusions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| AC-05        | 0 and 9 districts, 4 loads, a failed load (the next district is still measured), a broken build, a stale `dist` present. In the browser: never drawn; drawn and not moving; no throttling for the page; no throttling for a worker while the page is slowed                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| AC-06        | a failing preparation step, a failing measurement, and SIGINT twice then SIGTERM during each: removal runs once and completes, exit 1 or 130                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| AC-07        | each part with limits kept is exit 2 `PARTIAL`, with a miss exit 1; no path through `--only` prints `PASSED`; `--only maps` calls nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| AC-08        | a reason that contains a connection string, an email, a token, a cookie and a `/Users/...` path is printed without them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| AC-NFR-01/02 | 499 and 499.6 pass, 500 fails: judge the unrounded time (`measure` rounds today). One slow read among fast ones. A PostgreSQL log line `sorry, too many clients already`, one `remaining connection slots are reserved`, and a service line with `"code":"53300"`; a clean log passes                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| AC-NFR-03    | 3000.0 passes, 3001 fails (`map-open` rounds today); weak "over 30 s" passes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 3.2 Short live cases (Docker, no 100,000 complaints)

One at a time, never beside another test system. List all containers, volumes, temporary folders and processes before and after; only the run's own may differ.

| Case | Command                                                                                                            | Proves                                                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| L1   | `--only map`, to the end                                                                                           | AC-05 real build, `dist` checksum unchanged, throttle check on real tiles; AC-06 end without failure; AC-07 `PARTIAL (map)`, exit 2 through pnpm |
| L2   | `--only map`, Ctrl+C during the Kyiv import                                                                        | AC-06 interrupted preparation, exit 130; also no `msrp-test-clamav-*` and no tool container left                                                 |
| L3   | `--only map`, Ctrl+C during the district loads                                                                     | AC-06 interrupted measurement                                                                                                                    |
| L4   | start beside a small container `msrp-bktest-other-x` that the check makes and removes itself; then with it stopped | AC-06 refusal, exit 1, the other one untouched; a stopped one does not block                                                                     |

`--only reads` and `--only mix` need no live case for acceptance: their options and stages are unit-tested and the full run executes their code. The developer may use them to debug; they are not evidence.

### 3.3 Full runs

- **One in the build**, on the finished code, started as `GATEWAY_URL=http://localhost:3000 TOTAL=10 pnpm test:speed` with the development system running without `pnpm dev`. Before and after: row counts per table of the developer's databases, object list of the development storage, checksum of `dist`. It serves AC-01, AC-02, AC-06 (passing end), AC-08 and AC-NFR-01 to 03. It must count 100,000 in both sets.
- **One more before acceptance only if** a file that is measured or measures changed afterwards (`apps`, `services`, `packages`, `tests/perf`, `tools/backup/test/support`, `infra/compose`). Documents and the new API test do not count.
- A missed limit is recorded. After a repair (D-03) one new full run is needed. No rerun until green without a change.
- **Testers make no full run**, and neither does the performance pass. They read the record, the snapshots and the fast test results. A tester who repeats a short live case does it alone, with the other tester idle.

Performance pass (`risk.md`, narrow, run alone): audit of method and record only: tile throttling, mix composition and result counts per read, data volume, database settings against the compose file, detection of refused connections, negative controls.

## 4. E2E budget

None. No user-visible change; nothing is handed to the Playwright planner or generator.

## 5. Regression scope (affected area only)

One after another, never beside a speed run:

1. `pnpm --filter backup typecheck`
2. `pnpm --filter backup exec vitest run test/safety.spec.ts`
3. `pnpm test:integration:backup`
4. `pnpm test:system:backup`
5. `pnpm --filter perf-tests typecheck` and `test:unit` (and `test:browser`)
6. The new API test: `pnpm --filter api-tests test:api status-seen`, on the shared containers with `*_api` databases (report that level; not between the two snapshots of 3.3)
7. `pnpm --filter citizen-web typecheck` (vite config), lint of the changed files

Only if `own-scanner.ts` changes: the two `scanner-*.spec.ts` of `media-service`. Only if `stack.ts` or `stack-system.ts` changes: `test:stack up ... --system`, then `down`. Not run by this plan: `media-reads.mjs`, `complaint-emails`, `-overdue`, `-submit` against a live stack; say so in the report.

## 6. Test data, environment, build notes

**Needs:** Docker; images `msrp-tippecanoe`, `msrp-media-tools`, `msrp-clamav`, and the pinned PostgreSQL and MinIO, `rabbitmq:4-management`, `redis:8`, `axllent/mailpit` already pulled; map files in `.cache/osm/kyiv`; installed Playwright Chromium; 5 GB free in Docker; mains power, idle computer. All data is generated by the run; the API test creates its own people.

**Seen in the scratch project (pnpm 10.32.1):** exit codes 1, 2, 130 pass through `pnpm <script>` and through `pnpm --filter`; pnpm then prints `ELIFECYCLE Command failed ...` (with `--filter` also `ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL`). On Ctrl+C the program gets SIGINT twice (plus SIGTERM with `--filter`) and pnpm waits for it. So: the root script starts Node directly (a `bin.mjs`, as `backup:*`), and a repeated signal never cuts the removal short.

**Build notes:**

- `Processes` changes `HOME`; give `map-open` the browser folder explicitly.
- Cleanup must await containers that are still being created, then remove by name. `OwnScanner` removes by its own random name, so renaming it (spec 5.1) breaks `remove()`; a name option in `own-scanner.ts` is safer and covers Ctrl+C before the rename.
- The importer and media processing start containers without the run's name; wait for them or find them by mount before reporting the end.
- `measure` needs a 10 s timeout and must count a refused connection as an error instead of throwing. `map-open` must catch a failed load.
- `turbo.json` needs `perf-tests#test:unit` inputs with `packages/contracts/**` and `infra/compose/**`, or a cached result hides AC-04.
- Job intervals only come from `.env.example`; the sign-in rate limits stay as in `systemEnv`, or preparation is refused.
- Try early: tiles from the disposable storage, 100 items in each admin list of Kyiv, worker throttling.

## 7. Gaps

- Valid for this computer only; connection set-up, a real phone, a real network (spec 5.6). Real servers stay open.
- A closed terminal (SIGHUP) and a killed run are not automated; the documented manual cleanup covers them (charter 2).
- AC-02 "stopped system": only that no `msrp-*` container is started can be shown, not row counts.
- The object list of the development storage has to be taken without `.env`, for example by listing its volume read-only and leaving out `.minio.sys`; not tried.

## 8. SPEC-ISSUEs

**All nine were applied to `spec.md` and `acceptance-criteria.md` before the approval.**

### Blocking (fix before the criteria are locked)

1. **Spec 4.3, AC-NFR-02: refused connections are not visible as text in service logs.** `describeError` writes type and code, never the message (invariant 8), and pool errors write only `db`. A search for "too many clients" can never match: false pass. Wording for 4.3: "PostgreSQL refuses a connection: its own log holds `too many clients` or `remaining connection slots`, or a service log holds the code `53300`". AC text can stay.
2. **AC-01, AC-06, AC-07: "the last line is" is false through pnpm** on every non-zero exit. Wording: "the last line **the command itself prints** is `SPEED: ...`; only pnpm's own failure notice may follow". Exit codes 2 and 130 do arrive, so `PARTIAL` and `INTERRUPTED` show as a failed command, as intended.
3. **AC-02: row counts cannot be taken from a stopped system, change by themselves under `pnpm dev`, and four preconditions read as four full runs.** Wording: "**Given** the development system `msrp-*` with data, running without applications and tests, or stopped; ... **Then** ... the rows of each table of the development databases (not `*_api`, `*_test`) and the objects of the development storage are the same; a stopped system stays stopped". And: "cases without `.env` or with a `.env` of that system are shown by automated tests that the run and its build read no `.env`" (nobody may move or edit the developer's file).
4. **AC-06: two tile folders are written, not one.** `Scenario.build` seeds the test city before Kyiv is imported. Wording: "(the generated tile folders of the run's cities in `.cache/osm` excepted)"; spec 5.2 likewise.

### Other

5. AC-01 preconditions are incomplete: a missing scanner, database, storage, broker, Redis or mail image would be pulled or fail late, and Chromium is needed. Wording: "a computer with Docker, the images of the development system already there, the tool images, an installed Chromium and the map files"; stage 0 checks them.
6. AC-NFR-01 and AC-03 speak of one set of 100,000. Wording: "Given 100,000 complaints; for the waiting list a separate set of 100,000 that all wait, one after the other"; in AC-03 "fewer than 100,000 in either set ... names the read or the stage".
7. AC-NFR-02: "200 answers" never ends if a refused or silent request is not counted. Wording: "until every read has at least 200 finished requests, an error counting as one".
8. Spec 5.6 / P-14: page-level throttling is expected not to reach the tile worker (not verified here). The fallback needs `TILES_PUBLIC_URL`, read when `geo-service` starts, to name a port chosen with the system, and one bandwidth shared by all connections of the local server. Add this to 5.6 and the file list. AC-05 can stay.
9. AC-08 "delivered code": define as in 3.3 (no measured or measuring file changed after the run; uncommitted changes are recorded).

No issue found: `--only mix` without the waiting set (the mix reads the main set); 200 results per read with fixed groups (all workers go on until the last read has them); two complaint databases one after the other (`complaint-service` reads the cities again at its start; wait until published).

## 9. Counts

| Layer (first)   |                  AC                   |
| --------------- | :-----------------------------------: |
| unit            |           3 (AC-03, 04, 07)           |
| integration     | 7 (AC-01, 02, 05, 06, NFR-01, 02, 03) |
| api             |               1 (AC-09)               |
| acceptance-only |               1 (AC-08)               |
| contract, e2e   |                   0                   |

Acceptance: 11 `automated`, 1 by a tester (AC-08), 0 `ui`. E2E budget: 0. Full runs: 1, plus 1 only if measured code changes; 0 by testers.
