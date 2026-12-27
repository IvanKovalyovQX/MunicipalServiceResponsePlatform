# Test plan: stage1-backup (slice 9a)

Date: 2026-12-27. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`. Nothing was run while writing this plan.

Two layers only: **unit** (`tools/backup/src/domain/*.spec.ts`, no I/O) and **integration** (`tools/backup/test/*.spec.ts`, real PostgreSQL, storage and Docker, all throwaway). No contract or API tests: no API, event or screen changes. **No browser tests, E2E budget 0.**

## 1. Layer map

The acceptance check `ui` means here: a person sees the result at the command line, so a tester checks it. `automated` means the passing test is the evidence. Rows marked "split" have two behaviours: a pure rule (unit) and its effect (integration).

| AC-ID     | Behaviour                                   | Layer                                             | Why this layer                                                      | Test location                                      | Acceptance check                 |
| --------- | ------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------- |
| AC-01     | A set is made; files are reused             | integration                                       | Real `pg_dump`, storage and file modes                              | `test/create.spec.ts`                              | ui                               |
| AC-02     | A good set passes; the container is correct | integration                                       | Only a real restore proves it                                       | `test/check.spec.ts`                               | ui                               |
| AC-03     | A set that cannot be restored fails         | integration (unit: proof results to lines, split) | The proofs are queries on a restored database                       | `test/check-fails.spec.ts`                         | automated                        |
| AC-04     | Wrong key or altered set is refused         | unit + integration (split)                        | Cryptography and manifest rules are pure; "no container" is not     | `src/domain/*.spec.ts`, `test/refused.spec.ts`     | ui                               |
| AC-05     | Keys and settings are required              | unit + integration (split)                        | Parsing is pure; (d), (f) and "nothing created" need processes      | `domain/settings.spec.ts`, `test/settings.spec.ts` | ui                               |
| AC-06     | An unfit folder is refused; full disk       | unit + integration (split)                        | Folder rules are pure; links, modes and a full disk are not         | `domain/folder.spec.ts`, `test/folder.spec.ts`     | ui                               |
| AC-07     | Interrupted and parallel runs               | integration                                       | Signals, processes and locks                                        | `test/interrupt.spec.ts`                           | ui                               |
| AC-08     | Files change during a backup                | integration                                       | Snapshot against live storage                                       | `test/changes.spec.ts`                             | automated                        |
| AC-09     | Old sets are removed safely                 | unit (rule) + integration (split)                 | The retention rule is a business rule; deleting is file system work | `domain/retention.spec.ts`, `test/prune.spec.ts`   | ui                               |
| AC-10     | The operator's instruction                  | acceptance-only                                   | Only a person can prove that the text is enough                     | `docs/app-core/BACKUP.md`                          | ui                               |
| AC-NFR-01 | Nothing personal or secret leaks            | unit + integration (split)                        | Message building is pure; disk, arguments and `inspect` are not     | `domain/messages.spec.ts`, `test/leak.spec.ts`     | automated (and security pass)    |
| AC-NFR-02 | Large file, memory, connections, duration   | integration                                       | Needs a real process and server                                     | `test/size.spec.ts`, `test/connections.spec.ts`    | automated (and performance pass) |

## 2. Test titles

Titles carry the AC-ID and the requirement ID (`TESTING.md` section 8). Table-driven cases use `test.each`.

### 2.1 Unit (`tools/backup/src/domain/`, `vitest run src`)

| File                | Titles                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `set-name.spec.ts`  | `AC-01 NFR-07: the set name is the UTC time of the first snapshot` (a Kyiv time zone changes nothing); `AC-07 NFR-07: a .partial or foreign name is not a finished set`; `AC-01 NFR-07: snapshots are planned in the order complaint, identity, catalog, geo, media, notification`                                                                                                                                                                                  |
| `header.spec.ts`    | `AC-04 NFR-07: the header holds magic, version, key ID, salt and nonce`; `AC-04: an unknown version or magic is refused`; `AC-04: another key gives "needs <id>, given <id>"`                                                                                                                                                                                                                                                                                       |
| `crypto.spec.ts`    | `AC-04 NFR-07: a stream round trip over several chunks, and an empty file`; `AC-04: one changed bit in header, ciphertext or tag fails`; `AC-04: a cut file or a short tag fails`; `AC-04: a file does not open under the role of another set, database or stored name`; `AC-NFR-01: two files of the same content have different salt, nonce and ciphertext`. The 64 GiB limit is tested with an injected small limit                                              |
| `manifest.spec.ts`  | `AC-04 NFR-07: a manifest of another format version or with a missing field is refused`; `AC-04: a name that leaves the backup folder is refused`; `AC-01: a stored file is reused only with the same name, size, tag, key and checksum` (one case per difference); `AC-08: removed and missing files are kept apart`                                                                                                                                               |
| `retention.spec.ts` | `AC-09 D-4: exactly 30 days is kept, one millisecond more is old`; `AC-09: an old set goes only when a newer one has passed`; `AC-09: the newest passed set stays at any age`; `AC-09: a newer passed set with a damaged file does not count`; `AC-09: a damaged checked.enc does not count`; `AC-09: stored files of kept sets stay`; `AC-09: with an unreadable kept manifest no stored file is deleted`; `AC-09: a set dated in the future removes nothing more` |
| `settings.spec.ts`  | `AC-05 D-6: missing key, 16 bytes, not base64`; `AC-05: BACKUP_KEY in the env file is refused, also when it is in the environment too`; `AC-05: retention 0, 1, 3650, 3651, 1.5, -1, text`; `AC-05: check memory 511 and 512`; `AC-05: the environment wins over the env file`; `AC-05: a message names the setting and never its value`                                                                                                                            |
| `folder.spec.ts`    | `AC-06 NFR-07: facts of a folder to a decision` (inside the repository, contains it, missing and set, missing default per command, not writable, writable by group, by others, not empty without marker)                                                                                                                                                                                                                                                            |
| `messages.spec.ts`  | `AC-NFR-01 NFR-07: a child or library error becomes step, database, code and a table name of the own list`; `AC-NFR-01: stderr, detail and connection strings of the cause are never in the message`; `AC-02 D-3: data older than 24 hours warns and does not fail`; `AC-02: a proof with nothing to check prints NOTHING TO CHECK`; `AC-09: the message counts the old sets kept`                                                                                  |
| `compose.spec.ts`   | `AC-02 P-8: infra/compose names the same PostgreSQL digest as the tool`                                                                                                                                                                                                                                                                                                                                                                                             |

`compose.spec.ts` reads one file outside the package, so the `test:unit` task of `tools/backup` must list `$TURBO_ROOT$/infra/compose/**` in its `inputs`, or turbo would reuse an old result.

### 2.2 Integration (`tools/backup/test/`)

| File                  | Titles (cases of the criterion in brackets)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create.spec.ts`      | `AC-01 NFR-07: a set with six dumps, the files and the map archives, modes 0700 and 0600 under umask 000`; `AC-01: a second run copies only new and changed files`; `AC-01: the dump of geo restores without rows of osm_import.object`; `AC-01: the uploads bucket is never requested`; `AC-01 invariant 1: a complaint closed while the snapshots open stays restorable` (section 4)                                                                                                                        |
| `check.spec.ts`       | `AC-02 NFR-07: every proof passes and checked.enc is written`; `AC-02: the container has no network, no port, tmpfs data, the pinned image, a memory limit, no log`; `AC-02: it is removed with its volumes and another container keeps running`; `AC-02: check works with no database URL and no storage setting`; `AC-02: an empty system prints NOTHING TO CHECK`; `AC-02: SIGTERM during a restore removes the container`; `AC-02: the next check removes a container left by SIGKILL, and only that one` |
| `check-fails.spec.ts` | `AC-03 invariant 1: no evidence row fails Evidence only` (a); `AC-03 invariant 7: a disabled trigger fails Append-only only` (b); `AC-03 D-6: another 2FA key under ID 1 fails 2FA key only and removes the earlier checked.enc` (c)                                                                                                                                                                                                                                                                          |
| `refused.spec.ts`     | `AC-04 NFR-07: refused, set named, no container` (table a to f, and a cut dump)                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `settings.spec.ts`    | `AC-05 D-6: exit 2, nothing created, env file unchanged` (table a to f); `AC-05: the root script passes the exit code through` (a wrong parameter only, so nothing can be opened)                                                                                                                                                                                                                                                                                                                             |
| `folder.spec.ts`      | `AC-06 NFR-07: refused and the tree is unchanged` (a to e, direct and through a link); `AC-06: a disk that fills during the run leaves no finished set`; `AC-06: the default folder is made in a temporary home`                                                                                                                                                                                                                                                                                              |
| `interrupt.spec.ts`   | `AC-07 NFR-07: a second create, check or prune exits 2 and changes nothing`; `AC-07: SIGTERM while copying leaves no set, partial set, lock or pg_dump`; `AC-07: SIGINT and SIGTERM while pg_dump waits for a lock leave no pg_dump`; `AC-07: after SIGKILL check takes the older set and create takes over the lock`                                                                                                                                                                                         |
| `changes.spec.ts`     | `AC-08 NFR-07: a photo removed before its copy is listed as removed and check passes`; `AC-08 invariant 1: a missing evidence object gives exit 1, and check fails Files and Evidence`; `AC-08: a missing map archive is named and check fails Map`                                                                                                                                                                                                                                                           |
| `prune.spec.ts`       | `AC-09 D-4: only the 45-day set goes`; `AC-09: after a newer pass the old sets and unlisted files go, notes.txt stays, the kept set passes`; `AC-09: a link in sets/ or files/ is not followed`; `AC-09: an unreadable kept manifest keeps all stored files, exit 1`                                                                                                                                                                                                                                          |
| `leak.spec.ts`        | `AC-NFR-01 invariant 8: output, arguments, inspect and every written file hold no canary and no secret` (successful run); `AC-NFR-01: a failing pg_dump prints no child output`; `AC-NFR-01: a restore error on a canary row prints no row`; `AC-NFR-01: a failed check leaves no plain data`                                                                                                                                                                                                                 |
| `connections.spec.ts` | `AC-NFR-02 NFR-07: six connections at each dump and seven while pg_dump runs`; `AC-NFR-02: no free connection, and only six free, give exit 1 with a message`                                                                                                                                                                                                                                                                                                                                                 |
| `size.spec.ts`        | `AC-NFR-02 D-3: a 512 MB video stays under 300 MB resident memory in create and check, and both print the duration`                                                                                                                                                                                                                                                                                                                                                                                           |
| `safety.spec.ts`      | `AC-NFR-01: the support code refuses a shared port, host or container name before it starts the tool`; `AC-05: with no settings the tool exits 2`                                                                                                                                                                                                                                                                                                                                                             |

## 3. Test set-up

### 3.1 Support files (`tools/backup/test/support/`)

| File             | Content                                                                                                                                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `containers.ts`  | `docker run` of one PostgreSQL (pinned digest, user `bk_owner`, random password, `-p 127.0.0.1::5432`, data on tmpfs) and one MinIO (compose digest, random port and keys). Names `msrp-bktest-<run>-*`, label of the run. Removed by ID with `-v`                                                   |
| `data-d.ts`      | The six databases and buckets of D                                                                                                                                                                                                                                                                   |
| `run.ts`         | Starts the tool as a child (`node --import tsx --import probe.mjs`) and returns exit code, output, connection targets and peak memory                                                                                                                                                                |
| `probe.mjs`      | Preload in the child: records every `net` connect target; writes `process.resourceUsage().maxRSS` on exit                                                                                                                                                                                            |
| `docker-shim.ts` | A `docker` script first on `PATH`. It records every argument list, can hold or fail one call (for example `pg_dump` of one database) through a named pipe, and refuses `msrp-*-N` containers, `compose` and `prune`                                                                                  |
| `gates.ts`       | Two small gates: an HTTP forwarder that keeps the `Host` header and holds one `GET`, and the TCP gate of section 4. `HttpFaultProxy` of `@msrp/test-kit` replaces `Host`, so S3 signatures would fail through it; reuse only its `Gate` class (export it). `TcpProxy` cannot hold one chosen request |
| `small-disk.ts`  | A file system of 32 MB: a disk image attached with `hdiutil` on macOS, `sudo mount -t tmpfs` on Linux. Never a Docker volume. If it cannot be made, the test fails; it is not skipped                                                                                                                |
| `needles.ts`     | Searches output, argument records, `inspect` text and files for all canaries and secrets                                                                                                                                                                                                             |

`run.ts` builds the environment from nothing: `PATH`, a temporary `HOME` and `TMPDIR`, `DOCKER_HOST` read from the current Docker context, and every setting of spec 4.2 set explicitly.

### 3.2 Needed from the developer (no test switches in product code)

1. `src/cli.ts` is a thin start of one function that takes arguments, environment, **the path of the env file** and a `Clock`. Tests call it from their own small launcher with a temporary env file. Without this, AC-05 (c) and (d) would need a change of the repository `.env`, which no test may make.
2. The tool starts `docker` by name from `PATH`.
3. All times, including the set name and snapshot times in the manifest, come from `Clock`.
4. The package and root scripts must let `SIGINT`, `SIGTERM` and the exit code through (`node --import tsx`, not a wrapper that drops them).
5. The storage endpoint comes only from settings.

### 3.3 Test data D

- One server, six databases, each migrated with the existing exports: `migrateComplaintDatabase` and the matching functions of `identity-`, `catalog-`, `geo-`, `media-` and `notification-service` under `./migrate`. These services become `devDependencies` of `tools/backup`.
- Staff: an SQL insert with `TotpCipher` (the new export of `identity-service`) under K1, key ID `1`, plus one `staff_audit_log` row.
- Complaints: initial rows as in the complaint domain (`toColumns`, `insertLog`). Take and close go through `ComplaintFixture` of `complaint-service/test-fixture`, with a media stand-in of two routes (`/internal/media/query` and `/attachments`) that writes to the `media` database. So the domain model decides the status (invariant 2).
- Media rows: the column set of `Harness.seed` in `media-service`, written directly. The harness itself is not reused: it needs RabbitMQ. Photo objects are random bytes, so the first 1,000 bytes are unique.
- Geo: city, district, objects, `osm_import.object` rows and one `map_release`; archive keys from `geo-service/tiles` (`cityTilesKey`, `districtTilesKey`). Catalog and notification get at least one row each, and `catalog_audit_log` one row.
- Canaries as in the criteria, plus random database and storage passwords, B1 and K1.
- D is built once per file into template databases; each case that changes data clones them (`CREATE DATABASE ... TEMPLATE`) and uses its own buckets and backup folder. Altered-set cases copy one good folder.

### 3.4 How the shared containers are kept out, and proof

Never used: `infra/compose`, `pnpm infra:up` or `down`, `.env`, `--env-file`, any `docker ... prune`. The danger is a missing setting that falls back to `.env` or to `msrp-postgres-1`.

1. The env file of every run is a temporary one (3.2), and the environment starts empty.
2. Before each start, `run.ts` refuses a host other than `127.0.0.1`, the ports 5432 and 9000, and a container name without `msrp-bktest-`. `safety.spec.ts` proves that it refuses.
3. After each run the test asserts that every recorded connection target is a port of its own containers or its gate.
4. The shim refuses and records shared container names; each file asserts that the record is empty.
5. The CI job has no `.env` and no `infra:up`, so a fallback cannot succeed there.

## 4. Hard cases without sleeps

Waiting is always on a condition with a timeout (a gate, a pipe, `expect.poll`), as `TESTING.md` section 4 says.

| Case                                     | How                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interruption while copying               | The HTTP gate holds the `GET` of one known key; when it arrives, send the signal                                                                                                                                                                                                                                                                                                                              |
| SIGKILL                                  | The same hold, then `SIGKILL` to the tool's own process. Make one finished set before it                                                                                                                                                                                                                                                                                                                      |
| `pg_dump` waits for a lock               | Shim holds the first dump (rows are already counted). The test sends `LOCK TABLE ... IN ACCESS EXCLUSIVE MODE`, which queues behind the snapshot transaction; wait until `pg_locks` shows it. Release the shim: `pg_dump` queues behind the lock request. Wait until `pg_stat_activity` shows `pg_dump` with a lock wait, then signal. After exit, expect no `pg_dump` there                                  |
| Seven connections                        | At each held dump, count the backends of the tool in `pg_stat_activity` (6). During the lock wait, 7                                                                                                                                                                                                                                                                                                          |
| No free connections                      | Own server with a small `max_connections` and no reserved slots. The test takes connections until the server refuses, then releases 0 or 6                                                                                                                                                                                                                                                                    |
| Close during the snapshots (invariant 1) | The `complaint` database URL goes through a small TCP gate of the test that holds the first message with `REPEATABLE READ` (local connections are not encrypted). While it is held, close a complaint with a new evidence file, then release. With the right order no snapshot exists yet and `check` passes. With `media` before `complaint`, the media snapshot is already taken and `check` fails Evidence |
| File removed after the snapshot          | Shim holds the `notification` dump. Mark the photo removed as `media-service` does and delete its objects, then release                                                                                                                                                                                                                                                                                       |
| Full disk                                | `BACKUP_DIR` is a subfolder of the small disk; one `READY` object of 40 MB cannot fit                                                                                                                                                                                                                                                                                                                         |
| Restore error with a canary              | Before the backup, add `CHECK (bk_ok(description))` with a function that returns true, then replace the function so that it returns false. The dump succeeds; `COPY` into the restored table fails with the row in the error. The test first restores once by hand and asserts that the raw error holds the canary                                                                                            |
| Failing `pg_dump`                        | Shim writes canary text to stderr and exits 1                                                                                                                                                                                                                                                                                                                                                                 |
| Ages of sets                             | The launcher gives each `create` its own `Clock`, then `prune` a later one. No file times are changed                                                                                                                                                                                                                                                                                                         |
| 512 MB and memory                        | One video streamed from a generated temporary file into the test's MinIO (its data on a volume removed with `-v`, not tmpfs). `probe.mjs` reports peak resident memory of the tool's process                                                                                                                                                                                                                  |
| Plain data on disk                       | Scan at every held point and at the end: `TMPDIR` is empty; every file in `BACKUP_DIR` except marker and lock starts with the tool's magic; none starts with `PGDMP`; no needle. A compressed plain dump would hide the canary text, so the magic check is required                                                                                                                                           |
| Arguments and `inspect`                  | Arguments from the shim record; `docker inspect` of the check container while `pg_restore` is held                                                                                                                                                                                                                                                                                                            |

## 5. Deliberate breaks

Apply one at a time, see the named test fail, undo, and confirm a clean diff. Record the result in the pipeline report.

| #   | Break                                                                  | Test that must fail                                                        |
| --- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | `media` snapshot before `complaint`                                    | `create.spec` close during backup                                          |
| 2   | The file's role is left out of the authenticated data                  | `crypto.spec` role case (only here: AC-04 (e) is also caught by checksums) |
| 3   | The 2FA proof compares the key ID instead of opening secrets           | `check-fails.spec` (c)                                                     |
| 4   | `prune` does not require a newer passed set                            | `retention.spec`, `prune.spec`                                             |
| 5   | A newer passed set counts without rechecking its files                 | `retention.spec` damaged file                                              |
| 6   | `prune` deletes all files of a removed set                             | `prune.spec` kept set passes                                               |
| 7   | With an unreadable kept manifest, stored files are still deleted       | `prune.spec` unreadable manifest                                           |
| 8   | The set is renamed before the copy and manifest are done               | `interrupt.spec` SIGKILL                                                   |
| 9   | On a signal only `docker exec` ends, not `pg_dump`                     | `interrupt.spec` lock wait                                                 |
| 10  | The check container is removed without volumes, or not after a failure | `check.spec`, `leak.spec`                                                  |
| 11  | The dump goes to a temporary file before encryption                    | `leak.spec` held-point scan                                                |
| 12  | Child stderr or `error.detail` is printed                              | `leak.spec` both failure cases                                             |

## 6. Acceptance

The testers do not run the suites of this plan.

### 6.1 Disposable set-up

A support command (`pnpm --filter backup test:stack up <name>`, and `down <name>`) starts PostgreSQL and MinIO with D and writes the settings and keys. Each tester works in an **own copy of the working tree** without the repository `.env`, with the written settings as that copy's `.env` and the keys exported in the shell. So a missing setting cannot reach the shared stack. `BACKUP_POSTGRES_CONTAINER` must be set. The first command of each session is checked against the printed source line before anything else. Remove only own containers, by name.

| Pass        | Names   | Scope                                                                                                                                                                                                                                                                                         | Needs                                                                                                    |
| ----------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Tester A    | `acc-a` | Black box, `BACKUP.md` only: make a key, `create`, `check`, `prune` (AC-10, AC-01, 02, 04 (a, f), 05, 06 (a, b, d), 07 (second run, Ctrl+C), 09 first step). Checks the recorded recovery test in the table                                                                                   | The stack command and the instruction. No source reading                                                 |
| Tester B    | `acc-b` | Charters 1, 2 and 5 of `risk.md` section 6: altered, deleted, swapped sets; Ctrl+C at different moments, then containers, volumes and the folder; `prune` with a copy holding old sets, a note, a link and retention 0. Charter 4 belongs to tester A                                         | Own stack; old sets from the stack command (`--ages 45,40,35,1`); a lock on a table to get a long window |
| Security    | `sec`   | R4 to R9 only, charter 3: `ps -axww` and `docker inspect` during runs, forced failures, leftovers on disk and in volumes, key handling, altered sets, links and odd names                                                                                                                     | Own stack, the same lock to hold a run                                                                   |
| Performance | `perf`  | One run on a realistic data set: the Kyiv map imported into the disposable server (`map:import kyiv`, downloads public OpenStreetMap data), about 5,000 complaints, 3,000 photos, 10 videos of 100 MB, staff with 2FA. Duration, peak memory and disk, connections, size of a set, second run | Own stack and copy. Never a copy of `msrp-*-1` data                                                      |

The recorded run of AC-10 is this performance data set. It must be in `BACKUP.md` before tester A starts, so run the performance pass (or a developer run on the same set) first.

Each pass has its own folder, keys, ports and label, and looks only at containers with its own folder ID or prefix. A whole-machine `docker ps` difference is not used while others run.

### 6.2 Memory

Docker on this computer has 7.75 GiB; the shared stack used about 2.9 GiB when this plan was written, so about 4.8 GiB is free.

- Small set-up: PostgreSQL about 0.4, MinIO 0.3, check container with `BACKUP_CHECK_MEMORY_MB=1024`: about 1.7 GiB at the peak. **At most two** of tester A, tester B, security and the integration run at the same time.
- The integration tests set 1024 and run their files one after another. A set-up of one run is about 1.5 GiB.
- Performance runs **alone**, with `BACKUP_CHECK_MEMORY_MB=2048`, which holds the Kyiv databases (about 400 MB) and fits beside the shared stack. The limit is recorded with the result. If it does not fit, stop and ask the human; an agent changes neither Docker's memory nor the shared stack.
- Check the free space of the Docker disk before the performance pass (about 8 GiB of data). Stop if it is short.

## 7. Regression scope

Changes outside `tools/backup`: one export of `identity-service`, root `package.json` scripts, `pnpm-lock.yaml`, the image digest in `infra/compose`, `ci.yml`, documents.

**Run before the first acceptance round:** `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration:backup`, the deliberate breaks, and `docker compose --env-file .env.example -f infra/compose/docker-compose.yml config` to see the pinned image (a read only command).

**Need not run:** API, contract, Storybook and service integration tests. No service code, schema, API or event changes, and the pinned digest is the image that this computer already runs. If the developer changes the code of `TotpCipher` or `geo-service` `map.ts` instead of only exporting, add the unit and integration tests of that service.

**Note for the human:** the next `pnpm infra:up` will recreate `msrp-postgres-1`, because the image reference changes (the volume stays). Do not run it during acceptance.

The developer must confirm that the digest is the multi-platform one: CI is `amd64`, this computer is `arm64`.

## 8. Run time and parallel runs

Estimate, not measured: unit under 10 s; integration about 10 to 15 minutes in one process, mostly check containers and the 512 MB case. Measure after the first run and record it.

If it is too slow, split by file into three shards, each with its own PostgreSQL and MinIO:

1. `create`, `folder`, `settings`, `safety`, `connections` (no check containers);
2. `check`, `check-fails`, `refused`, `changes`;
3. `interrupt`, `prune`, `leak`, `size`.

Run names, ports, folders and buckets are unique, so shards do not collide. Locally at most two shards at once (6.2).

## 9. Turbo and CI

- `tools/backup/package.json`: `typecheck`, `test:unit` (`vitest run src`), `test:integration` (`vitest run test --no-file-parallelism --testTimeout=180000 --hookTimeout=120000`, **no** `--env-file`).
- `typecheck` and `test:unit` join the existing turbo tasks by themselves. The `checks` job grows by seconds and needs no Docker container.
- The root `test:integration` script and the CI `integration` job select packages by exclusion, so they would pick `backup` up. Add `--filter=!backup` to both, add `test:integration:backup`, and chain it in the root script.
- New CI job `integration-backup`: checkout, install, `pnpm test:integration:backup`. No `infra:up`. Timeout 20 minutes. It pulls only the PostgreSQL and MinIO images. Other jobs keep their time.
- Per D-12 the evidence of this slice is the local run; the CI job is added so that it does not rot later.

## 10. Data and environment needs

Docker; the two pinned images (present on this computer); Node 24.7 or newer; `hdiutil` (macOS) or `sudo mount` (Linux) for the small disk; about 3 GiB of free disk for the tests. No RabbitMQ, Redis, mail stub, scanner, feature flag or account. No real personal data.

## 11. Gaps

- A power cut and a real flush to disk (spec 4.3 "everything flushed to disk") cannot be tested; SIGKILL covers the process only. Review the code for `fsync`.
- AC-10 has no automated check.
- The 64 GiB limit is tested only with an injected limit.

## 12. SPEC-ISSUE

All twelve were applied to `spec.md` and `acceptance-criteria.md` by the orchestrator on 2026-12-27, before the approval. The table keeps what was wrong.

| #   | Problem                                                                                                                                           | Proposed wording                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | AC-NFR-01: "settings of a container (`docker inspect`)" includes the source server, which holds `POSTGRES_PASSWORD` by design                     | "...of the arguments of a process that the tool starts, or of the settings of a container that the tool creates..."                                                    |
| 2   | AC-NFR-01: a plain but compressed dump contains no canary text, so the criterion can pass with plain data on disk                                 | Add: "every file that the tool writes, except its marker and lock, is encrypted; no dump is on disk in plain form at any moment"                                       |
| 3   | Two sets made in the same second have the same name; spec 4.3 does not say what happens                                                           | Spec 4.3: "A run whose name already exists exits 1 and changes nothing"                                                                                                |
| 4   | Interrupting `check`, and removal of its leftover container by the next run (spec 4.3, risk R15, R16), have no criterion                          | AC-07: "When `check` gets `SIGTERM`, it exits 1 and removes its container. After `SIGKILL` the next `check` of this folder removes it and no other container"          |
| 5   | AC-02 "those proofs" does not say which proofs are empty                                                                                          | "...Files, Evidence and 2FA key print `NOTHING TO CHECK`; Map too when no city is published"                                                                           |
| 6   | AC-03 "no `checked.enc` remains" is empty for a new set                                                                                           | AC-03 (c): "a set that had passed with K1 is checked with K2"                                                                                                          |
| 7   | AC-04 (b): a changed byte in the header can give the "another key" message                                                                        | "(b) after one byte of the encrypted part of `manifest.enc` is changed"                                                                                                |
| 8   | AC-04 (f): the value of `--set` for a partial set, and a value with a path, are not defined                                                       | "`--set` takes a name of the form of spec 4.3, with or without `.partial`; anything else exits 2"                                                                      |
| 9   | AC-05 does not name the command of each case                                                                                                      | "(a) to (c) each of the three commands; (e) `prune`; (f) `create`"                                                                                                     |
| 10  | AC-06 (e) says "others", spec 4.3 says "group or others"                                                                                          | "(e) writable by group or others"                                                                                                                                      |
| 11  | `check` with no finished set has no result                                                                                                        | Spec 4.5: "With no finished set, `check` exits 2 and says so"                                                                                                          |
| 12  | Age warning (D-3), a missing map archive and `prune` with an unreadable manifest are in the spec but in no criterion. This plan tests them anyway | AC-02: "data older than 24 hours prints a warning"; AC-08: "a missing archive of the live release behaves as the missing evidence object"; AC-09: add spec 4.6, rule 4 |

## 13. Counts

- Criteria: 12. Primary layer: integration 11 (six of them also with unit rules: AC-03, 04, 05, 06, 09, NFR-01), acceptance-only 1 (AC-10). Contract, API, E2E: 0.
- Acceptance check: `ui` 8 (AC-01, 02, 04, 05, 06, 07, 09, 10), `automated` 4 (AC-03, 08, NFR-01, NFR-02).
- E2E budget: **0**.
