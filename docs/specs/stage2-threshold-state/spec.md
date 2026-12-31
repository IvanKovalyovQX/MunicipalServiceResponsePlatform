# Specification: stage2-threshold-state (slice 11e-2)

Stage 2, `analytics-service` notices when a unit goes above its overdue threshold or is normal again, remembers it and publishes one event. Base: commit `3b973ee`. Sources: `reviews/reconcile.stage2-threshold-state.md` (D-1 to D-14; it wins over both analyses), `reviews/ba-business.stage2-threshold-state.md`, `reviews/ba-technical.stage2-threshold-state.md`, [risk.md](risk.md), [the specification of slice 11e-1](../stage2-overdue-alert/spec.md) (4.2 and 10), the code. Criteria: [acceptance-criteria.md](acceptance-criteria.md).

`AN` is `services/analytics-service`, `BK` is `tools/backup/src`. Statements about the code come from reading it; nothing was run.

**How the decisions were made.** The human said "accept all recommended answers" before the two analyses were finished. D-1 to D-14 are those recommended answers. **The human has not seen them.** They are shown with the approval of the criteria (GATE 2). Three points need a yes by name there:

- **D-11:** after a restore an event can be repeated. The exception in NOT-07 does not name this.
- **D-14:** it replaces two numbers of the locked criterion `stage2-facts` AC-NFR-03 (pool 5 becomes 7, sum 118 becomes 120). The locked file is not edited.
- **O-1:** two new tables replace the list of tables in the locked criterion `stage2-facts` AC-NFR-02. The locked file is not edited.

## 1. Goal and user value

A controller of a city must hear when a unit has too many overdue complaints, without opening the statistics page. This slice does the noticing: the service sees that a unit went above its threshold, remembers it, and publishes one event. Slice 11e-3 turns the event into an email. So a controller gets one email for each time a unit goes above, not one for each check.

## 2. Scope

**In scope:** a check on a timer in `analytics-service`; the stored state; the event `threshold.exceeded.v1`; its outbox and relay; one optional setting; a larger connection pool; the effect on restore, repair and backup in `tools/backup`; documents. Code: `AN`, `packages/contracts`, `BK`, `tests/api` (stack and tests), `scripts/connections.spec.mjs`, `.env.example`.

**Out of scope:** email, queue, consumer and pact of the event (11e-3, with API-21); an event for "normal again"; a margin, waiting time or daily limit; a history of alerts; a mark on the page; a route, permission or screen; help texts; clean-up of the outbox; a new dependency, service, credential or broker right; `packages/service-kit`; `catalog-service`; `notification-service`.

**Release:** 11d, 11e-1, 11e-2 and 11e-3 are released together. 11e-2 must not be installed alone.

## 3. Decisions

All are adopted from the recommendations of the analyses. See the note above.

| ID | Decision |
|---|---|
| D-01 (D-1) | A timer only: a check every 60 s, an optional setting (tests use a shorter one, not 1 s). A change is noticed within about 2 minutes after the facts or a threshold changed, while `catalog-service` answers |
| D-02 (D-2) | A unit that is already above at its first judgement, also at installation, gives one event for each unit. Grouping of emails is for 11e-3 |
| D-03 (D-3) | Each return above is a new event. No margin, no waiting time, no daily limit |
| D-04 (D-4) | A changed threshold counts like a changed share: it can start and end an alert |
| D-05 (D-5) | Not judged, state kept, no event: `PREPARING` (rebuild and restore included), late or unknown update time, no known structure, unit not in the structure. Judged: `INCOMPLETE`, and the last known thresholds while the catalog does not answer |
| D-06 (D-6) | Cities with active complaints in the facts, or with a unit remembered as above; also a switched-off city, a hidden district, a deleted department. No new source of cities |
| D-07 (D-7) | `catalog-service` is asked at each check, into the memory that the page uses; the last known structure is kept |
| D-08 (D-8) | One advisory lock of its own; counts, state and outbox row in one transaction. Left over and accepted: two instances that know different thresholds for a short time |
| D-09 (D-9) | `threshold.exceeded.v1`, one for each unit: `cityId`, `districtId`, `departmentId`, `unitId`, `active`, `overdue`, `thresholdPercent`. No name, person, complaint or text. No event for "normal again" |
| D-10 (D-10) | `threshold_state`: `unit_id`, `city_id`, `is_exceeded`, `changed_at`. It replaces the planned columns. An index on active facts if the check needs it |
| D-11 (D-11) | The state is kept at restart, rebuild and restore. After a restore the event is treated as an email: rows of the last 24 hours are sent again with the same `eventId`, older waiting ones never. A backup from before this slice, and the repair of `BACKUP.md`, make every unit above be reported once more; `BACKUP.md` says so |
| D-12 (D-12) | A log line for each change and each failed check, with IDs and counts only. Nothing on the page |
| D-13 (D-13) | No queue in this slice, as for `staff.blocked.v1`. 11e-3 adds its queue, which `analytics-service` declares too |
| D-14 (D-14) | Connection pool of `analytics-service` from 5 to 7, the sum of `scripts/connections.spec.mjs` from 118 to 120 of 200. This replaces two numbers of the locked criterion `stage2-facts` AC-NFR-03 |

