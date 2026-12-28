# Technical analysis: stage1-speed (slice 9c)

Date: 2026-12-27. Lens: technical. Nothing was started or measured. Marks: **[seen]** read in code or a report, **[derived]** calculated from those, **[inferred]** not proven.

**Verdict: MINOR QUESTIONS.** The slice is feasible without changing product code. It fits in one slice (11 criteria proposed). Five questions are in section 7; each has a recommended answer.

The main points:

1. **The existing scripts cannot simply be chained.** `media-reads.mjs` writes into the shared `msrp-postgres-1`, and the name check in `complaint-data.mjs` accepts databases on that same server.
2. **`test:stack` as a command does not fit, but its parts do.** `SystemWorld`, `Scenario` and `People` build a separate running platform. The command itself ends with an empty target and stopped services.
3. **18 of 38 public GET operations are measured by a script.** 18 more must be added; the two Google ones should be excluded.
4. **PERF-4 cannot be tested by reads.** It concerns `notification-service`, which serves no public read. All pools together may open 105 connections; PostgreSQL allows 100 by default.
5. **Several scripts can pass without proving anything**, `map-open.mjs` among them.

## 1. Inputs reviewed

- `docs/app-core/`: `SLICES.md`, `REQUIREMENTS.md` (NFR-04 to NFR-06, PRT-04), `TESTING.md`, `app.md`; `docs/PROJECT-SPECIFICATION.md` 3, 9, 10, 11.
- All 11 scripts in `tests/perf`; `tests/api/stack/*`; `tools/backup/test/support/*`; `tools/osm-import/src/*`.
- Gateway route tables, controllers and database pools of all services; `infra/compose/docker-compose.yml`; `packages/contracts/openapi/api.yaml`.
- `reviews/nfr-performance.stage1-*.md`, pipelines and backlogs, and the earlier `reviews/ba-technical.stage1-check.md`.
- Read-only `docker ps`, `stats`, `images`, `system df`.
- **Not read:** `reviews/reconcile.stage1-check.md` (the guard forbids it to this agent; D-7 and D-8 are taken from the task), `reviews/ba-business.*`, `.env`.

## 2. Requirement to implementation

| Requirement                                 | What exists                                                                                                 | Status               |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------- |
| NFR-04, every read under 500 ms at p95      | Scripts for 18 of 38 GET operations, started by hand                                                        | PARTLY               |
| NFR-04, mix of 30 (D-8)                     | Only a map mix of 600 requests at 30, by hand, no script (`nfr-performance.stage1-map-objects.md`)          | MISSING              |
| NFR-05, 9 / 1.5 Mbit/s, 170 ms, empty cache | `map-open.mjs` has exactly these values, a new browser context per load, all districts, a limit of 3,000 ms | EXISTS, needs guards |
| Weak connection, 1.6 Mbit/s, no limit       | Fixed constants in `map-open.mjs`; no second profile                                                        | MISSING              |
| One command                                 | No root script, no `package.json` in `tests/perf`                                                           | MISSING              |
| NFR-06 traced                               | Tests exist and cite it (section 2.4)                                                                       | EXISTS, one gap      |
| PRT-04 traced                               | Tests exist, none cites it                                                                                  | Citation missing     |

### 2.1 The scripts

All read scripts use the same percentile: sort, then take value number `ceil(n × 0.95)`. That is correct. A read fails at `p95 >= 500` or at any wrong status. A network error ends the script with a failure.

| Script                                                      | Measures                                               | Needs                                                  | Writes to                                                      | Can pass without proof?                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `catalog-reads`                                             | Categories, units, staff list; 100 requests each       | Kyiv, 100 staff accounts, 50 of them executors, cookie | Nothing                                                        | No, it checks its data                                                                                   |
| `map-reads`                                                 | Search (5 kinds), object, nearby, segments; 100 each   | Kyiv                                                   | Nothing                                                        | **Partly.** Answers are not checked for content. Without `STREET_ID` it measures an easy street (PERF-2) |
| `complaint-reads`                                           | 8 reads; 200 each                                      | Resident cookie, object, two database addresses        | 100,000 complaints, files                                      | **Yes, with a small `TOTAL`**                                                                            |
| `complaint-staff-reads`                                     | 22 reads; 200 each                                     | Three staff cookies, a resident, object, category      | 100,000 complaints, files                                      | **Yes, with a small `TOTAL`.** Otherwise the best checks of all                                          |
| `complaint-moderation-reads`                                | Waiting list, pages 1 and 10; the rest without a limit | An **empty** complaint database                        | 100,000 complaints, then decides 99%                           | No                                                                                                       |
| `media-reads`                                               | Own file; internal facts and links; upload requests    | 5 residents, a token                                   | **Shared PostgreSQL** through `docker compose exec` and `.env` | No                                                                                                       |
| `map-open`                                                  | Drawn, and click acted on, per district                | Kyiv, a build of `citizen-web`                         | Nothing                                                        | **Yes:** no districts, or `0` loads, gives exit 0                                                        |
| `complaint-submit`, `complaint-emails`, `complaint-overdue` | Writes, emails, the deadline job                       | API stack                                              | Shared server, `*_api` databases                               | Not reads: outside this slice                                                                            |

