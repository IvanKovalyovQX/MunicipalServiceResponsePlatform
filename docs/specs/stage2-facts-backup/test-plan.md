# Test plan: stage2-facts-backup (slice 11a-2)

Base `8b7106d`. Inputs: `spec.md`, `acceptance-criteria.md` (12), `risk.md`. Layers allowed: unit, contract, API, Storybook, the existing integration and backup system tests. No browser journeys, no CI; everything runs on this Mac. Only the backup integration and system tests prove a restore, so they are part of every gate. Nothing below has been run.

Short paths: `BK` = `tools/backup`, `AS` = `services/analytics-service`, `sys` = `BK/test/system`.

## 1. Layer map

| AC-ID | Behaviour | Layer | Why this layer | Test location (planned) | Set-up | Acceptance check |
|---|---|---|---|---|---|---|
| AC-01 | Seven dumps, `check` proves 7 | integration | Real dumps and a real check container | `BK/test/create.spec.ts`, `check.spec.ts` | `World` with D, facts read into `analytics` | automated |
| AC-02 | Missing or damaged statistics database, printed repair | integration | Needs the tool's output and a server that may lose a database | new `BK/test/repair.spec.ts` | Section 3 | automated + manual once (section 7) |
| AC-03 | Version 2 without `analytics` is damaged | integration (parsing also unit) | The messages and the removed check record need the commands | `BK/test/restore-bad-set.spec.ts`; `BK/src/domain/manifest.spec.ts` | Manifest sealed again with the run's key; dump deleted; snapshot of the target | automated |
| AC-04 | Facts are those of the restored complaints | system | Only real services make F and read the history | new `sys/statistics.spec.ts` | F by public actions; before `create` an extra fact, C1 `REJECTED` v9, both history fields set; `verify`, then `startAll` | automated |
| AC-05 | A set of six restores and becomes a set of seven | system | Needs the old set and a real reading | new `sys/old-set.spec.ts` | Set O (section 2), restore, start, `create`, `check` | automated |
| AC-06 | Old and new sets in one folder | system | Erasure, prune and verify act together | `sys/old-set.spec.ts` | Two sets of O with clocks 45 and 2 days ago; A deleted; set N 1 day ago | automated |
| AC-07 | A running statistics service stops a restore | integration | Each sign is one refusal | `BK/test/restore-refused.spec.ts`; (a) once more with the real process in `sys/statistics.spec.ts` | Listener, consumer, message per queue, open connection, table | automated |
| AC-08 | Interruption leaves no wrong facts marked complete | integration | Gates stop at an exact statement; a held history page | (a), (b): `BK/test/restore-interrupt.spec.ts`; (c): new `BK/test/verify-statistics.spec.ts` | `DatabaseGate`; real analytics child, stand-in holds page 2, `SIGKILL` | automated |
| AC-09 | `Verified` only for compared statistics | integration (rules also unit) | Each case is a state of two databases | `BK/test/verify-statistics.spec.ts`; unit for the comparison, new `BK/src/domain/statistics.spec.ts` | F, facts read by the real service, then one change per case; row snapshot before and after | automated |
| AC-10 | Impossible time holds nothing up | unit + integration (two behaviours) | unit: which values. integration: queue and history treat a refusal right | unit: `AS/src/application/read-history.spec.ts`, `packages/contracts/src/events.spec.ts`; integration: `AS/test/integration/dead-letter.spec.ts`, `history.spec.ts` | Table of 4 bad values in each time field, the 2 good ones; real queue, stand-in row | automated |
| AC-11 | The operator's instruction | acceptance-only | A person follows a text | section 7 | Disposable copy | manual |
| AC-NFR-01 | 8 connections, nothing personal, 100,000 complaints | integration (two behaviours) + measurement | (a) connections and output of the tool; (b) a size run is not a suite test | (a): `BK/test/connections.spec.ts`, `leak.spec.ts`, `verify-statistics.spec.ts`; (b): section 6 | Canaries also in logs of `analytics-service`; repair message and warning included | automated + manual command |

### Parts a test does not prove

| AC | Not proven |
|---|---|
| AC-02 | The automated run does not execute the whole of `pnpm infra:up` (section 3) |
| AC-04, AC-05, AC-06 | The tests start the services with `processes.startAll`, not with `pnpm dev`. Only AC-11 uses `pnpm dev` |
| AC-04 "no step by hand" | Proven only as: the test runs none. The documented steps are AC-11 |
| AC-07 (a)-(e) "changes nothing" | For what `stateOf` compares (objects, databases, rows, folder); queues are counted separately |
| AC-09 AC-05 AC-08 | In the integration files the history comes from a stand-in that serves the outbox rows. The real history read is proven by AC-04 and AC-05 |
| AC-NFR-01 "no new log line" | The logs of this run only, for the values the run knows |