From the reconciliation, agreed by both analyses: the rule of 11e-1 is reused and gets a third result, "not judged"; `OutboxRelay` of `packages/service-kit` is used and `analytics-service` gets its own small `outbox.ts`; there is no `notified_at`.

## 4. Functional behavior

No user sees or starts anything new. No role or permission changes. The statistics page and its answer do not change: the page always calculates, and the stored state only decides about events.

### 4.1. Judging a unit

The counts, "above" and "normal" are those of 11e-1 spec 4.2: `active` is the open complaints and those in progress of the unit, `overdue` those of them past their deadline; above is `overdue * 100 > threshold * active`; equal is not above. A unit has one of three results.

| Result | When |
|---|---|
| **Above** | The unit, its district and its department are in the structure, and the share is above its threshold |
| **Normal** | The unit, its district and its department are in the structure, and the share is not above. Also with no active complaint, also when no count row exists for the unit |
| **Not judged** | Any case of 4.3 |

"Not judged" is never read as "normal". Counts of one unit with several districts of complaints are added up by unit. Complaints without a department count for no unit.

### 4.2. Transitions

The remembered state of a unit is **reported** (`is_exceeded` true) or **not reported** (false, or no row).

| Remembered | Result | New state | `changed_at` | Event | Log line |
|---|---|---|---|---|---|
| no row | above | row, true | time of the check | one | "above" |
| false | above | true | time of the check | one, new `eventId` | "above" |
| true | above | unchanged, also with other counts or another threshold | unchanged | none | none |
| true | normal | false | time of the check | none | "no longer above" |
| false | normal | unchanged | unchanged | none | none |
| no row | normal | no row is made | - | none | none |
| any | not judged | unchanged | unchanged | none | none |

### 4.3. Unknown data

| Case | Judged |
|---|---|
| Statistics are `PREPARING` (no reading of the history has ended since the facts were emptied: installation, `facts:rebuild`, restore, repair) | No unit |
| Update time unknown (after a start, until the queue was seen empty once) | No unit |
| Late: the queue was last seen empty more than 300 s ago. 300 s exactly is not late | No unit |
| `INCOMPLETE` | Yes |
| No structure of the city is known | No unit of this city |
| The unit, its district or its department is not in the structure | Not this unit |
| `catalog-service` does not answer, but a structure is known | Yes, with its thresholds |

No threshold is assumed. A check that judges nothing because of this table writes no log line of its own.

**Remaining limits of D-05.** They are accepted and written down.

- "Not late" only says that the queue of `analytics-service` was empty. It does not say that `complaint-service` has published its own backlog, for example after the broker was down or its relay stopped. Such a check judges old facts.
- A backlog younger than 300 s is judged while it is applied. So is the history that is read again at a start, when it holds events that are not in the queue.
- With `INCOMPLETE`, a refused closing can keep a unit "above" wrongly, and a refused overdue event can make it "normal" wrongly. After the repair the unit gets a second event.
- An event cannot be taken back.

### 4.4. Which cities and units