### 2.2 The 38 GET operations

| Group                               | Measured by a script                              | To add                                                              |
| ----------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Map (6)                             | search, object, segments, nearby                  | `/cities`, `/cities/{id}/districts`                                 |
| Public catalog (4)                  | categories, units, limits                         | rejection reasons                                                   |
| Admin catalog (6)                   | none                                              | categories, departments, routes, units, settings, rejection reasons |
| Complaints, resident and public (7) | history, public page, own list, own page, similar | subscription, followed rejected complaint                           |
| Complaints, staff (4)               | list, card, waiting list                          | `/staff/complaints/units`                                           |
| Files (4)                           | `/media`, `/media/{id}`                           | `/staff/media`, `/staff/media/{id}`                                 |
| Accounts (7)                        | staff list                                        | `/me`, `/staff/me`, access requests, `/auth/providers`              |

- That is 18 measured, 18 to add and 2 to exclude: `/auth/google` and its callback, which redirect, sign in and depend on Google.
- `/cities`, districts, `/me`, `/staff/me` and access requests were measured once by hand: p95 at most 13 ms [seen]. They only lack a script. The other 13 have never been measured.
- `/health/*` and `/internal/*` are not public API reads. Their cost is inside the public ones.
- The list must come from the contract. A unit test should compare the measured list with every GET in `api.yaml`, so that a new read cannot be forgotten.

### 2.3 The mix of 30 and the pools

| Service                | Pools [seen]                                     | Most connections  |
| ---------------------- | ------------------------------------------------ | ----------------- |
| `geo-service`          | main 10 (library default), objects 10, search 10 | 30                |
| `identity-service`     | 20                                               | 20                |
| `notification-service` | 10 + 10 (PERF-4)                                 | 20                |
| `catalog-service`      | read 10, **admin 4**, write 1                    | 15                |
| `complaint-service`    | 10                                               | 10                |
| `media-service`        | 10                                               | 10                |
| **Total**              |                                                  | **105 [derived]** |

- `max_connections` is set nowhere, so the PostgreSQL default of 100 applies (also recorded in `nfr-performance.stage1-emails.md`).
- Reads alone can use at most 85. The highest recorded use of one copy under load is 33.
- A connection is waited for at most 2 s in catalog, complaint and media, and 3 s in identity. A pool that is too small therefore shows as slow answers first, then as errors.

**Proposed mix: 30 workers, each repeating one fixed read**, so the composition stays the same at every moment:

| Workers | Reads                                                 | Pool that must queue                           |
| ------- | ----------------------------------------------------- | ---------------------------------------------- |
| 5       | Admin catalog                                         | catalog admin (4)                              |
| 11      | Own list, staff list with filters, card, waiting list | complaint (10)                                 |
| 5       | `/me`, staff list, access requests, own files         | with the 16 above, 21 signed-in: identity (20) |
| 7       | Search, object, nearby, segments, districts           | none (three pools of 10)                       |
| 2       | Public complaint page, public categories              | none                                           |

During the mix the command samples `pg_stat_activity` per database and records the peak against `max_connections`. It fails on any error status and on any database error in the service logs. Today the scripts only ask a person to search the logs.

The mix cannot exercise the pools of `geo-service`, `media-service` or `notification-service`. The record must say so.

### 2.4 Evidence for NFR-06 and PRT-04

**NFR-06.** Analytics does not exist until stage 2, so only email applies.

