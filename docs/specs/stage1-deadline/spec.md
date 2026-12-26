# Specification: stage1-deadline (slice 7b)

Stage 1, step 7, second delivery: overdue complaints become a priority. Base: commit `ea70fff`. Sources: `reviews/reconcile.stage1-deadline.md` (GATE 1), `docs/app-core/REQUIREMENTS.md`, `ARCHITECTURE.md` section 10, `app.md`, both BA reports, the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`CS` below is `services/complaint-service`. Statements about the code come from reading it; nothing was run.

## 1. Goal and user value

A complaint that is not resolved in 14 days moves to the top of the staff queue by itself and is marked, so that executors, controllers and admins handle late work first. Reaching the deadline never gets in the way of a person who is working on the complaint.

## 2. Scope

**In scope:** SLA-01 to SLA-04, and PRT-02 where the order depends on the priority. `complaint-service`, `packages/contracts` (one event), one display change in `service-portal`.

**Already built, only proved again** (no product change):

| What | Where |
|---|---|
| Deadline = submission + `resolutionHours` of the city, initially 336 (SLA-01) | `CS/src/domain/submit.ts`; catalog setting `resolution_hours` |
| The rule "overdue from the exact moment of the deadline" (`isOverdue`, `markOverdue`) | `CS/src/domain/complaint.ts`, `transitions.ts`. `markOverdue` has a unit test and no production caller |
| Columns `is_priority`, `due_at`; order priority first, then oldest submission; cursor; filter "Priority only" / "Without priority" | `CS/src/infrastructure/postgres-staff-reads.ts`, portal filter panel |
| Mark as icon and word in the list and on the card | `apps/service-portal/src/complaints/facts.tsx` |
| History action `overdue` by `SYSTEM`: "Became a priority" / "Набуло пріоритету" | `packages/contracts/openapi/api.yaml`, portal history, `packages/i18n` |
| Reopening restarts the deadline and removes the priority (SLA-04) | `transitions.ts`, `reopen` |
| Public and resident answers without deadline and priority | the public and own DTOs |

**New:**

1. The job in `complaint-service`.
2. Its save path through the domain, the log and the outbox.
3. The event `complaint.overdue.v1` in `packages/contracts`.
4. An index (migration `0003`).
5. The setting `COMPLAINT_OVERDUE_SECONDS`.
6. `markOverdue` no longer raises `version`.
7. Staff see the deadline with its time, `uk` and `en`, in the list and on the card.

**Out of scope:** deadline or lateness shown to residents; email about an overdue complaint (DF-10); alerts for a stopped job (slice 9); setting or removing the mark by hand; changing the deadline in the admin panel (SLA-05, slice 8b); help about why a complaint is a priority (slice 8c); a consumer of the event (stage 2); the order of the moderation list.

**Release:** 7b completes step 7. Accepting it lifts that condition on release to residents only; open checks of earlier slices and the legal question in `README.md` remain.

## 3. Decisions

All accepted by the human on 2026-12-26.

| ID | Source | Decision |
|---|---|---|
| D-01 | Q-1 (A) | Becoming a priority does not raise `version`; a staff member who had the complaint open does the next action as usual |
| D-02 | Q-2 (A) | A resolved or rejected complaint keeps the mark |
| D-03 | Q-3 (A) | Residents see neither the deadline nor that it has passed |
| D-04 | Q-4 (A) | Staff see the deadline with date and time |
| D-05 | DF-01 | The job runs every 5 minutes. The interval is a setting; the service refuses to start with more than 10 minutes |
| D-06 | DF-02 | At most 100 complaints in one transaction, repeated while more wait. One that fails does not stop the others |
| D-07 | DF-03 | Complaints already overdue when the slice is installed or the service starts are marked by the first run. The history shows when the mark was set |
| D-08 | DF-04 | `complaint.overdue.v1` is published now with IDs, version and the two times, no text or person. Nothing reads it until stage 2 |
| D-09 | DF-05 | Every active complaint counts, also unrouted, unmoderated, in a switched-off city or with a deleted author |
| D-10 | DF-06 | Transfer and return keep deadline and mark. Nobody sets or removes the mark by hand; only reopening removes it, and a new passed deadline sets it again |
| D-11 | DF-07 | Among priority complaints the oldest submission comes first (PRT-02), not the latest one |
| D-12 | DF-08 | A complaint marked while somebody pages through a list can be missed until a refresh, as accepted in 6a |
| D-13 | DF-09 | A failed run is logged as an error, a run that marked something with its count. An alert belongs to slice 9 |
| D-14 | DF-10 | No email about an overdue complaint. The help sentence goes to slice 8c |
| D-15 | DF-11 | Tier Standard |

## 4. Functional behavior

### 4.1. When a complaint becomes a priority