Each check looks at the cities that have an open complaint or one in progress with a unit, and at the cities with a unit remembered as above. So a city whose last active complaint was closed is still looked at, and its unit becomes normal. A switched-off city, a hidden district and a deleted department are judged like others.

### 4.5. Timing

- A check runs when the service starts, and then 60 s (the setting) after the previous one ended. Checks never overlap in one instance.
- So a change in the facts is found within about 2 minutes while a check takes less than 60 s. The facts themselves can be behind: ANL-08 allows 5 minutes.
- Each check asks `catalog-service` for the structure of each of its cities, whatever the age of the remembered one. A changed threshold is therefore found by the next check, without a restart.
- After a failed question about a city, the next one waits 30 s, as now. The check uses the last known structure meanwhile.
- A unit that goes above and back between two checks is not reported. A unit that is normal and above again between two checks gives no second event.

### 4.6. Restart and outages

| Case | Behaviour |
|---|---|
| Restart or crash | State and event are saved in one transaction. Nothing is judged until the queue was seen empty. A reported unit gives no second event |
| Broker down | The event waits in the outbox. After 300 s without a drained queue nothing is judged |
| `catalog-service` down | 4.3 |
| Database down or a check fails | One log line; the next check runs as usual |
| `analytics-service` down | Complaints are submitted and closed as now (NFR-06) |

A published event can arrive twice with the same `eventId`; a receiver ignores the second one.

### 4.7. Log lines

One line for each saved change, written after the transaction was committed, and one for each failed check. JSON, as the other lines of the service:

```json
{"service":"analytics-service","level":"info","message":"a unit is above its overdue threshold","cityId":"…","unitId":"…","active":4,"overdue":1,"thresholdPercent":20}
{"service":"analytics-service","level":"info","message":"a unit is no longer above its overdue threshold","cityId":"…","unitId":"…","active":3,"overdue":0,"thresholdPercent":20}
{"service":"analytics-service","level":"error","message":"the overdue thresholds could not be checked","error":{}}
```

`error` is `describeError(error)`. A unit without active complaints has `active` 0 and `overdue` 0. No name, complaint, person or text (invariant 8).

## 5. Technical design

### 5.1. Modules

| Where | Change |
|---|---|
| `packages/contracts` | First: the event type and its schema (5.6) |
| `AN/src/domain/alerts.ts` | A pure function judges every unit of a structure: above or normal, with its counts and threshold; units that cannot be judged are left out. It gives units without a count row `0` of `0`. `unitsAbove` keeps its result for the page and uses the same rule. A second pure function compares the results with the remembered state (4.2) |
| `AN/src/application` | A new module for the check and its loop, with a port for its store. `CityStructures` gets a method that always asks (5.4) |
| `AN/src/infrastructure` | The store of the check, `outbox.ts` (copy of the one of `media-service`) |
| `AN/src/start.ts`, `settings.ts` | 5.7, 5.8 |
| `AN/drizzle` | `0001_thresholds.sql` (5.2) |
| `BK` | 5.9 |

`domain/` stays without framework. Time comes from `Clock`. No new dependency, database, credential or broker right.

### 5.2. Data and migration

```sql
CREATE TABLE threshold_state (
  unit_id uuid PRIMARY KEY,
  city_id uuid NOT NULL,
  is_exceeded boolean NOT NULL,
  changed_at timestamptz(3) NOT NULL
);

CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  type text NOT NULL,
  payload jsonb NOT NULL,
  correlation_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL,
  published_at timestamptz
);
CREATE INDEX outbox_unpublished ON outbox (occurred_at) WHERE published_at IS NULL;

CREATE INDEX complaint_fact_active ON complaint_fact (city_id, unit_id, is_overdue)
  WHERE state IN ('OPEN', 'IN_PROGRESS');
```

The migration only adds. The journal `AN/drizzle/meta/_journal.json` gets entry 1 with a `when` above that of entry 0 (`1798660800000`), or drizzle skips it. The need for the last index was not measured; the performance pass checks that the check uses it and that the summary statement does not get worse. Published outbox rows are not removed. `threshold_state` holds no resident, member of staff or text (ANL-07).