| Case                                   | File                                                                        | Test                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Submit without the broker              | `services/complaint-service/test/integration/service/broker-outage.spec.ts` | `AC-13 NFR-06, invariant 6: without the broker a complaint is saved, its event comes later` |
| Close without the broker               | `services/complaint-service/test/integration/faults/close-outages.spec.ts`  | `AC-37 NFR-06: without the broker closing works, and its event follows`                     |
| Reopen without the broker              | `.../faults/reopen-outages.spec.ts`                                         | `AC-28 NFR-06: without the broker reopening works, and its event follows once`              |
| Broker and mail server down, then back | `services/notification-service/test/integration/complaint-retry.spec.ts`    | `AC-07 NOT-07 NFR-06: after an outage of broker and mail server each email arrives once`    |

**Gap:** no test goes through the whole system. API-16 of `TESTING.md` is cited by no test. Together the halves prove the requirement, because `complaint-service` never calls the email side directly.

**PRT-04.** There is one owner of the status, and residents read it from the same database.

| Case                                        | File                                    | Test                                                                                          |
| ------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------- |
| Resolved: own page, public page, history    | `tests/api/src/staff-close.spec.ts`     | `AC-28 LIF-05, LIF-06, PRV-06, HIS-02: from a submission to a resolved page`                  |
| Transfer: own and public page               | `tests/api/src/staff-actions.spec.ts`   | `AC-20 LIF-08: a transfer changes the unit and the category, not the deadline`                |
| Rejected: follower                          | `tests/api/src/followed-access.spec.ts` | `stage1-moderation AC-37 AC-38 API-23 HIS-07 PRV-01: only a subscriber learns of a rejection` |
| Reopened and resolved again, in the browser | `tests/e2e/src/reopen-journey.spec.ts`  | `stage1-moderation AC-49 AC-51 PRV-06 LIF-09: hidden, reopened and resolved again`            |

I read the bodies of the first two; the other two are listed by title. The resident pages also use `staleTime: 0`, so a page that is opened again asks again. A page left open does not refresh by itself; PRT-04 does not clearly ask for that.

## 3. Feasibility and boundaries

### 3.1 Where to run

| Arrangement                                      | Separate from `msrp-*-1`?                                                            | Fits?                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Development system                               | No                                                                                   | No                                                                                                                  |
| API stack (`prepare:stack`)                      | **No:** own databases, but the same PostgreSQL, broker, Redis and storage containers | No                                                                                                                  |
| Command `test:stack up --system`                 | Yes                                                                                  | No: it tells a fixed story, stops the source and leaves an empty target. `--large` does not combine with `--system` |
| **Its parts: `Scenario.build` or `SystemWorld`** | Yes: own containers with random ports, own processes                                 | **Yes, recommended**                                                                                                |

What these parts already guarantee [seen]:

- No setting comes from `.env` or the environment (`systemEnv`).
- `assertOwnTargets` refuses every shared port and every address that is not of this run.
- `probe.mjs` records every connection, and closing the system fails if one went elsewhere.
- The `docker` in front of the real one refuses `msrp-*-1`, `compose` and `prune`.

These guards cover the services only. **The measuring scripts connect by themselves**, so the command must check their addresses the same way before it starts them.

What must differ from the backup tests:

1. **Disk, not memory, for PostgreSQL.** By default it uses `tmpfs`, which counts against the 7.75 GiB. The kept form uses a named volume. `close()` does not remove a named volume; `downSystem(name)` does.
2. **The database settings of `infra/compose`.** The disposable server runs with defaults. The real one has `shared_buffers=512MB`, `work_mem=32MB`, `max_wal_size=2GB`. `startPostgres` accepts settings, but `SystemWorld.create` passes none: one small option.
3. **Normal intervals while measuring.** `systemEnv` runs the city, file, recovery and deadline jobs every second instead of every 60 to 300 s. `startAll(names, env)` can already override them.

### 3.2 The Kyiv map

- The raw data is on this computer: 12 files, 98 MB, in `.cache/osm/kyiv` (not in Git). The importer reads finished layers from there without a network.
- `Processes.command('tools/osm-import/src/cli.ts', ['kyiv', '--publish'])` can import into the disposable system, as `seed.ts` already does for the test city. It builds new tiles and uploads them to the disposable storage. Nothing is read from the developer's database.
- `OVERPASS_URL` must be set. If it names a port of this run where nobody listens, nothing can be downloaded, and the address check passes. A missing cache would then cause ten slow retries, so the files must be checked first.
- The importer rebuilds `.cache/osm/tiles-<Kyiv id>` in the repository. A developer's import at the same moment would collide with it.
- IDs of districts and objects are new in every import, so nothing may use a fixed ID. The busiest street must be found by a query; that also closes PERF-2.