### Supporting tests (spec behaviour, not a second proof)

- Unit: `manifest.spec.ts` (version 2 needs exactly seven, version 1 exactly six, a seventh in version 1 refused), `set-name`, `restore-keys.spec.ts` (mixed folder), `target.spec.ts`, `settings.spec.ts`, `messages.spec.ts` (eight connections, repair text; refused login, full disk, no connection and interruption keep their message), `statistics.spec.ts` (closing time, number, more than 20 IDs, history states).
- `repair.spec.ts`: also "no applied migrations" and a dump of `analytics` that fails (`DockerShim` `fail` rule): exit 1, repair text, no set.
- `AS/test/integration/rebuild.spec.ts`: the export `./restore` empties facts, closings, `processed_event` and both history fields, leaves an extra table, and changes nothing when it fails half way.
- `BK/test/prune.spec.ts`, `restore.spec.ts`: a damaged version 1 set with good ones beside it (no `TypeError`, R-5).
- Contract: unchanged; run because `toComplaintEvent` sits behind both pacts of analytics.

## 2. The version 1 set

A helper `BK/test/support/old-code.ts` with one constant, the full hash of `8b7106d`.

1. `git archive <hash> | tar -x -C <tmpdir>/bktest-old-<hash>`: reads Git only, no worktree, no branch.
2. `pnpm install --frozen-lockfile --prefer-offline` there. Kept and reused by later files of the run; a marker file says it is complete.
3. A script of the present `support/old-tree/make-f.ts` is copied into that tree and run there. It imports **only old code**: the old migrations (six databases), the old `DataD` for people, map and photos, the old domain for the work, and writes the events with the old `addEvent`. So later migrations or helper changes cannot drift into set O.
4. The old tool (`support/launcher.ts` of the old tree) runs `create`, then `check`, with the settings of the run, after `assertOwnTargets`, with `probe.mjs` and the docker shim. `now` gives the ages of AC-06.
5. The test asserts: manifest `version` 1, exactly six databases, `check` passed.

Keys are random per run (`World.backupKey`, `totpKey`); set and tree live in the temporary folder. Nothing is committed: no key, dump or archive.

Stays usable: it needs commit `8b7106d` in the clone (not shallow), the pnpm store or the network, the pinned PostgreSQL image and a Node that still runs that code. A missing commit or a failed install **fails** the test; it is never skipped. When a later slice changes a schema, set O stays old and the present restore migrates it, which is the real upgrade.

For AC-06 the same source databases are then migrated by the present code, A is deleted, and set N is made by the present tool.

## 3. AC-02 without touching `msrp`

`pnpm infra:up` has the project name `msrp` and fixed ports, so it cannot run in full beside the development stack. The test never tries.

- Server: an own `msrp-bktest-*` container. All databases that `ensure-databases.mjs` knows are created first, so the repair creates only `analytics`.
- Tree: an APFS clone of the working tree (`cp -cR`) in the temporary folder, **without** `.env`; its `.env` holds only addresses of this run.
- The three lines are **parsed from the output of `create`** and each is run as it is by `sh -c` in that tree. First assert: exactly three, the container name starts with `msrp-bktest-`, the database is the configured one.
- Own shim on `PATH` (the `DockerShim` of the suite refuses `compose`): `docker exec <own container>` goes to the real docker; `docker compose ... exec -T postgres` becomes `docker exec -i <own container>`; every other docker call that names `msrp` or `compose` fails the test. `pnpm infra:up` runs the real `scripts/ensure-databases.mjs` of the clone; `ensure-env`, `compose up` and the image builds are left out. `pnpm --filter analytics-service db:migrate` is the real pnpm.
- "Change no other database": rows of all other databases and the database list are compared before and after. Cases (a) and (b), a deleted resident in F, and an open connection to `analytics` during `dropdb --force` in (b).

The unreduced `pnpm infra:up` is run once by hand in section 7.

## 4. Shared support and present tests

### Support

| Change | Guard against weakening |
|---|---|
| `services.ts`: `analytics` joins `SERVICES` (after `complaint`); `WITH_ANALYTICS`, `known()`, `portSetting` special case go | `tests/human/src/start.ts`, `tests/perf/speed/system.ts` use `SERVICES`; type check |
| `system.ts`: `withAnalytics` and `analytics()` go; `side()` makes it through `DATABASES` | |
| `scenario.ts`: analytics is migrated by the `MIGRATE` loop | |
| `system-env.ts`: the `NOT_USED` entries `ANALYTICS_DATABASE_URL` and `ANALYTICS_SERVICE_PORT` go | `safety.spec.ts` still requires every setting of `.env.example` |
| `data-d.ts`: **`submit` and `close`** write their events in the transaction of the change, by the service's own `addEvent` (exported through `complaint-service/test-fixture`); add `reopen`, `reject` for F | Rows are never invented by hand where the domain can make them |
| New `support/statistics.ts`: starts the real analytics child with a history stand-in until the reading ends | No facts written by SQL except where a case asks for a wrong one |