### 5.3. The check, its lock and transaction

1. Take `upToDateAt` from `Completeness`. When it is unknown or late, stop.
2. Outside the transaction, read the cities of 4.4 in one statement.
3. Outside the transaction, ask for their structures, all cities at the same time (5.4). No HTTP call happens inside the transaction.
4. Begin a transaction. Take `pg_try_advisory_xact_lock` with a new number, `3` (`1` is writing facts, `2` is reading the history). When it is taken, end without changes.
5. **One statement** reads `history_state.last_read_at` and the counts of all cities, grouped by city and unit. When `last_read_at` is null, end without changes.
6. Read `threshold_state`. Judge the cities of step 3 that have a structure. A city that appeared after step 2 waits for the next check.
7. Save the changed rows and one outbox row for each unit that went above. Commit.
8. Write the log lines.

Step 5 must stay one statement: `facts:rebuild` runs beside the service, and `clear()` empties the facts and `last_read_at` in one transaction. With two statements it could fall between them, and every unit would look normal. `TRUNCATE` is not MVCC-safe in PostgreSQL; this design relies on one statement holding its table locks before its snapshot is taken. `clear()` must not touch `threshold_state` or `outbox`.

The check does not take the writer lock, so it does not hold up the queue. Every error is caught: it never stops the process, the consumer or the loop. The statement time limit of 5 s of the pool holds.

### 5.4. Shared memory of thresholds

`CityStructures` gets a method for the check that asks `catalog-service` also when the remembered structure is younger than 5 minutes (`structureOf`) and however often (`readAgain` is once a minute). It keeps the present rules: one question for a city at a time, so an older answer never replaces a newer one; no question for 30 s after a failure; the last known structure stays after a failure. The page reads the same memory and therefore sees the newest known thresholds. `structureOf` and `readAgain` do not change.

### 5.5. Outbox and relay

The outbox row is written by the transaction of step 7 (invariant 6). `OutboxRelay` of `service-kit` publishes it, with `queues: []` (D-13): the exchange is declared, no queue is. RabbitMQ confirms the message and drops it, and the row is marked as published. 11e-3 adds its queue here.

### 5.6. Event and schema

`EventData` gets:

```ts
'threshold.exceeded.v1': {
  cityId: string; districtId: string; departmentId: string; unitId: string;
  active: number; overdue: number; thresholdPercent: number;
};
```

In `eventDataSchemas`: all seven fields required, no other field; the four IDs as `id`; `active` and `overdue` as `count` (1 or more); `thresholdPercent` an integer from 1 to 99. Envelope: `eventId` a new UUID; `occurredAt` the time of the check by the clock of the service, also in `changed_at`; `correlationId` one new UUID for all events of one check. A later field is an incompatible change. There is no pact: pacts start at the consumer (11e-3).

### 5.7. Setting and pool

`ANALYTICS_THRESHOLD_SECONDS`: optional, the pause between two checks. Absent or empty is 60. Otherwise a whole number from 1 to 86400, as the other `…_SECONDS` settings; with another value the service does not start and says `ANALYTICS_THRESHOLD_SECONDS must be a whole number from 1 to 86400`. `.env.example` gets `ANALYTICS_THRESHOLD_SECONDS=60`. `facts:rebuild` does not read it. The API test stack uses `5`.

`MOST_CONNECTIONS` becomes 7: history reading (2), consumer, relay, check, health and page. Its comment names them. The check holds one connection at a time.

### 5.8. Start and stop

- **Start:** after the port is open, the consumer, the relay and the loop of the check start. None waits for the database, the broker or `complaint-service`.
- **Stop:** the loop ends through the present `AbortSignal`. The stop waits for the running check, the relay, the consumer and the server, and closes the pool only then.

### 5.9. Backup, restore, rebuild, repair