### 3.3 The 100,000 complaints

- `complaint-data.mjs` builds them with the real domain model and saves 5,000 at a time. This respects invariants 1 and 2 and writes no events, so no emails follow.
- Three scripts each add their own 100,000, and the moderation script requires an empty database. Chained on one database they would hold up to 300,000, not the agreed 100,000, and the log cannot be emptied.
- **Smallest solution:** a fresh `complaint` database for each of the three: stop `complaint-service`, drop, create, migrate, start. The staff data then also serves the mix and the added reads.
- After the bulk insert only `ANALYZE` runs. Use `VACUUM ANALYZE`, so that no automatic vacuum starts in the middle of a measurement.

### 3.4 The district map

- **Build, not the development server.** `map-open.mjs` serves the built application with gzip. But it takes whatever lies in `apps/citizen-web/dist`, which may be old. The command must build the current code into a folder of its own (`vite build --outDir`) and pass that folder on.
- **Districts:** all 10 active ones, as in step 2. At least 10 must be required, otherwise an empty list passes.
- **Runs:** 3 per district, each with a new context. The median is judged and the slowest is printed.
- **Interactive** means: the map is drawn (over 2% of the sampled pixels differ from the background), the script clicks in the middle, and the first camera movement caused by that click is the moment that counts. Earlier negative controls proved that a missing map and an ignored click both fail.
- **Limits of the proof:** the MapLibre worker (504 KB, 143 KB compressed) may escape the throttle. A second method that throttled everything gave at most 2.32 s, so the result stands. Connection set-up, a real phone and a real network are not covered.
- A map request that failed to throttle would look fast. The command should first load one file of known size and check that it takes the expected time.

### 3.5 One command, order and parallel work

| Step                                                                 | Together?                                          |
| -------------------------------------------------------------------- | -------------------------------------------------- |
| 1. Checks: Docker, images, map files, power, load of the computer    |                                                    |
| 2. Start the system, then import Kyiv; build `citizen-web` beside it | Yes, nothing is measured yet                       |
| 3. People and 100 staff accounts                                     | Yes, while the map is imported                     |
| 4. Restart the services with normal intervals                        |                                                    |
| 5. Reads, script by script                                           | **No**                                             |
| 6. Mix of 30                                                         | **No**                                             |
| 7. Map at 9 Mbit/s, then at 1.6                                      | **No**: headless Chromium draws with the processor |
| 8. Table, record, removal                                            |                                                    |

Measurements share one processor and one database, so running them side by side would falsify both. Creating complaints is also a load and must not overlap with a measurement.

**Report and failure:** one table with name, p50, p95, limit and errors, plus peak connections, computer, power source and versions. All steps run even if one fails; the exit code is 1 if any limit is missed or any step proved nothing. An interrupted run also removes its containers and volumes.

### 3.6 Memory and duration

| Item                                                  | Figure                                 | Source                              |
| ----------------------------------------------------- | -------------------------------------- | ----------------------------------- |
| Shared containers now                                 | about 1.9 GiB                          | `docker stats`, today               |
| Disposable containers, highest each                   | about 0.9 GiB                          | `nfr-performance.stage1-restore.md` |
| PostgreSQL with larger buffers and 100,000 complaints | 0.8 GiB seen once on the shared server | `nfr-performance.stage1-media.md`   |
| **Together**                                          | **about 3 to 3.5 GiB of 7.75**         | [derived]                           |

The computer has 16 GB, and seven services and Chromium run outside Docker. `media-service` alone took 171 MiB; the others were never recorded. The memory of the tile builder is not recorded either.

| Step                                     | Time               | Source                                  |
| ---------------------------------------- | ------------------ | --------------------------------------- |
| Import of Kyiv with cached files         | 52 to 57 s         | `nfr-performance.stage1-map-objects.md` |
| Start of seven services                  | 5 s                | `nfr-performance.stage1-restore.md`     |
| Map, 10 districts × 3 loads at about 2 s | about 1 min        | [derived]                               |
| Map at 1.6 Mbit/s, 10 × 1 at about 4 s   | under 1 min        | [derived] from one page                 |
| All reads                                | under 1 min        | [derived] from the p95 values           |
| 100,000 complaints, three times          | **never recorded** | The scripts print it; no report kept it |
| Containers, sign-ups, build, restarts    | **never recorded** |                                         |

The known parts add up to about 4 minutes. I give no total, because the largest part has no figure. The first run should record it.

