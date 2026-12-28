# Spec: stage1-speed (slice 9c)

Date: 2026-12-27. Tier: Standard. Sources: `reviews/reconcile.stage1-speed.md`, both BA reports, the code.

## 1. Goal and user value

The person who prepares a release runs one command and learns whether every public read and the district map of the resident application keep their limits (NFR-04, NFR-05). The command says `PASSED` only when it has proved it, never touches working data, and leaves a record that shows what was measured and where.

## 2. Scope

**In.** The command; the 36 public reads of section 5.4, each on its own and in a mix; the ten Kyiv district maps; the weak connection (recorded); the record page; `TESTING.md` section 7; the trace of NFR-06 and PRT-04 with one new API test; safety of `media-reads.mjs` and of the check in `complaint-data.mjs`; a small repair in one service or in the resident application if a limit is missed (D-03).

**Out.** Analytics and exports (stage 2); production-like hardware, long or growing load, a limit on searches, metrics and alerts (before launch); a real phone (9e); other browsers (9d); speed of upload, conversion, submitting, emails and the deadline job; configuration of database connections; a test through the whole system for an email outage (API-16, noted for 9f); the two Google redirects, files, map tiles and calls between services; running in CI or nightly.

## 3. Decisions

The human answered on 2026-12-27: "agree with all six recommendations and the defaults".

| ID   | From    | Decision                                                                                                                                                                                                                            |
| ---- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | S-1     | 95% of the requests of each kind of read, on its own at 10 at a time, take under 500 ms; the same limit holds in a mix at 30 at a time. 36 public `GET` operations count; the two Google redirects do not. Load: 100,000 complaints |
| D-02 | S-2     | Five loads in each of the ten Kyiv districts; the middle one is within 3 s; the slowest is recorded                                                                                                                                 |
| D-03 | S-3     | A missed limit makes the command fail. A small repair in one service or the resident application belongs to the slice; anything larger goes to the human. The limit is never changed to get a pass                                  |
| D-04 | S-4     | Run by hand before each release by the person who prepares it; one record page in `docs/app-core`; `TESTING.md` section 7 names the command and NFR-05                                                                              |
| D-05 | S-5     | PRT-04 is traced, and one short API test is added: the resident reads the status after take, return and transfer                                                                                                                    |
| D-06 | S-6     | The highest number of database connections is recorded against the limit (105 possible, 100 allowed). No configuration change; the decision is taken before launch                                                                  |
| D-07 | default | "Interactive": shapes are drawn and the first tap moves the map. Window 360 x 740; 9 Mbit/s down, 1.5 up, 170 ms; empty cache                                                                                                       |
| D-08 | default | The weak connection of 1.6 Mbit/s is recorded without a limit                                                                                                                                                                       |
| D-09 | default | Raw map files come from `.cache/osm/kyiv`. If one is missing the command stops and names it. Nothing is downloaded                                                                                                                  |
| D-10 | default | NFR-06 is only traced                                                                                                                                                                                                               |
| D-11 | default | The waiting list keeps its hardest case: all 100,000 complaints wait                                                                                                                                                                |
| D-12 | default | Power source and load of the computer are recorded. The results count for this computer only                                                                                                                                        |
| D-13 | default | The command makes its own disposable system and data and can never reach the shared `msrp-*` containers, `.env` or the developer's databases. `media-reads.mjs` and the check in `complaint-data.mjs` are made safe                 |

## 4. Functional behaviour

### 4.1 The command

| Call                                             | Meaning                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `pnpm test:speed`                                | The full run. The only one that is a release result                 |
| `pnpm test:speed --only reads` (or `mix`, `map`) | One part, for development, with the preparation that the part needs |

The last line that the command itself prints and the exit code are the verdict (pnpm adds its own notice after an exit code other than 0):

| Last line                                            | Exit | When                                                                                             |
| ---------------------------------------------------- | :--: | ------------------------------------------------------------------------------------------------ |
| `SPEED: PASSED`                                      |  0   | Full run, every stage proved something, every limit kept                                         |
| `SPEED: FAILED` followed by one line for each reason |  1   | A limit missed, an error, a missing proof, or a stage that could not run. Also for a partial run |
| `SPEED: PARTIAL (<part>), not a release result`      |  2   | Partial run with every limit of that part kept                                                   |
| `SPEED: INTERRUPTED`                                 | 130  | Ctrl+C or a termination signal                                                                   |