| Where | Change |
|---|---|
| `BK/domain/event-window.ts` | `threshold.exceeded.v1` is `EMAIL` |
| `BK/restore.ts` | After the migrations, `markEvents` also for `analytics` (it calls `requireKnownEvents`). Its numbers join "Events to send again" and "events will not be sent" |
| `BK/domain/databases.ts` | `OWN_TABLES.analytics` also has `public.threshold_state` and `public.outbox`; the comments no longer say that the database holds only what can be built again |
| `BK/adapters/source-databases.ts` | "Not migrated" is told apart from "damaged" (below) |
| `BK/domain/messages.ts` | The new repair text and the new refusal |
| `AN/src/application/restore.ts` | No change: the restore empties the facts and keeps the state |

**Restore.** The state of the backup stays. Nothing is judged until the history was read (`PREPARING`). An event at most 24 hours old is sent again with the same `eventId`; an older waiting one never. A unit that went above after the backup is not remembered, so it gets a new event with a new `eventId`, although an email may have been sent before the loss (D-11). A backup without the state (made before this slice, or with six databases) is migrated to empty tables: every unit above is reported once more.

**`facts:rebuild`.** The state stays. Nothing is judged until the rebuild has ended. A rebuild that fails after the removal leaves `PREPARING`, so nothing is judged until the next successful one or the next start.

**Not migrated is not damaged.** With the new tables in `OWN_TABLES`, `backup:create` after an update and before `db:migrate` would call a healthy database damaged and print the advice to remove it. So the tool refuses in another way when all of these hold: the four earlier tables are there, both new tables are absent, and `drizzle.__drizzle_migrations` has one row. It writes no set, exit 2, and prints only:

`ANALYTICS_DATABASE_URL: the analytics database is not migrated. Do not remove it. Run pnpm --filter analytics-service db:migrate, then run the command again.`

The decision is a pure function in `BK/domain`. Every other case of missing tables stays "damaged", as `stage2-facts-backup` AC-02 says. `backup:verify` uses the same refusal.

**Repair text.** The first line that `backup:create` prints becomes:

`ANALYTICS_DATABASE_URL: the analytics database is missing or damaged, so nothing was saved. Its facts can be built again. The state of the overdue alerts is lost, so every unit above its threshold is reported once more. Repair it, then run pnpm backup:create again:`

The three commands stay.

### 5.10. Compatibility and start order

- `pnpm db:migrate` (part of `pnpm env:start`) before the new `analytics-service`. With the old schema each check fails with a log line; the page works.
- Start order of 11e-1 stays: `catalog-service`, then `analytics-service`, then the portal. No other service changes.
- No API, internal API or permission change. The event is new and nobody is bound to it.
- Older code: it ignores the new tables. Its `backup:restore` refuses a backup of this slice as made by newer code. After going back and forward again, the state is compared at the first check; what happened in between is not reported.
- A development system that ran 11e-2 alone has units remembered as reported whose events were dropped. `TRUNCATE threshold_state` in its `analytics` database makes them be reported again.

### 5.11. Documents that the build updates

**`docs/app-core/ARCHITECTURE.md`**

| Place | New text |
|---|---|
| Rule 1 | Replace "it empties the facts of `analytics-service`, which are built again from the restored complaints;" with "it empties the facts of `analytics-service`, which are built again from the restored complaints, keeps the state of its overdue alerts and marks its events as it marks the others;" |
| `analytics-service` tables | Replace the `threshold_state` line with "- `threshold_state`: unit_id, city_id, is_exceeded, changed_at" and "- `outbox`" |
| New paragraph after "Districts and departments" | "**Overdue alerts.** Every 60 s (`ANALYTICS_THRESHOLD_SECONDS`) the service asks `catalog-service` for the structure of each city that has active complaints or a unit remembered as above, and judges its units. Under an advisory lock of its own, one transaction reads the counts and `history_state` in one statement, saves each changed state in `threshold_state` and, for a unit that went above, puts `threshold.exceeded.v1` into the outbox. Nothing is judged while the figures are `PREPARING` or late, or for a unit that the structure does not show; the stored state then stays. \"Late\" is about the queue of `analytics-service` only: events that `complaint-service` has not published yet are not seen." |
| Event table, row `threshold.exceeded.v1` | "\| `threshold.exceeded.v1` \| none yet; `notification-service` from slice 11e-3 \|" |
| Below the table | "`threshold.exceeded.v1` holds `cityId`, `districtId`, `departmentId`, `unitId`, `active`, `overdue` and `thresholdPercent`. `analytics-service` publishes it once when a unit goes above its threshold; nothing is published when it is normal again." |