## 4. Conflicts

| #   | Severity | Conflict                                                                                                                                                                     | Evidence                                                          |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| C-1 | **HIGH** | `media-reads.mjs` inserts and deletes rows in the shared PostgreSQL, by default in the developer's `media` database, and reads `.env`                                        | `docker compose … exec -T postgres`, default `database = 'media'` |
| C-2 | **HIGH** | The check in `connect()` looks only at the database name. It accepts `complaint_api` on the shared server and refuses `src_complaint` of the disposable one                  | `complaint-data.mjs`: `/_(acc_[a-f]\|api\|test)$/`                |
| C-3 | HIGH     | Chained scripts would hold up to 300,000 complaints, and the moderation script refuses a filled database                                                                     | 3.3                                                               |
| C-4 | HIGH     | Runs that prove nothing can pass: no districts, `0` loads, a small `TOTAL`, an old build                                                                                     | 2.1, 3.4                                                          |
| C-5 | MEDIUM   | `map-reads`, `catalog-reads`, `map-open` and `media-reads` use `localhost:3000` when no address is given. A forgotten argument would silently measure the developer's system | Defaults in each script                                           |
| C-6 | MEDIUM   | PERF-4 was sent to this slice, but reads do not touch `notification-service`. The real point is 105 possible connections against 100                                         | 2.3                                                               |
| C-7 | MEDIUM   | Database settings and job intervals of the disposable system differ from the real ones                                                                                       | 3.1                                                               |
| C-8 | MEDIUM   | Refused connections are found only if a person searches the logs                                                                                                             | Headers of two scripts                                            |
| C-9 | LOW      | The two profiles of `map-open.mjs` cannot be chosen, and the round trip of the weak one is not in the decision                                                               | Constants; earlier run used 150 ms                                |

No conflict with contracts, schema, permissions or other services' data. The command reaches several databases directly, as test tooling already does; invariant 5 concerns services.

## 5. Specification and implementation

| Topic                                                           | Specification                                           | Code                                                  | Rely on                                              |
| --------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Speed figures (section 9)                                       | Lists results of single runs by step                    | Same scripts, other builds                            | The new record; replace the figures after acceptance |
| "Session-checked reads … 100 requests"                          | 100                                                     | The report says 500 requests                          | The report                                           |
| Connections (section 11)                                        | 20 for `notification-service`                           | Correct, but the sum of all services (105) is nowhere | The code                                             |
| Coverage of reads                                               | Does not say that 13 GET operations were never measured | True                                                  | The code; close it here                              |
| `TESTING.md` 7, "load test for NFR-04" before release, blocking | Described                                               | No command exists                                     | This slice creates it                                |

## 6. Regression risks

1. **`tools/backup/test/support`** is shared with the backup suites. A new option of `SystemWorld.create` must keep today's defaults. Run typecheck, `safety.spec.ts` and the system tests of `backup`.
2. **`complaint-data.mjs`** is also used by `complaint-emails.mjs`, `complaint-overdue.mjs` and `complaint-submit.mjs`, which use `*_api` databases. A stricter check on the server would stop them. Require it only for the new command, or decide it for all.
3. **`apps/citizen-web/dist`** must not be overwritten.
4. **Left-over containers and volumes** after an interrupted run: 265 volumes already exist on this computer.
5. **CI and `pnpm test:*`** must not start this command by accident. It belongs before a release, not in a pull request.
6. **Falsified results:**
   - No read is rate-limited; the limiter guards only sign-in, registration, recovery and access requests. Signing in many people is safe in the disposable system (limit 1,000 or more).
   - No session cache exists. `identity-service` keeps city names for 5 minutes, as in real use.
   - The first requests after a start are slower (24 against 6 ms). Send a few unmeasured ones first.
   - A staff session ends after 30 minutes without use, so sign staff in shortly before their reads.
   - The computer is on battery now, with a load of 3 to 4. Record both.

**Does product code have to change?** No, not to measure. If a limit is missed, the fix is a separate decision, and the tier may rise. Every recorded figure is far below its limit: 83 ms for the slowest required read, 2.20 s for the slowest district.

## 7. Open questions

**Q-1. What does "a mix of 30" mean?**

- A (recommended): 30 at a time, several hundred requests, every kind of read under 500 ms at p95, no error. The earlier map mix used the word this way.
- B: 30 requests in total. A p95 of 30 values says little.
- C: 30 at a time, recorded without a limit.

