# Specification: stage2-facts (slice 11a-1)

Stage 2, first slice: `analytics-service` and the facts about complaints. Base: commit `8d978dc`. Sources: `reviews/reconcile.stage2-facts.md` (G-1 to G-10), `docs/app-core/SLICES.md` "Stage 2" (S2-1 to S2-5), `REQUIREMENTS.md` 8 and 11, both BA reports. Criteria: [acceptance-criteria.md](acceptance-criteria.md). Data: [reference-dataset.md](reference-dataset.md).

## 1. Goal and user value

Controllers and administrators will see statistics of their city (11b on). This slice gives the data for them: every complaint, those from before the installation included, is known to `analytics-service` as IDs, times, state and closing numbers, stays right when messages come twice, late or out of order, and can be built again. A dataset with figures worked out by hand fixes what "right" means before any code calculates them. Submitting and closing never wait for analytics.

## 2. Scope

**In scope:** ANL-07 (facts hold no resident data), ANL-08 (the facts), NFR-06. The new service with its database and queue; an internal history read in `complaint-service`; the time of `complaint.created.v1`; the overdue job every 60 s; `max_connections` and the pool test; environment, scripts, test stacks, documents; the reference dataset.

**Out of scope:**
- Backup, restore and backups made before this slice: slice 11a-2 (`stage2-facts-backup`). **No release between 11a-1 and 11a-2** (D-01). Until then a restore neither empties the facts nor the new queue; `facts:rebuild` repairs facts by hand.
- Any endpoint or screen for statistics, calculation of metrics, permissions, gateway routes, names of districts and departments, city time zones (11b on).
- Threshold, alert, email, export (11d to 11g); help, speed run, speed data and rollback trial (11h).
- A regular comparison with `complaint-service`, an alert on the dead-letter queue or queue length, connection planning for several instances.
- Any change to an event schema or to the public API.

## 3. Decisions

| ID | Source | Decision |
|---|---|---|
| D-01 | G-1 | 11a is cut: 11a-1 service, facts, history, connections, dataset; 11a-2 backup, restore, old backups. Both before 11b, no release between |
| D-02 | S2-2 | Submitted counts for the first unit; closed and rejected for the unit that did it; overdue for the one that has it now |
| D-03 | S2-1 | A threshold is for one unit (department in a district); 11d. Facts keep units |
| D-04 | S2-3 | Periods: calendar month, quarter, year. An unfinished one is compared with the same number of days at the start of the period before |
| D-05 | G-5 | A complaint submitted without a department counts for the first one it gets, in the period of submission. Districts follow S2-2 |
| D-06 | G-2 | "Overdue now" comes from the `overdue` event; job every 60 s, at most 240 s |
| D-07 | G-3, G-4 | After a restore facts are emptied and built again; old backups stay usable (both built in 11a-2) |
| D-08 | G-8 | History is read at every start. "History complete" is stored |
| D-09 | G-8 | A rebuild command; failed messages visible in the log |
| D-10 | G-6, G-7 | "Later reopened" means at any time; recent figures can still grow. Overdue % has the present value only, no comparison |
| D-11 | without a question | Facts hold IDs, times, state and closing numbers only |
| D-12 | without a question | `created_at` counts for "Submitted", not the event time (how: 5.3) |
| D-13 | without a question | Events are applied by `version`, not by arrival |
| D-14 | G-10 | The dataset has events, facts and all seven metrics by hand and is approved with the criteria. Unfinished period: today counts as a day; a shorter earlier period is taken whole |
| D-15 | without a question | The internal history call is never routed by `api-gateway`; it answers only the analytics credential and returns only `complaint.*` events (the last two: technical analysis) |
| D-16 | technical analysis | The queue is bound before the history is read |
| D-17 | G-2, Q-1 | The job never waits longer than 240 s, whatever the setting says (5.6) |
| D-18 | without a question | No length limit for the queue |
| D-19 | G-9 | `max_connections=200`, analytics pool at most 5, a test that adds up all pools plus eight |
| D-20 | S2-4, S2-5 | `analytics-service`; libraries for XLSX and PDF are chosen in 11f and 11g |

## 4. Functional behavior

### 4.1. From events to facts

All eight kinds are applied. An event without a `version` (`created`) stands for version 1. `overdue` repeats the version of the change before it.