**`docs/app-core/BACKUP.md`**

| Place | New text |
|---|---|
| Section 4, the statistics paragraph | "The statistics (database of `analytics-service`) are in the backup. A restore empties the facts, and the service builds them again from the restored complaints when it starts. It keeps the state of the overdue alerts as saved. Backups made before 30 December 2026 have no statistics. They can be checked and restored in the same way. A backup without the state of the overdue alerts, such a one included, makes every unit above its threshold be reported once more." |
| Section 5, "What the restore changes", new point | "Events about units above their threshold that are at most 24 hours old are sent again, with the same ID; older waiting ones are not sent. A unit that went above after the backup can be reported a second time." |
| "Repairing the statistics", replace the sentence "It holds only what can be built again from the complaints." | "Its facts can be built again from the complaints. The state of the overdue alerts cannot: after this repair every unit above its threshold is reported once more. If the command says that the database is not migrated, do not remove it: run `pnpm --filter analytics-service db:migrate`." |
| "Statistics that stay unfinished", end of step 3 | "The rebuild keeps the state of the overdue alerts." |

**Other documents**

| Document | New text |
|---|---|
| Root `README.md`, after the sentences about `pnpm env:start` | "`analytics-service` has a second migration, which `pnpm env:start` runs; run it before the next `pnpm backup:create`. `ANALYTICS_THRESHOLD_SECONDS` is optional (60)." |
| `docs/app-core/TESTING.md`, after the paragraph about the clock of `analytics-service` | "In the API tests `analytics-service` checks the thresholds every 5 s, for the cities of all tests, so a test reads only the events of its own city and waits for them." |
| `docs/app-core/TESTING.md`, the sentence that what the service remembers of a city does not age after the clock is set back | Add: "A city with active complaints is the exception: each check of the thresholds reads its structure again." |
| `docs/app-core/SLICES.md`, row 11e-3, added to its text | "`analytics-service` declares the new queue before its first event" |
| `docs/app-core/SLICES.md`, new paragraph | "11e-2 is not installed alone: until 11e-3 its events are dropped, and a reported unit gets no email until it was normal once. On a development system `TRUNCATE threshold_state` in the `analytics` database makes units be reported again." |

`REQUIREMENTS.md` and the help articles do not change. The sentence of the root `README.md` "no email about them is sent yet" stays true.

**`docs/PROJECT-SPECIFICATION.md`** is updated by `ba-spec-update` after acceptance:

| Place | New text |
|---|---|
| 3.16, "Nothing is stored, and no event or email is sent." | "The page stores nothing. Apart from it, the service remembers which units are above and publishes `threshold.exceeded.v1` once when one goes above; no email is sent yet." |
| Section 7, "hold IDs and fixed codes only" | "hold IDs and fixed codes only; `threshold.exceeded.v1` also holds two counts and a percentage" |
| 10.1, "Missing or damaged statistics database", added | "After this repair every unit above its threshold is reported once more. A database that is only not migrated gets no repair commands but the command `db:migrate`." |
| 10.1, "Not in a backup", after "they are built again" | "the state of the overdue alerts is kept" |

### 5.12. Notes for the build

Tests and numbers that break by design:

| Place | What to do |
|---|---|
| `scripts/connections.spec.mjs` | Pool 5 to 7, sum 118 to 120 |
| `BK/domain/event-window.spec.ts` | It pins the list of email events: add the new type |
| `BK/domain/messages.spec.ts` | It pins the repair text: 5.9 |
| `packages/contracts/src/events.spec.ts` | Add the accepted and refused cases of the new type |
| `AN/test/integration/schema.spec.ts` | Add both tables to its list, so that it does not state something wrong. It is not run (owner's rule), and the hand-off says so |
| `AN/src/settings.spec.ts` | The optional setting; it also pins `MOST_CONNECTIONS`, 5 to 7 |
| `packages/contracts/src/__snapshots__/events.spec.ts.snap` | One new entry |
| `tests/api/src/analytics-breakdown.spec.ts` AC-05 | Send its events after the changes of the catalog: a check would otherwise remember the old names. No assertion changes |
| `tests/api/stack/env.ts`, `prepare.ts` | `ANALYTICS_THRESHOLD_SECONDS: '5'`; a queue of the tests bound to `threshold.exceeded.v1` |

Traps for API tests:

- `analytics-alerts.spec.ts` changes a threshold of city B without moving the clock. The memory can hold the old value until the next check: wait for the new one.
- A check can run between two events of a fixture. Load facts in an order whose middle states give no event, or read only what the test can foresee.
- Facts loaded through the queue are not in the history of `complaint-service`. `facts:rebuild` removes them, and their units then are rightly normal. Test a rebuild with complaints that `complaint-service` holds.
- After the clock jumps forward the data are late until the next look at the queue (up to 15 s).
- "No second event" needs proof that a check ran: cause another crossing afterwards and wait for its event.
- Cities of tests that the catalog does not know give a log line at each check.

## 6. Non-functional requirements

| Area | Target | Criterion |
|---|---|---|
| Reliability (NFR-06) | Complaints are submitted and closed with `analytics-service` down; a failing check stops nothing | AC-09 |
| Correctness | No judgement without facts | AC-04 |
| Performance | With the check running, 95 of 100 summary answers under 500 ms at 100,000 complaints (NFR-04, target of 11c) | AC-NFR-01 |
| Capacity | Pool 7; sum 120 of 200 connections | AC-NFR-02 |
| Privacy (ANL-07, invariant 8) | Event, tables and log lines hold IDs, counts and a percentage only | AC-08 |
| Observability (D-12) | One line for each change and each failed check | AC-07, AC-08 |

## 7. Open items

Each needs a yes or no with the approval.

| ID | Item | Recommendation |
|---|---|---|
| O-1 | The locked criterion `stage2-facts` AC-NFR-02 says that the `analytics` database has only the tables of its spec 5.4. D-10 and invariant 6 need `threshold_state` and `outbox`. Neither analysis names this | Yes: the two tables join the list. The other parts of that criterion stay |
| O-2 | No decision gives the limits of the setting. With a large value the "about 2 minutes" of D-01 does not hold | Keep the convention, 1 to 86400 (5.7) |
| O-3 | The new refusal "not migrated" and the changed repair text (5.9) are not in the decisions. They follow from the risk assessment (R-9) and from D-11 | Yes |
| O-4 | D-11 allows a repeat after a restore. NOT-07 speaks of emails, and this slice sends none | Accept now. 11e-3 proposes the wording of NOT-07 when it sends the email |

**Not verified in this slice.** The owner allows no integration test, browser journey or CI. No criterion depends on these.

| Point | What is shown | What is not verified |
|---|---|---|
| State and event in one transaction | Code review | A crash between them; a failed write of one of them |
| Lock | Unit test with a double | Two instances at the same moment; different thresholds in two instances |
| One statement beside `facts:rebuild` | Code review, API rebuild test | The exact interleaving |
| Relay | The shared relay, API test with a working broker | A broker outage |
| Restore | Unit tests of the treatment and lists | A real restore, the marking in `restore.ts`, the tables of `OWN_TABLES` against a real database, the query behind "not migrated" |
| Migration | API stack on an empty database | A database with data |
| Timing | Unit test with fake timers | The time to notice on a real installation |

## 8. As built

Built as specified, with these additions:

- **No parallel workers.** The pool sets `max_parallel_workers_per_gather=0`. The first full API run failed with PostgreSQL error 53100: a few summaries of 100,000 complaints at the same time used up the shared memory of the container (64 MB), and once the check failed in the same way. The weakness is older than this slice. 95 of 100 answers take 83 to 143 ms without workers and 77 to 109 ms with them.
- `ARCHITECTURE.md` also says that an alert brings its inactive district or department into the lists (left over from 11e-1).
- Section 11 of `BACKUP.md` has a row for the message "not migrated".
- `test/integration/schema.spec.ts` names both tables. It was not run.