A complaint is marked when all are true at the time of the run: status `OPEN` or `IN_PROGRESS`; `is_priority` false; `now >= due_at`, with `now` from the service's `Clock`. Nothing else is looked at: not the unit, moderation, city, category or author (D-09). The job asks no other service and needs no broker.

Marking changes `is_priority` only. Status, unit, assignee, `sla_started_at`, `due_at`, `version` and `moderation_version` stay. It adds one log entry (action `overdue`, actor `SYSTEM`, from status = to status, time of marking, empty payload) and one event, in the same transaction.

| State | `is_priority` |
|---|---|
| New or reopened | false |
| Active and marked | true |
| Then taken, released, returned, transferred, resolved, rejected | stays true |
| Then reopened | false; true again after the new deadline, with a second log entry and event |

`CLOSED` and `REJECTED` complaints are never marked. A complaint resolved or rejected after its deadline but before the run has no mark, and gets none. Stage 2 counts lateness from `dueAt` and `closedAt`.

SLA-02 holds because the pause between runs is at most 10 minutes (default 5). Between the deadline and the run the card shows a passed time without the mark.

### 4.2. Versions and repeated requests

Because `version` does not change (D-01):

- take, release, return, transfer, reject and close sent with the version read before the mark succeed;
- a repeat of a saved action is still recognised: it is matched by actor, action and `payload.version = sent + 1`. The `overdue` entry has no actor ID and **its payload must have no key `version`**, so it can never match (the missing key is only a second guard), and the answer of the repeat is the same as without the mark;
- reopening and moderation decisions are unaffected;
- the portal's check of an unanswered action, which compares versions, is unaffected;
- a card or list read before the mark shows it after the next read ("Refresh", return to the window, opening it, or after an action).

### 4.3. Locking and races

The job takes **no staff or resident advisory lock**. It locks complaint rows only, with `FOR UPDATE SKIP LOCKED`, so it never waits for a row and cannot be part of a deadlock.

Order inside one batch transaction:

1. Take `now` from the `Clock`.
2. Select and lock up to 100 rows matching 4.1, after the run's cursor, ordered by `(due_at, id)`.
3. For each row: `SAVEPOINT`; let `markOverdue` decide again on the locked row; if it returns a change, save flag, log entry and event; on an error `ROLLBACK TO SAVEPOINT`.
4. Commit.

| Concurrent with | Action holds the row first | Job holds the row first |
|---|---|---|
| Take, release | Job skips; next run marks. Both changes remain | Action waits, reads the marked row, succeeds |
| Return, automatic return (blocked or changed access) | The same | The same; priority is kept |
| Transfer | Job skips; next run marks, and the event names the new unit | Transfer succeeds, priority kept, the event names the unit at marking |
| Reject | After commit the row is no longer active and is not marked | Reject succeeds; the mark stays |
| Close, save step | The same as reject | Close succeeds; the mark stays |
| Close, between its steps (check, record attempt, attach, save) | Each step locks on its own. A step that holds the row makes the job skip it | The job may mark between any two steps. Each later step succeeds; the save reads the marked row and keeps the flag |
| Reopen | A `CLOSED` row is not selected; after reopening `due_at` is in the future | Not possible |
| Moderation decision, file result, subscription | Job skips; next run | They wait, then go on; separate columns |
| Account deletion | Job skips the author's rows; next run marks them | The deletion waits for the batch, then erases. The job reads no author |
| `applyAccess` over several rows | Job skips held rows | It waits for the job's rows; the job waits for none |

Selection is rechecked by PostgreSQL on the newest committed row, and again by the domain.

**Several instances:** each locks other rows. A row is marked once: a marked row no longer matches.

### 4.4. Runs, batches, failures

- A **run** is a sequence of batches. It goes on while a batch returned 100 rows, and ends otherwise. The cursor `(due_at, id)` starts empty in each run, so no row is met twice in one run and the loop always ends, also if 100 or more rows fail.
- A complaint that fails: its own changes are rolled back to the savepoint, an error is logged with its `complaintId`, the others of the batch are committed. The next run tries it again.
- A batch that fails as a whole (database unavailable, lost connection, commit failure): nothing of that batch is saved, earlier batches stay, the run ends with an error log, and the next run starts from the beginning after the interval.
- A repeated run with nothing overdue changes and logs nothing.

Log lines (JSON of `complaint-service`, no other data about the complaint):

| Case | `level`, `message`, fields |
|---|---|
| A run that marked something, also one cut short by a stop or a failed batch | `info`, "complaints became a priority", `count` (total of the run) |
| One complaint failed | `error`, "complaint not marked as overdue", `complaintId`, `error` |
| The run failed | `error`, "marking overdue complaints failed", `error` |

### 4.5. Start and shutdown