| Event | Effect |
|---|---|
| `created` | Submission time (`occurredAt`), first district, state `OPEN` |
| `taken` | State `IN_PROGRESS` |
| `released`, `transferred` | State `OPEN` |
| `rejected` | State `REJECTED`; rejection time (`occurredAt`), unit and district of the event |
| `closed` | State `CLOSED`; closing `resolutionNo` with `slaStartedAt`, `dueAt`, `closedAt`, unit and district of the event |
| `reopened` | State `OPEN`; closing `resolutionNo` marked reopened at `occurredAt` |
| `overdue` | Overdue mark for its version; no change of state |

Rules, all independent of the order of arrival:

1. **State, present unit and district** come from the event with the highest version. A lower one changes neither. `overdue` sets no state; it may set the place, which equals that of its version.
2. **First unit** is the unit of the lowest version that has one. **First district** is that of `created`.
3. **Closings** are kept by complaint and `resolutionNo`. `closed` and `reopened` of one closing may arrive in either order. A closing is complete once `closed` was applied.
4. **Overdue** = state `OPEN` or `IN_PROGRESS` and an `overdue` event whose version is not lower than the version of the last `reopened` (1 if none). So a transfer keeps the mark, a reopening removes it, closing or rejection stops counting it.
5. A repeated event changes nothing.
6. Until `created` has arrived, the submission time and first district are empty; history fills them.

### 4.2. Which facts each metric needs

| Metric | Facts |
|---|---|
| Submitted | `submitted_at`, `city_id`, `first_district_id`, `first_unit_id` |
| Closed | closings: `closed_at`, `unit_id`, `district_id` |
| Rejected, % | rejection time, unit, district; and closed |
| Average resolution time | closings: `sla_started_at`, `closed_at` |
| Closed on time, % | closings: `due_at`, `closed_at` (on time = earlier than `due_at`; not from the `overdue` event, which can be missing) |
| Reopened, % | closings: `reopened_at` |
| Overdue, % | state, `unit_id`, `district_id`, overdue mark |

The department of a unit is not a fact; 11c reads it from `catalog-service`. A unit never changes its department.

### 4.3. History

- At every start the service first makes sure that its queue exists and is bound, then reads the whole history from `complaint-service`, while it also consumes the queue. Nothing published before the binding is missing from the history, and nothing after it is missing from the queue.
- A reading applies events by the rules of 4.1, so it repairs lost messages and changes nothing that is right.
- A failed reading is tried again with growing delays up to 30 s, for as long as it takes. The service stays up.
- "History complete" is stored when a reading has ended with every event applied. It stays set across restarts; only a rebuild clears it. An event of the history that fails its schema is logged with its event ID, the rest is applied, and that reading does not set "complete".
- Only one reading or rebuild runs at a time (a database lock).

### 4.4. Rebuild

`pnpm --filter analytics-service facts:rebuild`, with the service running or not. It first asks `complaint-service` for the first page; without an answer it changes nothing and exits non-zero. Then in one transaction it empties the facts and `processed_event` and clears "complete", reads the whole history, sets "complete" and prints the numbers of complaints and closings. A failure after the emptying leaves "complete" unset and exits non-zero; the next start or run finishes the work. It never touches `complaint-service` data.

### 4.5. Errors and permissions

| Case | Behaviour |
|---|---|
| Message that fails its schema | `analytics.complaints.dlq`, one error line with queue and failed rule, no content |
| Message that fits its schema | Can always be applied, whatever arrived before it: no column or constraint refuses it. So it cannot block the queue (unit test with random parts of the dataset in random order) |
| Database or other temporary failure | Retried, logged each time; never dead-lettered |
| Broker unavailable | Consumer reconnects; history waits until the queue is bound |
| `analytics-service` down or slow | No effect on any request of residents or staff, or on emails; events wait in the queue |
| Permissions | No role gets anything new. Only the analytics credential reads the history (AC-07) |

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `services/analytics-service` (new, port 3008) | NestJS as the other services: `domain/` (rules of 4.1, no framework), store, consumer of `analytics.complaints`, history client, `facts:rebuild`, `db:migrate`, `/health/live`, `/health/ready` |
| `complaint-service` | Access kind `analytics` and `COMPLAINT_ANALYTICS_TOKEN` (the four tokens must differ); the history read; the relay declares `analytics.complaints`; `occurredAt` of `created` = `created_at`; overdue default 60 s, never slower than 240 s (5.6) |
| `packages/contracts` | `ANALYTICS_COMPLAINTS_QUEUE` in `events.ts`; `openapi/internal.yaml`, generated types; comments on "no queue" |
| `packages/service-kit` | Only if needed to know when a queue is declared (the service may declare it itself with `declareQueues`) |
| Environment | `.env.example` (`ANALYTICS_DATABASE_URL`, `ANALYTICS_TEST_DATABASE_URL`, `ANALYTICS_SERVICE_PORT`, `COMPLAINT_ANALYTICS_TOKEN`, `COMPLAINT_OVERDUE_SECONDS=60`), `scripts/ensure-databases.mjs` (`analytics`, `_test`, `_api`), `scripts/env-file.*`, root `db:migrate`, `turbo.json`, `docker-compose.yml` (`max_connections=200`; the container restarts at the next `infra:up`) |
| Test systems | `tests/api` stack (port 4008), `gateway-bypass.spec.ts`, `log-scan.spec.ts`, `complaint-events.spec.ts`; `tests/perf` and `tests/human` start the new service; the backup test stack gets only the new token until 11a-2. The permission matrix stays as it is: it lists public routes, and AC-07 covers the internal one; fixed texts "105" and "100" in `tests/perf` |