A missed limit or a failed read does not stop the run: the other figures are still taken. A failed preparation stops it.

### 4.2 Stages, in this order

| #   | Stage                                                | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Checks, before anything is started                   | The read list equals the public `GET` operations of the contract without the two Google ones; Docker, the images of `infra/compose`, `msrp-tippecanoe` and `msrp-media-tools` and the Chromium of Playwright are there (nothing is pulled); `areas.json`, `districts.json`, `streets.json` and one `buildings-<id>.json` for each district are there and not empty; no other disposable system (`msrp-bktest-*`, `msrp-test-clamav-*`) is running, because it would falsify the times and fill Docker's memory; it is named and left alone; Docker has at least 5 GB of free space; commit, uncommitted changes, computer, power and load are noted |
| 1   | Preparation. **Only here may work run side by side** | (a) the system: `Scenario.build`, import of Kyiv, staff, residents and pending access requests; (b) a production build of the resident application from the present source into a new folder of this run                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2   | Services restarted                                   | Job intervals as in `.env.example`, not the short ones of the tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 3   | Waiting list                                         | Empty complaint database; 100,000 complaints that all wait; `VACUUM ANALYZE`; page 1 and page 10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 4   | Main set                                             | New complaint database; 100,000 complaints (5.3); `VACUUM ANALYZE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | Reads on their own                                   | Each variant: content check, 10 unmeasured requests, 200 measured, 10 at a time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 6   | Mix                                                  | 30 at a time (5.5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 7   | District map                                         | Check of the slowed connection; 10 districts x 5 loads at 9 Mbit/s; then 10 x 1 at 1.6 Mbit/s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 8   | End                                                  | Summary, record text, verdict, removal of everything the run made                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

Measurements and the creation of complaints run one after another: they share one processor and one database.

`--only reads` runs 0 to 5 and 8; `mix` runs 0, 1, 2, 4, 6, 8; `map` runs 0, 1, 2, 7, 8.

### 4.3 What proves a result

| Situation                                                                                                                                                                            | Result                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| A status other than the expected one, a refused or lost connection, no answer in 10 s                                                                                                | Error. The read fails, however fast the answer was              |
| An answer of 200 without what the read expects, or with `filesUnavailable`, `namesUnavailable` or `unitsUnavailable`                                                                 | Error. Checked on **every** measured answer, not only the first |
| Fewer than 100,000 complaints before a measurement of complaints                                                                                                                     | Fail                                                            |
| A read or variant without a result, or a measuring program that ends without writing its figures                                                                                     | Fail, named                                                     |
| A public `GET` in the contract that the list does not have, or a listed one that the contract no longer has                                                                          | Fail in stage 0, named; nothing is started                      |
| Fewer or more than 10 districts; a district without five loads; a load that does not draw or does not move on the tap                                                                | Fail                                                            |
| The build of the resident application fails                                                                                                                                          | Fail. No other build is used                                    |
| A file of known size (1,000,000 bytes) arrives faster than the set speed allows, asked once by the page and once by a worker from the address of the map tiles                       | Fail: the connection was not slowed                             |
| PostgreSQL refuses a connection: its own log holds `too many clients` or `remaining connection slots`, or a service log holds the code `53300` (service logs never hold the message) | Fail                                                            |

A time of 500 ms is not "under 500 ms". The 95th percentile is value number `ceil(0.95 x n)` of the sorted times, as today. A district median of exactly 3,000 ms is within 3 s.

The number of complaints and of requests cannot be lowered from outside: the command passes its measuring programs their whole environment and inherits no `TOTAL`, address or token from the caller.

### 4.4 Roles and permissions

No permission changes. Each read is made by a role that the permission matrix allows (5.4). The reads run as guest, resident, executor, controller, portal admin and platform admin.

## 5. Technical design

### 5.1 Parts that are reused

| Part                                                            | Used for                                                                                                                                    | Change                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `SystemWorld`, `Processes` (`tools/backup/test/support`)        | Own PostgreSQL, storage, broker, Redis, mail, scanner and services; own ports; `docker` that refuses `msrp-*-1`; record of every connection | `SystemWorld.create` takes database settings; defaults stay                                       |
| `Scenario.build`                                                | Migrations, root admin, running services                                                                                                    | A hook that hands out the world as soon as it exists, so that an interrupted build can be removed |
| `People`, `Visitor`, `Mailbox`                                  | Residents, staff, sign-in, submissions, actions                                                                                             | None                                                                                              |
| `assertOwnTargets`, `SHARED_PORTS`                              | Address check in the command and in the measuring scripts                                                                                   | None                                                                                              |
| `downSystem` (`stack-system.ts`)                                | Removes containers and named volumes of one name                                                                                            | None                                                                                              |
| `build`, `save`, `readyFiles`, `measure` (`complaint-data.mjs`) | Complaints through the domain model, percentiles                                                                                            | `measure` takes the concurrency and a content check; `readyFiles` takes the owner type            |
| `map-open.mjs`                                                  | The district map                                                                                                                            | See 5.6                                                                                           |
| `complaint-moderation-reads.mjs`                                | The waiting list                                                                                                                            | A switch for the judged part only; content check; figures written to a file                       |

The disposable PostgreSQL keeps its data on a named volume (not in memory) and has `shared_buffers`, `work_mem` and `max_wal_size` of `infra/compose/docker-compose.yml`. The system name is `speed-<8 hex>`, printed at the start; its containers are `msrp-bktest-speed-...`. The scanner container gets that name when it is created. A repeated Ctrl+C (pnpm passes it on twice) does not cut the removal short.

### 5.2 Safety

- No setting comes from `.env` or the caller's environment (`systemEnv`).
- Before a measuring program starts, every address it gets passes `assertOwnTargets` with the ports of the run.
- `OVERPASS_URL` names a port of the run where nobody listens.
- The resident application is built with no env file (`envDir: false`); `vite.config.ts` reads `.env` for the development proxy only when serving. `apps/citizen-web/dist` is not used or changed.
- `complaint-reads` and `complaint-staff-reads` are replaced (5.7). `map-reads`, `catalog-reads`, `map-open`, `media-reads` and `complaint-moderation-reads` lose every default address, and refuse an address on a shared port or outside `127.0.0.1` before any request or write. `media-reads.mjs` uses `MEDIA_DATABASE_URL` instead of `docker compose` and `.env`.
- `complaint-submit`, `complaint-emails` and `complaint-overdue` keep their present check: they use the `*_api` databases and are outside this slice.
- The import of Kyiv and the seed of the test city rebuild `.cache/osm/tiles-<city id>`, folders of generated files that every import rewrites. With the record in `.cache/speed`, they are all that the run writes outside its own folders. No other map import may run at the same time.

### 5.3 Data

**Waiting set:** as `complaint-moderation-reads.mjs` makes it today (100,000, all waiting for moderation).

**Main set:** 100,000 complaints in total, with the composition of today's `complaint-staff-reads.mjs` (4 waiting, 1 in progress, 4 resolved, 1 rejected in ten; 500 unrouted; 500 priority; 5 rare matches), of which, not in addition: 500 about one object and 200 of one resident, as in `complaint-reads.mjs`. Plus the few items made through the API as people make them: the card with 6 files, 100 subscribers and 50 log entries; a public page; a rejected complaint with a follower. Also 30 unattached files of a resident and 30 of an executor, 100 staff accounts (at least 50 executors) and 20 pending access requests.

Signed-in sessions are kept alive while data is made (a staff session ends after 30 idle minutes).

### 5.4 The 36 reads

All paths are under `/api/v1`. "Good answer" is checked on every response. Roles: G guest, R resident, EX executor, CO controller, PA portal admin, PL platform admin. Mix group: see 5.5.

| #   | Read                                   | Role           | Variants measured on their own                                                                                                                                                                 | Good answer                                               | Mix |
| --- | -------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | :-: |
| 1   | `/cities`                              | G              | one                                                                                                                                                                                            | Kyiv listed                                               |  D  |
| 2   | `/cities/{id}/districts`               | G              | one                                                                                                                                                                                            | 10 districts                                              |  D  |
| 3   | `/cities/{id}/units`                   | G              | 100 items                                                                                                                                                                                      | not empty                                                 |  E  |
| 4   | `/cities/{id}/categories`              | G              | 100 items                                                                                                                                                                                      | not empty                                                 |  E  |
| 5   | `/cities/{id}/limits`                  | G              | one                                                                                                                                                                                            | the limits                                                |  E  |
| 6   | `/cities/{id}/rejection-reasons`       | G              | one                                                                                                                                                                                            | not empty                                                 |  E  |
| 7   | `/objects/search`                      | G              | "вулиця Хрещатик", "про", "садова 4", one-letter words, "садова" page 5, a word with no match                                                                                                  | results; empty only for the last                          |  D  |
| 8   | `/objects/{id}`                        | G              | a building                                                                                                                                                                                     | that object                                               |  D  |
| 9   | `/objects/{id}/segments`               | G              | the street with most sections, found by a query, 200 items                                                                                                                                     | not empty                                                 |  D  |
| 10  | `/objects/{id}/nearby`                 | G              | a building                                                                                                                                                                                     | not empty                                                 |  D  |
| 11  | `/objects/{id}/complaints`             | G              | object with 500: page 1, page 10                                                                                                                                                               | not empty                                                 |  E  |
| 12  | `/complaints/{id}`                     | G              | the public page                                                                                                                                                                                | that complaint                                            |  E  |
| 13  | `/auth/providers`                      | G              | one                                                                                                                                                                                            | both flags present                                        |  E  |
| 14  | `/me`                                  | R              | one                                                                                                                                                                                            | own ID                                                    |  C  |
| 15  | `/me/complaints`                       | R              | page 1 (200 own)                                                                                                                                                                               | not empty                                                 |  B  |
| 16  | `/me/complaints/{id}`                  | R              | own page                                                                                                                                                                                       | that complaint                                            |  B  |
| 17  | `/me/similar-complaints`               | R              | object with 500                                                                                                                                                                                | not empty                                                 |  B  |
| 18  | `/complaints/{id}/subscription`        | R              | a subscriber                                                                                                                                                                                   | `subscribed: true`                                        |  B  |
| 19  | `/me/followed-complaints/{id}`         | R              | the follower of the rejected one                                                                                                                                                               | that complaint                                            |  B  |
| 20  | `/media`                               | R              | 30 files                                                                                                                                                                                       | 30 files                                                  |  C  |
| 21  | `/media/{id}`                          | R              | one own file                                                                                                                                                                                   | that file                                                 |  C  |
| 22  | `/staff/me`                            | EX             | one                                                                                                                                                                                            | own ID                                                    |  C  |
| 23  | `/staff/complaints`                    | EX, CO, PA, PL | EX page 1, page 10, `mine`; CO page 1; PA page 1, page 10, each status, category, district, from, to, priority true and false, unit, five filters together, unrouted; PL page 1, page 10, city | not empty; 5 for the five filters                         |  B  |
| 24  | `/staff/complaints/units`              | PA             | one                                                                                                                                                                                            | not empty                                                 |  B  |
| 25  | `/staff/complaints/{id}`               | EX             | the large card                                                                                                                                                                                 | 6 files, 100 subscribers, 50 entries, nothing unavailable |  B  |
| 26  | `/staff/media`                         | EX             | 30 files                                                                                                                                                                                       | 30 files                                                  |  C  |
| 27  | `/staff/media/{id}`                    | EX             | one own file                                                                                                                                                                                   | that file                                                 |  C  |
| 28  | `/staff/moderation`                    | PA             | page 1, page 10 on the **waiting set** (stage 3)                                                                                                                                               | 50 items                                                  |  B  |
| 29  | `/staff/accounts`                      | PA, PL         | 100 items each                                                                                                                                                                                 | 100 items for PL; not empty for PA                        |  C  |
| 30  | `/staff/access-requests`               | PA, PL         | pending                                                                                                                                                                                        | not empty                                                 |  C  |
| 31  | `/admin/cities/{id}/categories`        | PL             | 100 items                                                                                                                                                                                      | not empty                                                 |  A  |
| 32  | `/admin/cities/{id}/departments`       | PL             | 100 items                                                                                                                                                                                      | not empty                                                 |  A  |
| 33  | `/admin/cities/{id}/routing-rules`     | PL             | one                                                                                                                                                                                            | not empty                                                 |  A  |
| 34  | `/admin/cities/{id}/units`             | PL             | 100 items                                                                                                                                                                                      | not empty                                                 |  A  |
| 35  | `/admin/cities/{id}/settings`          | PL             | one                                                                                                                                                                                            | the settings                                              |  A  |
| 36  | `/admin/cities/{id}/rejection-reasons` | PL             | one                                                                                                                                                                                            | not empty                                                 |  A  |

### 5.5 The mix

30 workers that each always have one request under way. Each group takes its reads in turn, so the composition stays the same from start to end. The run lasts until every read has at least 200 finished requests, an error counting as one; all workers go on until then, and every answer counts.

| Group                   | Reads                            | Workers | Why                                              |
| ----------------------- | -------------------------------- | :-----: | ------------------------------------------------ |
| A admin catalog         | 31 to 36 (6)                     |    5    | pool of 4 must queue                             |
| B complaints, signed in | 15 to 19, 23 to 25, 28 (9)       |   11    | pool of 10 must queue                            |
| C other signed in       | 14, 20 to 22, 26, 27, 29, 30 (8) |    5    | with A and B, 21 signed in against identity's 20 |
| D map                   | 1, 2, 7 to 10 (6)                |    7    |                                                  |
| E public                | 3 to 6, 11 to 13 (7)             |    2    |                                                  |

**Evaluation per kind of read:** the answers of one operation (one row of 5.4) are taken together, its variants in turn, and their own 95th percentile must be under 500 ms. 36 verdicts; the total over all requests is printed but judges nothing. In the mix the waiting list (28) reads the main set, where the 90,000 complaints that are not rejected wait.

Peak connections: `pg_stat_activity` of the disposable server is sampled every 250 ms during the mix, without the sampler; the command holds no other connection then. The record gives the peak beside `max_connections` (100) and the possible 105. The mix does not exercise the pools of `geo-service` beyond group D, of `media-service`, or of `notification-service` (PERF-4); the record says so.

### 5.6 District map

`map-open.mjs` takes the gateway address, the build folder, the profile (`4g` or `weak`), the number of loads and a result file; it serves the build compressed, opens `/cities/{Kyiv}/districts/{id}` in Chromium with a new context for each load, waits for drawn shapes, clicks the middle and takes the time of the first camera movement, as today. It demands 10 districts and at least one load. A load that does not finish within 30 s counts as failed and the next district goes on. In the `weak` profile (1.6 down, 1.5 up, 170 ms) times are only recorded; a load not interactive within 30 s is recorded as "over 30 s".

The map tiles are loaded by a worker straight from the storage, so slowing the page alone may not reach them. The check of 4.3 is therefore made in both places. If the browser does not slow the worker, which is expected, the tiles go through the local server of this script. It then slows page and tiles together, with one bandwidth shared by all connections. `TILES_PUBLIC_URL`, which `geo-service` reads at its start, therefore names a port that is chosen with the system (P-14).

Limits of the proof, written on the record page: connection set-up, a real phone and a real network are not covered.

### 5.7 Files

Sizes are estimates in lines.

| File                                                                                     | Change                                                                                                                                      | Lines |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `tests/perf/package.json`, `tsconfig.json`                                               | New package `perf-tests`: `speed`, `typecheck`, `test:unit`; workspace dependency on `backup`; no new external dependency                   | 30    |
| `tests/perf/speed/cli.ts`                                                                | New: options, stages, verdict, signals, removal                                                                                             | 180   |
| `tests/perf/speed/system.ts`                                                             | New: the disposable system with Kyiv and people                                                                                             | 180   |
| `tests/perf/speed/data.ts`                                                               | New: main set, moved from `complaint-reads.mjs` and `complaint-staff-reads.mjs`                                                             | 200   |
| `tests/perf/speed/reads.ts`                                                              | New: the table of 5.4, taking over the reads of the four files below                                                                        | 280   |
| `tests/perf/speed/mix.ts`                                                                | New: groups, connections, service logs                                                                                                      | 110   |
| `tests/perf/speed/report.ts`                                                             | New: judging, summary, record text                                                                                                          | 150   |
| `tests/perf/speed/*.spec.ts`                                                             | New: judging, contract comparison, measuring against a stub server that is slow, wrong or empty, database settings against the compose file | 220   |
| `catalog-reads.mjs`, `map-reads.mjs`, `complaint-reads.mjs`, `complaint-staff-reads.mjs` | Removed (P-1); their reads and data move to the files above                                                                                 | -430  |
| `tests/perf/map-open.mjs`                                                                | 5.6                                                                                                                                         | +60   |
| `tests/perf/complaint-moderation-reads.mjs`, `complaint-data.mjs`, `media-reads.mjs`     | 5.1, 5.2                                                                                                                                    | +70   |
| `tools/backup/test/support/system.ts`, `scenario.ts`                                     | Two small options                                                                                                                           | +15   |
| `apps/citizen-web/vite.config.ts`                                                        | 5.2                                                                                                                                         | +3    |
| `package.json`, `turbo.json`                                                             | `"test:speed"` starts Node directly; inputs of the unit tests                                                                               | +8    |
| `services/media-service/test/integration/own-scanner.ts`                                 | An option for the container's name, so that it can be removed after Ctrl+C                                                                  | +4    |
| `tests/api/src/status-seen.spec.ts`                                                      | New, D-05                                                                                                                                   | 60    |
| `docs/app-core/SPEED.md`                                                                 | New record page                                                                                                                             | 80    |
| `docs/app-core/TESTING.md`, `SLICES.md`                                                  | Section 7; status of 9c and the PRT-04 gap line                                                                                             | +10   |
| `docs/specs/stage1-speed/traceability.md`                                                | New                                                                                                                                         | 30    |

No change to contracts, schema, permissions, events or services. No migration. A repair after a missed limit (D-03) is added only with its own figures. `tools/backup/test/support` is shared: its typecheck, `safety.spec.ts` and the backup system tests run after the change. Commands of other slices and CI do not start the speed run.

### 5.8 The record page `docs/app-core/SPEED.md`

1. How to run: what must be there (Docker, the two images, the map files), idle computer on mains power, the command, how to remove what a killed run left (`msrp-bktest-speed-...`).
2. What it proves and what not: this computer only, no proof for the real servers; the load measurement before launch of `REQUIREMENTS.md` section 11 is still open; a stub scanner; `fsync=off` in the disposable database (reads only are judged); pools that the mix does not exercise; limits of 5.6.
3. Latest full run, copied from the text the command writes to `.cache/speed/<run>/record.md`: date, commit and whether there were uncommitted changes; computer, memory, power source, load at start and end; amounts of data; table of reads (on its own: p50, p95, errors; mix: requests, p95, errors); peak connections; districts (median drawn, median moved, slowest, kB; weak connection); time of each stage; verdict with reasons.
4. Earlier runs: one line each: date, commit, verdict.

### 5.9 Duration

No total can be given yet. Recorded: import of Kyiv with cached files 52 to 57 s; start of seven services 5 s; district maps 1.9 to 2.2 s a load on an earlier build, so the 50 judged loads alone take about 2 minutes. **Never recorded:** the creation of 100,000 complaints (done twice), containers, sign-ups, the build. The first run records each stage. No step is repeated: one disposable system, two complaint sets (the two that the decisions need), one build.

### 5.10 Technical choices for approval

| ID   | Choice                                                                                                                                                       | Alternative                          | Why                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | ---------------------------------------------------------------------- |
| P-1  | One table of reads in `tests/perf/speed`; the four read scripts it takes over are removed. Accepted records of earlier slices that name them stay as history | Keep them and keep two lists         | The mix needs all reads in one place; two lists drift                  |
| P-2  | Two complaint sets: waiting, and a main set that joins the staff and resident compositions                                                                   | Three sets as the scripts make today | The mix needs one database where all 36 reads answer; one seeding less |
| P-3  | 200 requests per variant, 10 unmeasured before; at least 200 per read in the mix                                                                             | 100                                  | Comparable with the accepted figures                                   |
| P-4  | Mix groups of 5.5                                                                                                                                            | 36 reads in plain rotation           | Makes the three small pools queue                                      |
| P-5  | In the mix, one verdict per operation, variants together; on its own, one per variant                                                                        | Per variant in both                  | S-1 speaks of kinds of read                                            |
| P-6  | Controller page 1 added to the complaint list                                                                                                                | Leave it out                         | No script signs in as a controller                                     |
| P-7  | Exit codes 0, 1, 2, 130 and `--only`                                                                                                                         | Partial run exits 0                  | A partial run can never be read as a pass                              |
| P-8  | Uncommitted changes are recorded, not refused                                                                                                                | Refuse                               | This slice's own run happens before its commit                         |
| P-9  | Weak connection: one load per district, 1.5 Mbit/s up, 170 ms, never fails on time                                                                           | Five loads                           | No limit to judge                                                      |
| P-10 | `envDir: false` for the measured build and a one-line change in `vite.config.ts`                                                                             | Build with `.env`                    | D-13: `.env` is not read                                               |
| P-11 | The address rule of 5.2 for the read and map scripts; the three writing scripts outside the slice unchanged                                                  | Change all                           | Their `*_api` databases are on the shared server                       |
| P-12 | The import's tile folder in `.cache` is accepted as written by the run                                                                                       | A setting in the map importer        | Generated files; no product tool change                                |
| P-14 | Tiles are slowed by the browser if the check shows that it works, otherwise by the script's own server                                                       | Only slow the page                   | The limit would be kept by tiles that arrive at full speed             |
| P-15 | The run refuses to start beside another running disposable system or with under 5 GB free in Docker                                                          | Run anyway                           | False times; 7.75 GiB for all containers                               |
| P-13 | The person copies the record into `SPEED.md`                                                                                                                 | The command rewrites the page        | A run does not change tracked files                                    |

## 6. Non-functional requirements

| Topic        | Target                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-04 reads | p95 under 500 ms per read, 10 at a time, and per kind in the mix at 30, 100,000 complaints (AC-NFR-01, AC-NFR-02)                                        |
| NFR-05 map   | median of 5 loads within 3,000 ms in each district (AC-NFR-03)                                                                                           |
| Security     | Nothing of the shared system or `.env` is reached; summary and record contain no password, token, cookie, email address or internal token (AC-02, AC-08) |
| Reliability  | Nothing of the run is left after pass, fail or interruption (AC-06)                                                                                      |

## 7. Open items

None that the decisions leave unsettled. Section 5.10 waits for approval.

Not yet proven, to be tried early in the build: the browser loading tiles from the disposable storage; the duration of the run; that the disposable catalog holds starting data of every admin list for Kyiv.

## 8. As built

Accepted on 2026-12-28. Built as specified, with these differences and additions:

- **Files:** the stages are in `run.ts` and take their tools as an argument, so that tests run them with stand-ins; `cli.ts` keeps arguments, output and the record. The mix is in `measure.ts` and `run.ts`, judging in `judge.ts`, the order of stages and the removal in `plan.ts` and `orchestrate.ts`, the checks before the start in `checks.ts`, child programs in `programs.ts`, the map stage in `maps.ts` and `map-measure.mjs`.
- **Own process group:** `bin.mjs` starts the run apart from the terminal and passes signals on. Otherwise Ctrl+C also reaches the docker commands of the removal.
- **Map tiles:** the browser slows the page only, so the two servers of `map-measure.mjs` slow page, API and tiles over one line (P-14). The run fails when a district names tiles that do not come over this line.
- **Duration:** about five minutes, of which the maps take three and the mix 7 s.
- **Main set:** 100,004 complaints, the four extra ones made through the API.
- **Result:** `SPEED: PASSED` twice on 2026-12-28; the second run is on the record page. No limit was missed, so nothing in the product was repaired.
- **Open:** 24 minor remarks in `reviews/backlog.stage1-speed.md`.