- The first run begins when the service has started (with the other background work) and does not delay readiness. It marks everything already overdue (D-07).
- On `SIGTERM` or `SIGINT` the current batch finishes and commits, no further batch starts, the run logs its count, and the pool closes after that.
- A killed process leaves its open batch rolled back. No complaint is ever half marked. The next start marks the rest.
- With a broker outage the marking goes on; events wait in the outbox.

### 4.6. What people see

| Who | Change |
|---|---|
| Executor (own units), controller and portal admin (city), platform admin (all cities): "Complaints" | Overdue active complaints first, then the rest, each group by submission date, oldest first; icon with "Priority" / "Пріоритет"; "Priority only" returns them |
| Portal admin, controller, platform admin: "Unrouted" | The same |
| The same staff: card | Mark, deadline with time, history entry "Became a priority" by "System" |
| Author, subscriber, other resident, guest | Nothing new (D-03). No email |

Permissions do not change. No endpoint is added, so the permission matrix does not change.

### 4.7. Deadline text

In the list and on the card, in every status, date and time are in the city's time zone, 24-hour clock, formatted by the existing `formatTime` of `@msrp/ui/complaints` (`uk-UA`, `en-GB`).

| Language | Text | Example for `2027-01-09T12:20:00Z`, `Europe/Kyiv` |
|---|---|---|
| `uk` | `Термін до {{date}}` | Термін до 9 січня 2027 р. о 14:20 |
| `en` | `Deadline {{date}}` | Deadline 9 January 2027 at 14:20 |

The `i18n` templates (`queue.label.deadline`) stay; only the value changes from `formatDay` to `formatTime`. The deadline is 336 absolute hours, so across a clock change the wall-clock time differs by one hour from the submission time.

## 5. Technical design

### 5.1. Modules

No service, dependency, endpoint or ownership boundary is added. Only `complaint-service` writes the data, and only the domain decides.

| Where | Change |
|---|---|
| `CS/src/domain/transitions.ts` | `markOverdue` keeps `version`. Status is not touched (invariant 2) |
| `CS/src/application/` | The run of 4.4 behind a store port; `change-event.ts` gets the case `overdue` (today it throws `No event for overdue`) |
| `CS/src/infrastructure/` | Batch query and locking; a save of its own: `UPDATE complaint SET is_priority = true WHERE id = $1 AND version = $2 AND NOT is_priority` (exactly one row), `insertLog`, `addEvent`. `updateComplaint` cannot be used: it requires `version = new - 1` |
| `CS/src/infrastructure/background.ts`, `start.ts` | Registers the job with `settings.overdueSeconds`; the run can see that the service is stopping; `buildComplaintService` returns the run so that tests call it |
| `CS/src/settings.ts` | 5.3 |
| `packages/contracts/src/events.ts` | 5.2 |
| `apps/service-portal/src/complaints/facts.tsx` | 4.7 |

The "now" of the query is a parameter from `Clock`, never SQL `now()`.

### 5.2. Event

Type `complaint.overdue.v1`; envelope as for every event: `eventId`, `occurredAt` = time of marking, `correlationId` = a new random UUID for each complaint (there is no request). `data`, closed schema, all required:

| Field | Value |
|---|---|
| `complaintId`, `cityId`, `districtId`, `categoryId` | UUID |
| `unitId` | UUID, or null when unrouted |
| `version` | the present version, equal to that of the previous change |
| `slaStartedAt`, `dueAt` | ISO times in UTC |

No `resolutionNo`, person or text. `dueAt` tells a second overdue period after a reopening from the first. Consumers must use `eventId`, not `version`, to recognise repeats. No queue is bound to it, so the broker drops it after publishing; the row stays in `outbox`. No OpenAPI change: the log action `overdue` is already there. Contract first, with its snapshot.

### 5.3. Setting

`COMPLAINT_OVERDUE_SECONDS`: whole number of seconds between the end of one run and the start of the next. Default 300 (also when empty), minimum 1, maximum 600. Above 600 the service does not start: `COMPLAINT_OVERDUE_SECONDS must be at most 600`. Zero, a negative, a fraction or text is refused by the existing check of times. It is a technical time, not a city setting; an installation without it in `.env` gets the default. Add it to `.env.example` with a comment.

### 5.4. Migration, rollout, rollback

`CS/drizzle/0003_overdue.sql`, addition only, journal `when` later than 1798207200000 (otherwise existing databases skip it):

```sql
CREATE INDEX complaint_overdue ON complaint (due_at, id)
  WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority;
```

The query repeats the condition literally, so that the planner can use the index. No column, no data change; a migration must not set the flag itself (it would bypass domain, log and outbox). The plain `CREATE INDEX` blocks writes to `complaint` while it is built, as in 0001 and 0002.