`ComplaintFixture` "publishes no event": spec 4.3 names only `submit`. Without the event of `close` a closed complaint reads as `OPEN` and never verifies.

### Expectations that change

| Test | Change | Why |
|---|---|---|
| `create.spec.ts` | "six" and `Databases 6` to 7, six dump files to seven; dumped sizes and times include `analytics` | D-07 |
| `check.spec.ts`, `check-fails.spec.ts` | Proof counts of databases, tables and migrations | D-07 |
| `connections.spec.ts` | 6 open to 7, at most 8; "enough" with 8 free; failing cases 0 and 7 | D-12 |
| `restore.spec.ts` | "every row as saved" adds: facts, closings, `processed_event`, history fields empty | D-06 |
| `restore-interrupt.spec.ts` | (c), (d): four of seven, all seven; names | D-07 |
| `restore-deleted.spec.ts` | `Not finished` before the start gains `the statistics are still being built`; `Verified` lines gain `the statistics agree with <c> complaints` and need a reading (`support/statistics.ts`); `known` migrations include analytics | AC-09 |
| `restore-events.spec.ts`, `restore.spec.ts`, `restore-leak*.spec.ts` | Outbox of D now holds complaint events: counts of `Events to send again` and row lists | New test data |
| `refused.spec.ts`, `restore-bad-set.spec.ts` | Cases over all dumps include `analytics` | D-03 |
| `sys/platform.spec.ts`, `losses.spec.ts`, `test:stack` | `analytics-service` starts with the others; `Verified` lines of 4.3; `losses` stops it where it stops all | D-09 |
| `safety.spec.ts` | Compares seven databases | D-07 |
| `tests/human/src/settings.spec.ts` | Service list gains analytics | |
| `tests/perf` unit tests | Only if the new data shape of section 6 changes a signature | |

Each count is changed to the new exact number, never to `>=` or removed. Any other red test is a finding.

## 5. Deliberate breaks

Made once by hand, seen red, reverted.

| Break | Red in |
|---|---|
| A version 1 set read as damaged (one list of databases for both versions) | AC-05, AC-06 |
| A version 2 set without `analytics` accepted | AC-03 (a), `manifest.spec.ts` |
| Facts not emptied at restore | AC-04 (extra fact, C1 `REJECTED`), `restore.spec.ts` |
| `last_read_at` not reset | AC-04 first `verify` (warning and exit 0 instead of exit 1) |
| `verify` passes before a reading | AC-09 (a), AC-04, AC-08 (c) |
| A state difference not seen | AC-09 (c) state case |
| Closings not compared; a fact without a complaint not counted | AC-09 (c) |
| The analytics queue or its dead-letter queue not checked | AC-07 (b), (c), one test each |
| Port of `analytics-service` not checked | AC-07 (a) |
| 30 February moved to March (`new Date` alone) | AC-10 unit, dead letter |
| Six-digit or fraction-free time refused | AC-10 unit |
| The shared `parseEvent` refuses the time of `citizen.deleted` | `packages/contracts/src/events.spec.ts` |
| A loop left over `DATABASES` for a version 1 set (check, prune, `verifyStored`, lists) | AC-06 |
| Missing `analytics` saved as a partial set | AC-02 |
| `verify` writes | AC-09 row snapshot |

## 6. AC-NFR-01 (b): 100,000 complaints

New program `tests/perf/analytics-backup.mjs`, by hand, on an own `SystemWorld` (never `msrp`), reusing `fillHistory` of `analytics-history-data.mjs`.

- **The data must change shape.** As it is, `fillHistory` writes `READY` file rows with no media and no stored objects, so the Evidence proof of `check` fails. Add a shape option (the default stays): 99,000 complaints "taken, closed, reopened" (`OPEN`, five events, one closing, no file rows), 1,000 `CLOSED` with a real media row and two small objects each. Invented place IDs: no map import.
- Steps: migrate, fill, start `complaint-service` and `analytics-service` until complete; `create`; `check` with `BACKUP_CHECK_MEMORY_MB` **unset**; `restore` to an empty side; start the two services, wait; `verify`.
- Pass: `check` exit 0; `verify` exit 0 `Verified` within 120 s. Recorded: times of `create`, `check`, `restore`, reading, `verify`, dump size, peak memory of the tool, peak connections.
- Expected a few minutes (reading of 460,000 events was 27.5 s in 11a-1); the rest is not measured. Docker has about 8 GB: run it alone.