No change to `api-gateway`, the applications or `tools/backup/src`. No migration in `complaint-service`.

### 5.2. Queue

`analytics.complaints` with `analytics.complaints.dlq`, made as the other quorum queues (`eventQueue`), bound to all eight `complaint.*` types, declared by the consumer and by the relay of `complaint-service`. Its arguments are final from the first release: a difference would fail the one declaration of the relay and stop complaint emails too. No length limit and no `x-overflow` (D-18). Size by estimate, not measured: about 1 kB per event.

### 5.3. History read and submission time

`GET complaint-service /internal/events/complaints?after={eventId}&limit={1..500}`, header `x-msrp-service-token`, `Cache-Control: no-store`.

200: `{ events: [{ eventId, type, occurredAt, correlationId, data }], next: eventId | null }`, the same envelopes as published, from `outbox` rows of type `complaint.*`, published or not, ordered by `id`. 401 wrong or no credential, 400 invalid query, 503 database unavailable.

- Paging by the primary key needs no migration. The order is random in time, which 4.1 allows. A row added behind the cursor during a reading is in the queue.
- Pages are read one after another, each with a 5 s limit, so the history takes at most one of the 10 connections of `complaint-service` at a time.
- **Submission time (D-12), without a contract change:** `complaint-service` writes `created_at` of the complaint as `occurredAt` of `complaint.created.v1` from now on; for `created` rows the history read returns `created_at` of the complaint instead of the stored time (which differs by milliseconds in old rows). Schemas are unchanged. If both times are seen for one complaint, the earlier one is kept.
- The `outbox` of `complaint-service` is from now on the source of this history: `ARCHITECTURE.md` states that its rows are never deleted.

### 5.4. Data

Database `analytics`. These tables and no other column (AC-NFR-02):

| Table | Columns |
|---|---|
| `complaint_fact` | `complaint_id` (key), `city_id`, `submitted_at?`, `first_district_id?`, `first_unit_id?`, `first_unit_version?`, `state?` (`OPEN`, `IN_PROGRESS`, `CLOSED`, `REJECTED`), `unit_id?`, `district_id`, `state_version`, `place_version`, `reopened_version`, `overdue_version?`, `is_overdue`, `rejected_at?`, `rejected_unit_id?`, `rejected_district_id?` |
| `complaint_closing` | `complaint_id`, `resolution_no` (key together), `sla_started_at?`, `due_at?`, `closed_at`, `unit_id?`, `district_id?`, `reopened_at?` |
| `history_state` | one row: `completed_at?`, `last_read_at?` |
| `processed_event` | `event_id` (key), `processed_at` |

`is_overdue` is the result of rule 4, kept up to date with each event. "State", "Over" and "Version" of the dataset are `state`, `is_overdue` and `state_version`. `processed_event` records event IDs taken from the queue (`ARCHITECTURE.md` 3, rule 5); applying is idempotent by itself, so a reading of the history does not skip events listed there.

`ARCHITECTURE.md` names `threshold_state` and `export_job`: they come with 11d to 11g.

### 5.5. Connections

Pool of `analytics-service`: at most 5, shared by consumer, history and health. Present sum of the others 105 (geo 30, identity 20, notification 20, catalog 15, complaint 10, media 10); with analytics 110; with 8 for a backup 118; limit 200. The test reads the limit from the compose file and fails above it; it also fails if a service opens a pool that it does not count.

### 5.6. Overdue job and the superseded criterion

`COMPLAINT_OVERDUE_SECONDS`: default 60. From 241 to 600 the service starts, uses 240 and logs it once; above 600 it refuses to start, as before (Q-1).