- **Order:** migrate, then start the new version.
- **Older version beside the index:** its queries do not depend on it and its writes maintain it. It can run beside the new version: versions do not change, its staff actions keep the flag, its reopening clears it, and the new job marks what it created.
- **First run:** all overdue complaints get the mark, a log entry dated at that run and an event. The relay publishes in order of time, so a very large backlog can delay the events that follow it, among them `complaint.closed.v1` and its email, by the time needed to publish the backlog.
- **Rollback:** deploy the previous version; leave the index and the migration record. It already knows the flag and the log action, and its relay publishes any stored event type. Marked complaints keep their mark; new ones are not marked. No data is reverted. Installing the new version again marks what became overdue meanwhile.

### 5.5. Existing tests, stories and scripts that must change

| File | Why |
|---|---|
| `CS/src/domain/transitions.spec.ts`, "SLA-02" | Expects `version: 4` after `markOverdue`; D-01 keeps it at 3 |
| `CS/src/application/change-event.spec.ts` | New case `overdue` |
| `packages/contracts/src/events.spec.ts` and its snapshot | New event type |
| `CS/test/integration/service/staff/upgrade-rows.spec.ts` | Drops a fixed list of indexes and reruns every later migration: without `overdue` in the list, `CREATE INDEX` fails with "already exists" |
| `CS/test/integration/service/moderation/upgrade-rows.spec.ts` | Removes only the **newest** migration record, expecting it to be 0002. With 0003 that reruns 0003 instead: it fails, and the moderation index is not recreated. It must remove the records from 0002 on and drop `complaint_overdue` too |
| `CS/src/settings.spec.ts` | Default and limits; the exact list of defaults |
| `CS/test/integration/harness.ts`, `child.ts` | `Settings` gets `overdueSeconds` |
| `tests/api/stack/env.ts` | `COMPLAINT_OVERDUE_SECONDS: '1'` |
| `scripts/env-file.spec.mjs` | Lists the times of `.env.example` |
| `apps/service-portal/src/complaints/complaints.stories.tsx`, `complaint-card.stories.tsx` | Expect the deadline as a day; now with time |
| `tests/perf/complaint-data.mjs` and `complaint-staff-reads.mjs`, `complaint-moderation-reads.mjs`, `complaint-reads.mjs` | They create active complaints up to 700 days old. The job would mark them during a measurement, and `complaint-staff-reads` would no longer have its planned 500 priority rows. Complaints meant to be without priority need a future `due_at` |

Integration tests that run the service with its regular work and create backdated complaints must be checked, because the job now changes such rows. **API suite:** do not move the clock of `complaint-service` past deadlines there; parallel tests share it and a mark cannot be undone. A test sets `due_at` of its own complaint by SQL and waits for the 1 s job. Deadline boundaries belong to unit and integration tests, which have their own clock and database.

### 5.6. Documents

- `ARCHITECTURE.md`: section 9, the data of `complaint.overdue.v1`; section 10, "now" from the `Clock`, `COMPLAINT_OVERDUE_SECONDS` with default and maximum, batches of 100, failure isolation, the index; where versions are described, that becoming a priority does not raise `version`.
- `TESTING.md`: how API-08 makes its own complaint overdue (5.5), and that the clock is not moved in the shared API stack.
- `.env.example` (5.3).
- Help articles: no change. "Priority ones come first, then the oldest" stays true.
- `SLICES.md` status at acceptance; `PROJECT-SPECIFICATION.md` by `ba-spec-update` after acceptance.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Configuration (SLA-02) | Default 300 s; a value above 600 stops the start | AC-NFR-01 |
| Performance, reliability | 10,000 overdue complaints (a test size, not a requirement) are all marked within 15 minutes of the start; staff actions meanwhile succeed; a stop leaves nothing half done | AC-NFR-02 |
| Privacy (invariant 8) | Event and log lines hold no person or text | AC-03 |
| Observability | Log lines of 4.4 | AC-06 |

Existing targets for staff reads (NFR-04) stay; the performance scripts of 5.5 check them with the new index.

Accepted limits: a stopped job is visible only in the log until slice 9; a row locked at the moment of a run waits for the next one, so with the interval raised to 600 s such a complaint can be marked later than 15 minutes (with the default it cannot, unless it is locked at two runs in a row); paging can miss a freshly marked complaint (D-12).

## 7. Open items

None.

## 8. As built

Accepted by the human on 2026-12-26 after one review round and one acceptance round. Built as specified; no criterion was changed.

- Measured on one laptop with 10,000 overdue among 100,000 complaints: all marked about 11 seconds after the start; the slowest staff action meanwhile took 82 ms; a stop took under 50 ms and left nothing half marked.
- The timer stands still while the computer sleeps, so a mark can come later than 5 minutes on a laptop.
- Open remarks: `reviews/backlog.stage1-deadline.md`. Tests per criterion: `traceability.md`.
