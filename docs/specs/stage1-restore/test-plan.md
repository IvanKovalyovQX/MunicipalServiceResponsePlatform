# Test plan: stage1-restore (slice 9b-1)

Date: 2026-12-27. Tier: Critical. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`, the code and tests at `4ad9622`. Nothing was run while writing this plan; times and memory are estimates.

Levels used here:

- **unit**: `tools/backup/src/domain/*.spec.ts`, no I/O;
- **integration**: `tools/backup/test/*.spec.ts` with own PostgreSQL, storage and RabbitMQ, and `identity-service/test/integration`;
- **system**: the whole disposable system with real services, `tools/backup/test/system/*.spec.ts`. In Vitest terms it is integration; it is named apart because it is slow and costly.

No contract, API, Storybook or browser tests are added: no API, event, permission or screen changes. `tests/api` and `tests/e2e` use the shared stack and prove no criterion here. **E2E budget 0.** "The map opens" and "the video plays" are proven over HTTP (section 3.6); a browser would add only rendering, which a restore cannot change when the bytes, types and policy are equal.

## 1. Layer map

Acceptance check `ui`: a tester sees the result at the command line. `automated`: the passing test is the evidence.

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Check |
|---|---|---|---|---|---|
| AC-01 | The platform works again | system (+ unit, integration) | unit: content type per kind, set name confirmation. integration: rows, files, types, policy, migrations, output, absent buckets. system: map, evidence after clean-up, video, sign-ins, new complaint, email | `src/domain/content-types.spec.ts`, `test/restore.spec.ts`, `test/system/platform.spec.ts` | ui |
| AC-02 | Only an empty, stopped system, when confirmed | integration (+ unit) | unit: facts of a target to a decision and message. integration: each non-empty store and each sign of a running platform, with real database, storage and queues. One case (c) with the real `complaint-service` in system | `src/domain/target.spec.ts`, `test/restore-refused.spec.ts`, `test/system/platform.spec.ts` | ui |
| AC-03 | A bad backup or a wrong key is refused | integration (+ unit, system for (e)) | unit: fingerprint, key ID, shell against `.env`, unknown migration. integration: (a) to (f) with nothing written. system: only "no code is accepted until reset and new setup" of (e), which needs `identity-service` | `src/domain/restore-keys.spec.ts`, `test/restore-bad-set.spec.ts`, `test/system/platform.spec.ts` | ui |
| AC-04 | Deleted accounts stay deleted | system (+ unit, integration) | unit: which set gives the list. integration: the identity function; case (b) as database facts (time T, unknown ID, migrations, named source); `verify` lines. system: case (a), the consumers, sign-in, registration, `verify` before and after the start | `src/domain/deletion-list.spec.ts`, `identity-service/test/integration/restore.spec.ts`, `test/restore-deleted.spec.ts`, `test/system/losses.spec.ts` | ui |
| AC-05 | No old session, step or link works | system (+ integration) | integration: `revoked_at`, `consumed_at`, `cancelled_at`, one transaction. system: the saved cookies, step and links against the started services | `identity-service/test/integration/restore.spec.ts`, `test/system/platform.spec.ts` | automated |
| AC-06 | Events between snapshots take effect, once | system (+ unit, integration) | unit: window per event type and boundary. integration: which outbox rows lose their mark. system: (a) to (d) need the consumers | `src/domain/event-window.spec.ts`, `test/restore-events.spec.ts`, `test/system/losses.spec.ts` | automated |
| AC-07 | Emails at most 24 hours old | system (+ unit, integration) | unit: age rule. integration: exact boundary with a frozen clock on rows, dropped count. system: what the mail stub really receives | `src/domain/email-age.spec.ts`, `test/restore-events.spec.ts`, `test/system/losses.spec.ts` | automated |
| AC-08 | Numbers are never given twice | system (+ unit, integration) | unit: S and the jump. integration: sequence value from the newer set, repeat does not jump twice. system: the first real number and the overdue run | `src/domain/number-jump.spec.ts`, `test/restore-events.spec.ts`, `test/system/platform.spec.ts` | automated |
| AC-09 | An unfinished restore cannot be used and can be repeated | integration | Databases, storage and queues are enough; signals and kills need the tool process only | `test/restore-interrupt.spec.ts` | ui |
| AC-10 | The operator's instruction | acceptance-only | Only a person can prove that the text is enough. The sentences of 5.7 are read, not tested | `docs/app-core/BACKUP.md`, `ARCHITECTURE.md`, `app.md`, `REQUIREMENTS.md` | ui |
| AC-NFR-01 | Nothing personal or secret leaks | integration (+ unit) | unit: messages and address refusal. integration: output, arguments, child environment, `inspect`, server log, disk. The `identity` step runs in the tool process, so no service is needed | `src/domain/messages.spec.ts` (extend), `test/restore-leak.spec.ts` | automated (and security pass) |
| AC-NFR-02 | Large file, memory, duration | integration | One real process with a 512 MB object | `test/restore-size.spec.ts` | automated (and performance pass) |

**Real services are needed only for** AC-01, AC-04 (a), AC-05, AC-06, AC-07, AC-08 (first number, overdue) and the last part of AC-03 (e). AC-02, AC-03, AC-09, AC-NFR-01 and AC-NFR-02 are proven on databases, storage and queues.

### 1.1 Rules applied

Pure decisions are unit tests. Anything that reads or writes a database, a bucket, a queue or a process is integration. System tests hold only what needs a consumer, an HTTP session or an email. A system test does not repeat rows, checksums or refusals.

## 2. Test titles

Titles carry the AC-ID and the requirement ID. Table cases use `test.each`.

### 2.1 Unit (`tools/backup/src/domain/`)

| File | Cases |
|---|---|
| `target.spec.ts` | AC-02: table, view, sequence, extension objects only, absent bucket, empty bucket, one object, one message, consumer, connection, port; a marker changes the decision; an object not listed by the marked set is foreign |
| `deletion-list.spec.ts` | AC-04 PRV-07: newest finished set that opens and is intact; a newer unreadable one is named; `.partial` never counts; none readable is a failure, never an empty list; a failed query is not "nobody" |
| `event-window.spec.ts` | AC-06: `citizen.deleted` without limit; data events at first snapshot minus 24 h, 1 ms before, at, after; AC-07: email events at restore minus 24 h, exactly (sent) and 1 ms older (never sent); an unknown type fails |
| `email-age.spec.ts` | AC-07 NOT-07: 23 h, exactly 24 h kept, 24 h + 1 ms cancelled; age from `created_at`, not from the data time |
| `number-jump.spec.ts` | AC-08 DF-07: 100007 gives next 110008; 100500 in a newer set gives 110501; the lower value of a newer set is ignored; a saved value of an unfinished restore is used as is |
| `content-types.spec.ts` | AC-01: photo and preview `image/jpeg`, video `video/mp4`, map type and `Cache-Control` as in `tools/osm-import/src/tiles.ts` |
| `restore-keys.spec.ts` | AC-03: fingerprint null compares nothing; other fingerprint; other ID; shell differs from `.env` for either name; TOTP values only from `.env`; `--lost-2fa-key` skips only these two; AC-02: a missing service port or `RABBITMQ_URL` |
| `messages.spec.ts` (extend) | AC-NFR-01: no `detail`, row, ID of an account or connection string; a `/` in a password gives no tail; a child gets no `BACKUP_KEY` and no TOTP key |

### 2.2 `identity-service/test/integration/restore.spec.ts`

Uses the existing `Harness`. Accounts, sessions and links are made through its HTTP routes.

- `AC-04 PRV-07: a listed account is erased as DELETE erases it, with the original time, and publishes one event` (compare the row and tables with `account-deletion.spec.ts`);
- `AC-04: an account already deleted is untouched; an unknown ID is saved with ID and time only`;
- `AC-04: a second call changes nothing and adds no event`;
- `AC-04: a listed account needs no recent sign-in and no Redis`;
- `AC-05 NFR-07: all sessions of residents and staff are revoked, second steps consumed, unused links cancelled; a new sign-in and a new link work`;
- `AC-05: passwords, blocks, roles, 2FA and recovery codes are unchanged`;
- `AC-06 AC-07: publication marks of identity rows follow the window`;
- `AC-05: a failure in the middle leaves the database unchanged` (a trigger of the test raises on the insert into `outbox`);
- `AC-03: with another TOTP key a code is refused with a 4xx, not 500, and a recovery code works` (spec 5.6).

`account-deletion.spec.ts` stays unchanged.

### 2.3 Integration (`tools/backup/test/`)

| File | Cases |
|---|---|
| `restore.spec.ts` | AC-01: success output (target before the question, duration, next steps, no credential), exit 0; rows, sequences and file checksums equal the set; content types and map policy; anonymous read of media and uploads refused, of the map allowed; absent buckets are created; log tables equal row by row and triggers on (invariant 7); all migrations of the code; a root script run of `backup:restore` passes the exit code |
| `restore-refused.spec.ts` | AC-02 (a) to (g) as a table, and: view only, map bucket only, upload bucket only, unmigrated second database, each of the three running signs alone, broker down, a queue other than `media.events.dlq`, addresses of two servers, a second restore from another folder while one is held, `--force` and `--lost-2fa-key` change nothing. Each: exit 2, message, **before and after equal** (databases, objects, queue counts, folder tree) |
| `restore-bad-set.spec.ts` | AC-03 (a) to (d), (f), `.partial`, missing, cut dump, damaged `checked.enc`; refused before the question; folder unchanged except the lock, **`checked.enc` still there after a damaged file** (see 3.7); (e) exit 0 and secrets byte-equal; AC-03 invariant 1: an evidence row removed from the temporary database while a copy is held gives exit 1 and no open database |
| `restore-deleted.spec.ts` | AC-04 (b): T, C, migrations one behind, source named, newer unreadable set named; `verify` exit 1 with `Not finished`, read-only; `verify` exit 0 after the test makes the unlinked state; `verify` reports a hanging file; `verify` prints no account ID; a later `create` of the restored data still lists C (P-11) |
| `restore-events.spec.ts` | AC-06: unpublished marks per type at the boundary; old unpublished email events marked published; AC-07: rows of `delivery`, `complaint_notice`, `complaint_delivery` at 23 h, 24 h, 24 h + 1 ms with a frozen clock, `resident_id` cleared, `SENT` untouched, count printed; AC-08: sequence with and without a newer set; no `complaint` status or log row changed (invariant 2) |
| `restore-interrupt.spec.ts` | AC-09 (a) `SIGTERM` and `SIGINT` while `pg_restore` runs; (b) `SIGKILL` while files are copied; (c) `SIGKILL` after four renames; (d) `SIGKILL` after the marker says all six are in place: the repeat only opens, and a row added by hand survives; each: connect and migrate CLI fail on at least one database; repeat equals a clean restore; repeat with another set; foreign object: exit 2, object kept; no temporary database, marker, `pg_restore` or check container |
| `restore-leak.spec.ts` | AC-NFR-01: success, refusal, interrupted run, `pg_restore` failure on a canary row, failure in the identity step, `verify`, password with `/`; all needles in output, argument records, child environments, `inspect` of containers the tool creates, `docker logs` of the target, `TMPDIR` and the folder |
| `restore-size.spec.ts` | AC-NFR-02: 512 MB video, peak under 300 MB, same SHA-256, duration printed |
| `safety.spec.ts` (extend) | section 4 |

Comparison "equals a clean restore": rows of every table ordered by key, without `outbox.published_at` and the IDs and times of events that the restore creates; object keys, sizes, SHA-256 and types; sequence values. Both runs use the same frozen clock.

### 2.4 System (`tools/backup/test/system/`)

Two files, each: build a source system, make and check one set, stop the services, restore once into an empty system, start, assert. Tests of a file share that restore and run in order; they read only, except where a new complaint or account is the point.

| File | Content |
|---|---|
| `platform.spec.ts` | AC-02 (c) on the empty target first. Data R. AC-01: map URL from the gateway fetched anonymously with its type and a `Range` request; B's evidence before and after a clean-up run; video link: `video/mp4`, 206 on `Range`, same SHA-256; media read without signature 403; B and the executor sign in; new complaint of B to closing and its email. AC-05: the saved cookies (resident, staff) 401, second step refused, both links refused, the waiting link email absent from the stub, B signs in and a new reset link works. AC-08: 110008, and the overdue complaint keeps `due_at`, is priority, one log entry. Last, AC-03 (e): a second empty target, `--lost-2fa-key`, only `identity` and the gateway: old codes refused, `reset-admin-2fa`, new setup, sign-in |
| `losses.spec.ts` | AC-04 (a): `verify` before the start exits 1; after it, 0 within 5 minutes; A cannot sign in, address in no table, registers again, complaint public and unlinked, no subscription, no email. AC-06 (a) to (d). AC-07: mail stub holds exactly the two emails; dropped count |

Separate actors avoid conflicts between criteria (a deleted resident and a blocked executor would break AC-01 in the same set).

The clean-up run of AC-01 is observed, not waited for: the test plants an expired unattached file and waits until it is gone, then reads the evidence.

An assertion "no email" is made after a later marker email has arrived and all queues are empty, never after a pause.

## 3. Test set-up

### 3.1 Containers and processes

| Part | Image | Used by | Memory (estimate) |
|---|---|---|---|
| PostgreSQL | `POSTGRES_IMAGE` | integration, system | 0.4 GiB |
| Storage | MinIO digest of compose | integration, system | 0.25 GiB |
| RabbitMQ | `rabbitmq:4-management` | integration (restore files), system | 0.2 GiB |
| Check container of the tool | as PostgreSQL, `BACKUP_CHECK_MEMORY_MB=1024` | each restore, briefly | up to 1 GiB |
| Redis | `redis:8` | system | 0.02 GiB |
| Mail stub | `axllent/mailpit`, ports 1025 and 8025 to random ports | system | 0.05 GiB |
| Virus scanner | `OwnScanner` of `media-service/test-scanner`, image `msrp-clamav`, test signature only | system | 0.1 GiB |
| Media tools, map tiles | `msrp-media-tools`, `msrp-tippecanoe`, one short container per job | system | under 0.5 GiB with small files (limits are 1 and 2 GiB) |

Services on the host: `geo`, `catalog`, `identity`, `notification`, `media`, `complaint` and `api-gateway` (about 1 GB of host memory, outside Docker's limit). No Google stand-in: with no `GOOGLE_CLIENT_ID` Google sign-in is off. No web application.

**One set of containers serves source and target.** The source uses databases `src_*`, its own buckets, vhost `src`, Redis database 0; the target uses six bare databases (no table), no buckets or empty ones, vhost `dst`, Redis database 1. Before the restore the test stops all source services and deletes the source buckets, so nothing can come from the source. `msrp_restore` and the server lock are per server, so restore files run one after another.

All published ports are random on `127.0.0.1`. Service ports are taken free from the system before the start.

### 3.2 How processes get settings

- Each service starts as `node --import tsx --import <probe> src/main.ts` with its folder as `cwd` (tsx reads the decorator settings there). **Never a package script**: `start`, `dev` and `db:migrate` load `../../.env` and fill every missing variable from it.
- The same for the seed (`tools/osm-import/src/seed.ts`), `staff:create-admin`, `reset-admin-2fa` and the migrations (the `./migrate` exports, or `migrate-cli.ts`).
- One function builds the environment from nothing: `PATH` (shim first), temporary `HOME` and `TMPDIR` (in a Docker-shared folder), `DOCKER_HOST`, and every setting. Secrets, tokens and keys are generated per run. Short technical intervals: `MEDIA_RETRY/SWEEP/CLEANUP_SECONDS=1`, `COMPLAINT_OVERDUE/RECOVERY/CITY_SYNC_SECONDS=1`, `CATALOG_SYNC_SECONDS=1`, high rate limits.
- The tool starts through `support/launcher.ts` with a temporary env file and a clock, as in 9a. `Running` must open `stdin` to type the set name.
- Ready means `/health/ready`, waited for with a timeout. A service is stopped with `SIGTERM` and awaited. The world kills every started child on close (9a backlog 10).

### 3.3 Data through the services

Source order: migrate; seed the test city (`seed.ts`, which also builds and publishes a real map); first platform admin by the CLI and 2FA over HTTP; staff by access request, approval, link from the mail stub and 2FA; residents by registration and confirmation; uploads through `media-service`; submit, moderate, take, close over the gateway. A small cookie-jar client in `support/client.ts` sends the CSRF header and origin; `tests/api/src/fixtures` cannot be imported because their ports are fixed. SQL in the source is allowed only for what no user can do: `setval` of `complaint_number` to 100007, a passed `due_at`, ages of email rows and one unpublished old event.

Integration tests keep `DataD` and add rows for sessions, link requests, outbox and notification rows, a video, and a `bare` case (databases without tables).

### 3.4 Events between the snapshots, without timing

The queues are not in a backup, so an event that waits in a queue at `create` is exactly an event "between the snapshots". No race is needed: a consumer is stopped.

| Case | How |
|---|---|
| AC-04 (a) | Stop `complaint`, `media`, `notification`; delete the account over HTTP; wait until the identity outbox row is marked; `create` |
| AC-06 (a) | Suspend the scanner; upload a video and submit; stop `complaint`; resume; wait until `media` is `READY` and its event marked |
| AC-06 (b) | Executor takes a complaint; stop `complaint`; block the executor; wait for the mark |
| AC-06 (c) | Stop the scanner; upload and submit a photo; leave it `PROCESSING` in both; after `create` it starts again |
| AC-06 (d) | Any event that `complaint` applied in the run; compare statuses, log and files before the backup and after the start |
| AC-07 unreceived closing | Stop `notification`; close the complaint; wait for the mark |
| AC-07 waiting rows | Point `notification` of the source at a closed SMTP port, make two closings, then age `created_at` to now minus 23 h and 25 h and set `next_attempt_at` to now |
| AC-05 waiting link | A third resident asks for a reset link while the source mail is down |

Each case first asserts that the source is in the intended state.

### 3.5 Time

- The restore takes its time from the `Clock` of the launcher. Boundaries (24 h, 24 h + 1 ms) are integration tests with a frozen clock and rows relative to it.
- System tests use the real clock of the services (`main.ts`, no test clock). Ages are made in the data (3.4), at 23 h and 25 h, far from the boundary.
- The second step lives 10 minutes and reset links 1 hour. The AC-05 test reads `expires_at` and **fails if the step or a link has expired at the moment of use**; otherwise a refusal proves nothing. The source build takes these last, right before `create`.
- A staff session ends after 30 idle minutes: the same rule, with `revoked_at` asserted too.

### 3.6 Map and video without a browser

Map: the URL that `geo-service` gives, fetched with no credential: 200, `application/vnd.pmtiles`, the cache header, 206 for `Range`, bytes equal to the source. Video: the signed link: 200 and 206, `video/mp4`, SHA-256 equal.

### 3.7 Needed from the developer (no test switches in product code)

1. `restore` and `verify` go through `run(args, host)`; the confirmation line comes from an input of `Host`.
2. All times (restore start, ages, window) come from `Clock`.
3. `pg_restore` runs through `docker` from `PATH` with the database name in its arguments; each rename and the opening are separate statements, so that the shim or the TCP gate can hold one.
4. The port check uses the local host only, IPv4 and IPv6.
5. Reusing `read()` of `check.ts` would remove `checked.enc` of a damaged set. Spec 4.2 says the folder does not change: the restore must not unmark.
6. `Settings.totpKey` reads the environment only today; the restore needs the value from the env file. `check` keeps its rule.
7. The "other connection" check counts client backends only, or autovacuum gives false refusals.
8. The shared erasing code must not need Redis.

Support changes: `support/world.ts` (broker, bare target, service ports), `containers.ts` (RabbitMQ, Redis, mail stub), `gates.ts` (hold a `PUT` as well as a `GET`), `docker-shim.ts` (action `stall`: start the real `pg_restore` and hold the rest of its input), new `system.ts`, `services.ts`, `client.ts`, `scenario.ts`, `compare.ts`.

The canary failure of `pg_restore` must pass `backup:check` first: add `CHECK (bk_ok(description))` where `bk_ok` returns false only when the role `bk_poison` exists, and create that role on the target server only.

## 4. Never the shared stack

Five layers, each able to stop a run alone.

1. **No inheritance.** Environment built from nothing; no package script that reads `.env`; no `infra/compose`, `infra:*`, `env:start`, `compose` or `prune`.
2. **Allow list before spawn.** `assertOwnTargets` changes from "not these two ports" to: every address variable (`*_DATABASE_URL`, `S3_*ENDPOINT`, `RABBITMQ_URL`, `REDIS_URL`, `SMTP_URL`, `*_SERVICE_URL`, `TILES_PUBLIC_URL`, `*_PORT`, `CLAMAV_HOST`) must be on `127.0.0.1` with a port that this world created or reserved, never one of 1025, 3000 to 3007, 3099, 3310, 4000 to 4019, 4099, 5173 to 5175, 5273 to 5275, 5432, 5672, 6379, 8025, 9000, 9001, 15672. The container name starts with `msrp-bktest-`.
3. **Completeness.** A test reads `.env.example`: each variable is either set by the support code or in a written "not used" list. A new setting fails the test instead of falling back.
4. **Probe.** `probe.mjs` is preloaded in the tool, every service and every CLI; after each run every `connect` target must be an own port.
5. **Shim.** On the `PATH` of the tool and of the services: refuses and records `msrp-*-N`, `compose`, `prune`. Each file asserts an empty record.

The guard is tested (`safety.spec.ts`), and **no guard test connects to a shared port**:

- `AC-NFR-01: these tests refuse %s before anything starts` (table: each shared port, another host, shared container, missing `RABBITMQ_URL`, missing service port);
- `AC-NFR-01: a variable of .env.example that no list names fails`;
- `AC-NFR-01: a connect to an unlisted port is noticed` (the listener is a random port of the test itself);
- `AC-NFR-01: a call for msrp-postgres-1 is refused by the stand-in` (exists);
- `AC-NFR-01: no start of a child of the tests contains --env-file`.

CI has no `.env` and no `infra:up`, so a fallback cannot succeed there. By hand, before and after the first local run: `docker ps` and `docker volume ls`; the shared containers keep their ID and start time.

## 5. Deliberate breaks

One at a time: see the named test fail, undo, confirm a clean diff, record in the pipeline report.

| # | Break | Test that must fail |
|---|---|---|
| 1 | Empty means "no rows", not "no table" | `restore-refused` (a) |
| 2 | The upload bucket is not looked at | `restore-refused` upload bucket |
| 3 | Dead-letter queues are not counted | `restore-refused` (e) |
| 4 | The consumer check is removed (then the connection check, then the port check: three runs) | `restore-refused` running signs |
| 5 | The server lock is not taken | `restore-refused` second restore |
| 6 | A missing `checked.enc` is accepted | `restore-bad-set` (a) |
| 7 | The key ID is compared instead of the fingerprint | `restore-bad-set` (d) |
| 8 | The evidence proof after the identity steps is skipped, and the first one too | `restore-bad-set` evidence removed |
| 9 | The list is read from the named set, not the newest | `restore-deleted` (b) |
| 10 | Unknown IDs are not saved | identity `restore.spec`, `restore-deleted` |
| 11 | The erasing uses the time of the restore | `restore-deleted` (b) |
| 12 | Sessions are not revoked | identity `restore.spec`; `platform` AC-05 |
| 13 | Challenges are not consumed | `platform` AC-05 |
| 14 | Link requests are not cancelled | `platform` AC-05 |
| 15 | `citizen.deleted` is not published again | `losses` AC-04 |
| 16 | The data event window starts at the restore time, not at the first snapshot | `event-window.spec`, `restore-events` |
| 17 | Old email events stay unpublished | `restore-events`; `losses` AC-07 |
| 18 | `complaint_delivery` rows are not cancelled | `restore-events` AC-07 |
| 19 | 24 hours becomes "less than" | `email-age.spec` |
| 20 | No number jump from the newer set | `restore-events` AC-08 |
| 21 | A real name is opened before all six are in place | `restore-interrupt` (c) |
| 22 | The repeat ignores "all six in place" | `restore-interrupt` (d) |
| 23 | The repeat removes every object of the buckets | `restore-interrupt` foreign object |
| 24 | `pg_restore` keeps server error logging on | `restore-leak` docker logs |
| 25 | A child gets the whole environment | `restore-leak` child environment |

## 6. Regression before the first acceptance round

Changes outside `tools/backup`: `identity-service` (new export, shared erasing code), root scripts, `pnpm-lock.yaml`, four dependencies moved, `turbo.json`, `ci.yml`, documents.

| Part | Commands | Uses | Side by side |
|---|---|---|---|
| A | `pnpm install --frozen-lockfile`, `lint`, `typecheck`, `test:unit` | no Docker | with anything |
| B | `test:integration:identity`, `pnpm --filter identity-service test:contract`, then the `tests/api` files `resident`, `complaint-deletion`, `media-deletion` | shared stack (own test databases), never a restore | with A and C; not with D |
| C | `test:integration:backup` (9a suites and the new integration files) | own containers, one set-up | with A, B or D |
| D | `test:system:backup` | own containers, one set-up | with A or C |
| E | the breaks of section 5 | as their tests | after C and D are green |

Wave 1: A, B, C. Wave 2: D, then E. At most two disposable set-ups at once. Part B writes the shared test databases, as normal development does; if the human wants the shared stack untouched in this slice, B needs their word or CI.

Not needed: Storybook, other service integration tests, the rest of `tests/api` and e2e: no other service code, schema, API or event changes. If the developer changes more than the export in another service, add its suites.

### 6.1 CI

- `tools/backup/package.json`: `test:integration` becomes `vitest run test --exclude 'test/system/**' --no-file-parallelism ...`; new `test:system` = `vitest run test/system --no-file-parallelism --testTimeout=360000 --hookTimeout=600000`.
- Root: `test:system:backup`, chained after `test:integration:backup` in `test:integration`. `turbo.json`: `test:system` with `cache: false`.
- `integration-backup`: timeout 20 to 35 minutes; still no `infra:up`; pulls `rabbitmq` as well.
- New job `system-backup`, timeout 30 minutes, no `infra:up` and no `.env`: install, `docker build -q -t msrp-clamav infra/clamav`, `msrp-media-tools infra/media-tools`, `msrp-tippecanoe infra/tippecanoe`, then `pnpm test:system:backup`, with service logs uploaded on failure (the data is invented).

### 6.2 Run time and memory (estimates)

System: each file about 4 to 6 minutes (build 2 to 3, restore 1, start and assert 1 to 2). New integration files about 12 to 18 minutes, mostly check containers, interrupts and the 512 MB case. With the 9a suites part C is about 25 to 30 minutes. If too slow, split C into two shards (refused and bad-set; the rest), each with its own containers. Measure after the first run and record it.

Docker: 7.75 GiB, about 2.9 in use by the shared stack, about 4.8 free. A system set-up peaks at about 2 to 2.5 GiB, an integration set-up at about 1.9: **at most two at once**. If Docker refuses or a container is killed, stop and ask; change neither Docker's memory nor the shared stack.

## 7. Acceptance

Testers do not run the suites of this plan.

### 7.1 Own system

`pnpm --filter backup test:stack up <name> <folder> --system [--variant losses] [--ages 2]` starts the containers of 3.1, builds the source by the code of 3.3, makes and checks the set (`--ages`: an older one as well), stops the source services and leaves a bare target. It writes into the folder: `.env` (target; `COMPOSE_PROJECT_NAME=msrp-bktest-<name>`; all ports random), `keys.sh`, and `people.md` with the invented sign-ins, cookies and links. `test:stack start|stop <name>` runs the back-end services from that `.env`; `down <name>` removes only its own containers, volumes and processes. `pnpm dev`, as `BACKUP.md` writes it, may be used in the copy instead when no other `pnpm dev` runs (the web applications have fixed ports). PostgreSQL and MinIO get **named volumes** `msrp-bktest-<name>_postgres` and `_minio`, so that section B of `BACKUP.md` can be tried.

Each tester uses an own copy of the working tree without the repository `.env`, puts the written `.env` there and sources `keys.sh`. Before typing the set name, read the printed container and addresses: a `msrp-` name without `bktest`, or port 5432 or 9000, means stop.

**Never in this slice:** `infra:up`, `infra:down`, `env:start`, `docker compose`, `docker volume rm msrp_*`. In a copy of the repository these still act on the running `msrp` project (SPEC-ISSUE 1).

| Pass | Name | Scope | Alone |
|---|---|---|---|
| Performance | `perf` | 9a-sized data (`--large`, Kyiv map): duration by step, memory and disk peaks, time until events are consumed; gives the recorded recovery test for `BACKUP.md` | yes, first; `BACKUP_CHECK_MEMORY_MB=2048` |
| Tester A | `acc-a` | `BACKUP.md` only: AC-10, AC-01, 02 (a to c, f, g), 04, 09 (Ctrl+C) | |
| Tester B | `acc-b` | AC-03, AC-02 (d, e), charters 1, 2, 4, 5 of `risk.md` section 6 | |
| Security | `sec` | R1, R3, R4, R7, R9 to R13, R16, R17 | |

At most two of A, B and security at once.

## 8. Test data and environment

Docker; images: PostgreSQL and MinIO digests, `rabbitmq:4-management`, `redis:8`, `axllent/mailpit`, `msrp-clamav`, `msrp-media-tools`, `msrp-tippecanoe`; Node 24.7; about 6 GiB free disk. Invented data only, canaries as in the criteria. No account, flag or external call.

## 9. Gaps

- AC-10 has no automated check; the compose commands of section A and B cannot be run as written here (SPEC-ISSUE 1).
- Power cut and real flush to disk: SIGKILL covers processes only.
- The evidence proof of D-13 cannot fail on a set that passed `check`; only the fault of `restore-bad-set` reaches it.
- "Within 5 minutes" is proven with short intervals. With production values the longest waits are the media retries (about 2 minutes) and consumer back-off (30 seconds); only the testers see these.
- Rendering of the map and playback of the video in a browser are not tested.
- "Stored in no database" is checked in rows; dead tuples and the write-ahead log still hold erased values for a while.

## 10. SPEC-ISSUE

All 13 were applied to the criteria and the specification by the orchestrator on 2026-12-27, before the approval.

| # | Problem | Proposed text |
|---|---|---|
| 1 | **Blocking AC-10.** Spec 5.8 A step 5 (`pnpm infra:up`) and B (`infra:down`, `docker volume rm msrp_*`) act on the compose project `msrp` from any copy, and its ports are fixed, so a second stack cannot start. "Every command succeeds as written" would mean using the real system, against D-10 and AC preamble | AC-10 Then: "every `backup:` command succeeds as written. Steps that name the compose project or its volumes are tried with the names of the disposable copy; a step that was not run as written is named in the table of recovery tests" |
| 2 | AC-05: an executor with 2FA has a password, so cannot hold a set-password link; and it is unclear how one link is both held and waiting | "B holds an unused password-reset link and an approved staff member without a password a set-password link; a reset request of a third resident still waits to be sent" |
| 3 | AC-05: the second step lives 10 minutes; after it, a refusal proves nothing | Add: "the step and the links are used before they expire" |
| 4 | R has a `READY` video in no complaint. A media link is given only through a complaint, so it cannot be played | "B's closed complaint also has one `READY` video" |
| 5 | AC-01 "the video plays", "the map opens" have no observable | "the video's signed link, and the map address with no credential, answer a full and a range request with the right type and the same bytes" |
| 6 | AC-03 (a) is refused only for the missing `checked.enc`; the deleted evidence row proves nothing, and no legal input reaches the evidence proof of the restore | (a) "a set whose check failed because the evidence row was deleted". Add to AC-03: "if a restored closed complaint has no evidence, the run exits 1 and no database is open" |
| 7 | AC-03 (e) "no staff 2FA code of K1" and no statement on the failure | "no code of an authenticator set up before is accepted, and the sign-in fails without a server error, until ..." |
| 8 | AC-07 "the number of emails dropped" does not say what is counted; `complaint_delivery` has no `created_at` | Spec 4.6: "the age of a `complaint_delivery` row is that of its notice". AC-07: "the output gives the number of waiting emails cancelled and of email events that will not be sent" |
| 9 | AC-09 has no case after all six are in place, though spec 4.7 forbids deleting then | Add (d): "with `SIGKILL` when all six have their names and are not all open; the repeat only opens them and deletes nothing" |
| 10 | AC-NFR-01 "container setting" includes the target server, which holds `POSTGRES_PASSWORD` (9a had the same) | "of the settings of a container that the tool creates" |
| 11 | AC-NFR-01 "any part of a password" cannot be tested | "a password, its encoded form, or a piece of it of 6 characters or more" |
| 12 | In the spec but in no criterion: second restore on the same target, broker down, addresses of two servers, map policy and content types. This plan tests them | AC-02 add (h) "a second restore of the same target from another folder", (i) "the broker does not answer" |
| 13 | Spec does not say which buckets are written when settings differ from the names in the manifest | Spec 4.4 step 4: "into `MEDIA_BUCKET` and `TILES_BUCKET` of the settings" |

## 11. Uncertainties

1. No whole disposable system exists yet: seven services, seed and scanner from a built environment were never started this way. Build `test/system` support first.
2. AC-04 (b): whether current `create` and `check` accept databases one migration behind. Build them with a shortened drizzle journal (as `notification-service/test/integration/migration.spec.ts` does) and try early; if `check` fails there, the older set needs another way.
3. Spec 5.6: closing and renaming databases and a full `pg_restore` into a server were not tried.
4. All times and memory figures.

## 12. Counts

- Criteria: 12, each once in the map. Primary layer: **system 6** (AC-01, 04, 05, 06, 07, 08), **integration 5** (AC-02, 03, 09, NFR-01, NFR-02), **acceptance-only 1** (AC-10). Unit parts in AC-01, 02, 03, 04, 06, 07, 08, NFR-01. Contract, API, E2E: 0.
- Acceptance check: **`ui` 6** (AC-01, 02, 03, 04, 09, 10), **`automated` 6** (AC-05, 06, 07, 08, NFR-01, NFR-02).
- E2E browser budget: **0**.
- Size: about 9 unit files, 9 integration files (one in `identity-service`), 2 system files, 5 new and 4 changed support files; about 180 test cases and 4,000 to 5,000 lines, of which the system support is about 1,000.