**Q-2. What happens with the 105 possible connections (PERF-4)?**

- A (recommended): record the sum and the measured peak here, and put the decision on the "before launch" list. Reads can use at most 85, so no limit is at risk.
- B: raise `max_connections` or shrink pools now. This changes product configuration and needs its own tests.

**Q-3. What if the raw map files are missing, for example on another computer?**

- A (recommended): stop at once and say which files are missing. The command never uses the internet.
- B: download them. This takes unknown time and depends on a public server.

**Q-4. Is the gap in NFR-06 closed here?** (one test through the whole system, API-16)

- A (recommended): trace only, as the slice says, and record the gap for 9f.
- B: add the test here: `Scenario.cutMail()` already exists, but the slice grows by a second topic.

**Q-5. How is PRT-04 traced?**

- A (recommended): a table in this slice's `traceability.md`, and `PRT-04` added to the titles of the first two tests in 2.4. Titles only, no assertion changes.
- B: the table only. The rule that test titles carry the requirement ID stays unmet.

Settled by convention unless the human objects: Google routes are excluded; the weak profile uses 1.6 Mbit/s down, 1.5 up and 170 ms, one load per district; the map is judged by the median of three.

## 8. Smallest solution, size and split

1. A runner in `tests/perf` that builds the system from the existing parts, starts each script as its own process with explicit addresses, collects the results and removes everything. Root command, for example `pnpm test:speed`.
2. A shared address check for all measuring scripts; no default addresses.
3. `media-reads.mjs`: a database address instead of `docker compose exec`.
4. `map-open.mjs`: build folder and profile as arguments, at least 10 districts and 1 load, a check of the throttle.
5. `map-reads.mjs`: busiest street by query, answers checked for content.
6. New: 18 reads, the mix, the peak of connections, the search of the logs.
7. One option in `SystemWorld.create` for database settings and the volume.
8. Unit tests for the judging part (missed limit, error, empty result, missing step) and for the comparison with `api.yaml`.
9. A recorded run, `traceability.md`, a short instruction, `TESTING.md` 7.

**Size [estimate]:** about 900 to 1,100 lines, of which 200 are changes to existing scripts; no product code, no new dependency.

**Proposed criteria (11):**

| #   | Criterion                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | One command runs everything, prints one table and ends with 0 only if every limit is kept                            |
| 2   | It never reaches a shared container or a developer's database; a wrong address is refused before anything is written |
| 3   | Every public GET except the two of Google is measured; a new one that is not measured fails a test                   |
| 4   | Each read: 100,000 complaints, 10 at a time, p95 under 500 ms, no errors                                             |
| 5   | The mix of 30 keeps the limit; peak connections are recorded and none is refused                                     |
| 6   | Every Kyiv district is interactive within 3 s with the agreed 4G and an empty cache                                  |
| 7   | The weak connection is recorded without a limit                                                                      |
| 8   | Missing data, an old build or an empty answer fails the run; so does a missed limit (shown by a deliberate break)    |
| 9   | After success, failure or interruption nothing is left behind                                                        |
| 10  | A recorded run names computer, power, versions, figures and duration                                                 |
| 11  | NFR-06 and PRT-04 are traced to file and test name                                                                   |

**Split:** not needed at 11. If the criteria grow beyond 12, split into **9c-1** (system, reads, mix, record) and **9c-2** (district map, weak connection, tracing). 9c-2 reuses the system of 9c-1.

## 9. Lower-priority notes

- The scripts wait for an answer before sending the next request, so they do not show queues of a real crowd. This matches "10 at a time".
- `complaint-moderation-reads.mjs` also measures five things without a limit. A switch to skip them would shorten the run.
- PERF-1 to PERF-3 of the email step concern a script outside this slice.
- `probe.mjs` writes one line per new connection. The effect is small and makes results slower, not faster.
- Search with one-letter words reached 286 ms and is the read closest to its limit. It is worth adding to the search group.
- The browser loads tiles from the storage container on another port. This worked with the shared storage; try it early with the disposable one.

## 10. Not inspected

- No run of any script, so every figure comes from an earlier report on an earlier build.
- The queries of the 13 never measured reads; their speed is unknown, though their tables are small.
- `apps/service-portal` and `apps/admin-panel`: NFR-05 names only the district map of residents.
- Whether the throttle covers the map worker in the installed browser version.

## 11. Readiness

**MINOR QUESTIONS.** No blocking conflict. Q-1 changes a criterion; the others have safe recommended answers.