**AC-NFR-01 of `stage1-deadline` (unset gives 300, 600 starts, 601 refused) is superseded in the default value only: unset gives 60.** Its file is not edited. Tests that change: `complaint-service/src/settings.spec.ts`, `scripts/env-file.spec.mjs`, `tests/human/src/settings.spec.ts`. Tests that set 600 to hold the job back still start, with 240; whether that is long enough for them is checked in the build.

The binding test that replaced AC-48 of `stage1-complaints` (`tests/api/src/complaint-events.spec.ts`, `packages/contracts/src/events.spec.ts`) gains the bindings of `analytics.complaints`.

### 5.7. Compatibility, order, rollback

- Upgrade: `pnpm env:start`. A person who only pulls and runs `pnpm dev` gets services that lack settings.
- Any start order works: a missing history read is retried; the consumer declares the queue itself.
- Going back to the old code loses no event: the queue is durable and events wait. `ROLLBACK.md` covers only one named migration, so the way back with the new service is **not tried** until 11h; `ROLLBACK.md` says so.
- An older `complaint-service` with a new `analytics-service`: history stays incomplete (404), live events are applied.

### 5.8. Tests and documents

- Unit: the rules of 4.1 (dataset facts in order, reversed, doubled), settings. Contract: message pacts for the eight events, HTTP pact for the history. Integration: history overlap, interruption, rebuild, dead letter. API: one complaint from submission to fact, read from the database; access; logs. No Storybook story. No CI: the hand-off names what was run.
- Speed data of `tests/perf` are written without events and get no facts (11h). The time to read a large history is measured in the performance pass with about 100,000 complaints and recorded in section 8, together with the read times of `complaint-service` meanwhile, which stay under the limit of NFR-04. No target is set for the reading itself.
- `ARCHITECTURE.md` (diagram: analytics calls complaint; section 3 rule 1, the restore replaces six databases and not yet the analytics one; sections 4, 5, 9, 10), `TESTING.md` 3, `ROLLBACK.md`, `SPEED.md` (connections, OP-20), `BACKUP.md` (the analytics database is not yet in a backup; until 11a-2 a restore needs two more steps: stop `analytics-service` before it, run `facts:rebuild` after it, because the facts may be newer than the restored complaints), `README.md`, `CLAUDE.md` (stage 2 started). The dataset stays in `docs/specs/stage2-facts/`; `TESTING.md` 6 links it.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Reliability (NFR-06) | Submit and close unaffected with analytics stopped and 1,000 events waiting; caught up within 5 minutes of its start | AC-NFR-01 |
| Freshness (ANL-08) | An action is in the facts within 5 minutes | AC-02, AC-08 |
| Privacy (ANL-07) | Only the columns of 5.4; no personal data in facts, logs, messages | AC-NFR-02 |
| Security | History readable by `analytics-service` only | AC-07 |
| Capacity | 118 of 200 connections at most | AC-NFR-03 |

## 7. Open items

**Q-1. Existing `.env` files hold `COMPLAINT_OVERDUE_SECONDS=300`.** `ensure-env` wrote that line and never changes a line, so refusing a value above 240 would stop `complaint-service` after an upgrade. **Proposed, for the human to confirm with the criteria:** a value from 241 to 600 is still accepted, 240 is used and one log line says so; above 600 the service refuses to start, as before. No settings file is changed. This narrows G-2 only in how the limit is applied. Not chosen: `ensure-env` rewrites the line; a person edits it.

## 8. As built

Built on 2026-12-30 as specified. What is worth knowing:

- The single row of `history_state` is ensured by a unique index, not by an extra column.
- The test that the credential of `analytics-service` opens no other route is in `complaint-service/test/integration/service/analytics-history.spec.ts`.
- After a restore the tables have to be made first: `pnpm --filter analytics-service db:migrate`, then `facts:rebuild` (`BACKUP.md`, section 5).
- Measured on battery power with 100,000 complaints and 460,000 events: the history is read in 27.5 s; meanwhile 95% of reads finish within 11 ms and of submissions within 62 ms. 1,000 waiting events take 13 s with the start of the service. PostgreSQL still had its old limit of 100 connections then; 38 were used at most.
- An installation of `8d978dc` with 100,004 complaints was upgraded with `pnpm env:start` alone.

Known issue: section 4.5 says that a wrong message is put aside. A message whose time has the right form but does not exist, such as `2026-13-01T00:00:00Z`, is retried for ever instead and holds up the later ones. `complaint-service` cannot send one.