## 7. AC-11 by hand, and the real repair

As in `docs/specs/stage2-facts/test-plan.md` section 7: `pnpm infra:down` (volumes of `msrp` stay; never remove them), then a worktree of the slice with `COMPOSE_PROJECT_NAME=msrp-recovery` exported in that shell and set in its `.env`.

1. `pnpm env:start`, make F in the applications, `create`, `check`, stop.
2. Before any command confirm with `docker ps` that only `msrp-recovery` runs and that `BACKUP_POSTGRES_CONTAINER=msrp-recovery-postgres-1`.
3. Real repair (AC-02): drop `analytics`, run `create`, then the three printed commands unchanged, then `create`, `check`.
4. The person follows only `BACKUP.md` 5 (including section 6 for the old data, on the volumes of `msrp-recovery`; where the text names `msrp_` volumes, note it and use the copy's). Record date, set, data age, duration, result in section 12.
5. Remove only the `msrp-recovery` project and worktree; `pnpm infra:up` in the main tree.

## 8. Order, affected tests, regression

**During the build** run only what the change touches:

| Change | Run |
|---|---|
| Manifest, databases, settings, messages | `pnpm --filter backup test:unit`, then `create`, `check`, `prune`, `refused`, `restore-bad-set` |
| Restore, emptying | `restore`, `restore-interrupt`, `restore-refused`, `AS` `rebuild.spec.ts` |
| `verify` | `verify-statistics`, `restore-deleted` |
| Time check | unit of `AS` and contracts, `dead-letter`, `history` |
| Shared support | type check of all, `safety`, one system file |

One backup file: `pnpm --filter backup exec vitest run test/<file> --no-file-parallelism --testTimeout=180000 --hookTimeout=600000` (system files also `MEDIA_TOOLS_IMAGE=msrp-media-tools`).

**Regression before the first acceptance round**, with `caffeinate -u -i -s` on mains power:

| Step | Together | Time |
|---|---|---|
| 1 | `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` | not recorded |
| 2 | `pnpm test:contract` beside `pnpm test:storybook` | about 4 min (Storybook) |
| 3 | `pnpm test:integration` (other services, identity, complaint, media, backup integration, backup system, in the order of the script; never two runs) | about 25 min recorded; estimate 35 with the new files and the old-code install |
| 4 | `pnpm test:api`, alone | about 4 min |
| 5 | Section 6, alone | estimate 5 to 10 min |
| 6 | Section 7, alone | a person; not estimated |

Steps 1 to 4 take about 45 to 50 minutes (estimate). Stop `pnpm dev` before steps 3 to 5. No added retries or workers. Not run, to be named in the hand-off: `test:e2e`, `test:webkit`, `test:look`, `test:speed`, CI.

## 9. Gaps, contradictions, things hard to prove

| Item | Effect |
|---|---|
| AC-02 "exactly the three commands" against "never touch `msrp`" | `pnpm infra:up` cannot run whole in a test. Reduced in section 3, whole once in section 7, which needs `pnpm infra:down` of `msrp` (containers removed, volumes kept) |
| Spec 4.3 names `submit` only | `close`, reopen and reject of the test data write no events either (section 4) |
| Risk R-7 and spec 5 expect `size.spec.ts`, `tests/perf` data as it is | `size.spec.ts` is a video test; the size proof is section 6, and the perf data needs the new shape |
| AC-04, AC-05 "only runs `pnpm dev`" | Automated tests start the processes; `pnpm dev` only by hand |
| AC-10 (b) `occurredAt` in the history | Cannot exist: a database column (spec 5). Not tested, as the criterion says |
| AC-09 (d) "N counts every one that the refused event left different" | The test fixes one refused event (closing of C3) and one removed fact (C1): N = 2 |
| O-1, year 0000 | Tested as impossible; awaits the human's confirmation with the criteria |
| R-8, `verify` reading a moving system | No test forces a change between the two reads |
| R-9, restore finished by another version | No test; `BACKUP.md` only |
| Readiness of `complaint-service` and `analytics-service` without the other services (section 6, `support/statistics.ts`) | Assumed, not verified |

## 10. Counts

- Primary layer per AC (12): integration 7 (AC-01, 02, 03, 07, 08, 09, NFR-01), system 3 (AC-04, 05, 06), unit 1 (AC-10), acceptance-only 1 (AC-11). Contract, API, Storybook: none primary.
- Acceptance check: `ui` 0; `automated` 11 (AC-02 and AC-NFR-01 also have a manual command); manual only 1 (AC-11).
- E2E budget: none. No screen, no journey, no Storybook story, nothing for the Playwright agents.
