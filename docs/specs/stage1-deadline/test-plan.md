# Test plan: stage1-deadline (slice 7b)

Base: commit `ea70fff`. Inputs: `spec.md`, `acceptance-criteria.md`, `risk.md`, `docs/app-core/TESTING.md`, the code and the existing tests. Nothing was run for this plan; statements about the code come from reading it.

Short names: CS = `services/complaint-service`, IT = `CS/test/integration`, API = `tests/api/src`, SP = `apps/service-portal/src/complaints`.

## 1. Layer map

The layer after the ID is the one of the criterion (used in the counts); a letter marks a part that needs its own layer. "Integration" covers the service with its real database and, for the display, the Storybook component tests.

| AC-ID, layer | Parts: behaviour, layer, file and arrangement | Why this layer | Acceptance check |
|---|---|---|---|
| AC-01, integration | a: boundary (1 s before, at, after), active statuses only, version kept, empty payload; unit, `CS/src/domain/transitions.spec.ts` "SLA-02", fixed clock. b: the criterion's data: `TestClock` at `2026-12-26T12:20:00Z`, run at `12:19:59Z` and `12:20:00Z`; then unrouted, unmoderated, city off and synchronised, deleted author, `CLOSED`, `REJECTED`; `h.trace` before and after; IT `service/overdue/job.spec.ts`, `instance()` and the returned run | The rule is pure; who is selected is SQL over stored rows | `ui` |
| AC-02, integration | a: rows of the 7a schema (drop `complaint_overdue` and its migration record), W1 due 3 days ago, W2 later; migrate; `running({ overdueSeconds: 1 })`; then W3 with `resolutionHours` 0; `expect.poll` for both marks, W2 unmarked, history time of the run, W1 and W3 first in the list; IT `service/overdue/upgrade-rows.spec.ts`. b: old and new side by side; acceptance-only, 7.3. API-08 (row AC-07) proves the same "nobody acts" wiring through `main` | Only a started service shows that the job is registered; no layer can run two versions | `ui` |
| AC-03, integration | a: `data` of the event; unit, `CS/src/application/change-event.spec.ts`. b: closed schema and snapshot; contract, `packages/contracts/src/events.spec.ts`. c: two instances on one database, A stopped inside its batch by the gate (2.2), B runs, release, each runs twice: one flag, entry, event; `data` equal to the list, `unitId`, `version` 1; published once by `outboxStore(...).publishBatch`; captured log lines and event hold neither `MARKER-4471` nor R1's ID; IT `service/overdue/races.spec.ts` | Events and log lines are not on any screen; two instances need one database | `automated` |
| AC-04, integration | a: unchanged version; unit, part a of AC-01. b: versions read before the run; then take, close, release, transfer, reject each answer 200 and keep the flag; the take repeated with the same version answers 200 and adds no row; action first (row held by the gate on the job side) and job first (`h.hold`); `HttpFaultProxy.holdAnswer('/internal/media/attachments')`, run the job, release, closing 200, `CLOSED` and marked; IT `service/overdue/races.spec.ts` | Version check, repeat detection and locks live in the database | `ui` |
| AC-05, integration | a: `h.hold(A)`: the run returns while A is held, B marked, A not; release, run, A once. b: marked C transferred, one returned by PA-A, one returned by an access event (blocked): flag and `due_at` kept, one `overdue` entry. c: gate the job, send the account deletion of R1, `waiting(2)`, release: deletion succeeds, each complaint marked once after the next run. Also: a held row of a moderation decision and a file result are not lost. IT `service/overdue/races.spec.ts` | Locking cannot be seen by a user | `automated` |
| AC-06, integration | a: loop rules with a fake store port: go on after 100, stop after a short batch, cursor moves past failures (also 100 or more failures: the run ends), failed batch logs error and count, stop requested means no further batch; unit, `CS/src/application/mark-overdue.spec.ts` (new). b: 250 seeded, trigger refuses the log entry of the earliest `due_at`: 249 marked, faulty one unchanged, both log lines with their fields; trigger dropped: 1; third run silent; at most 100 per transaction (2.2); IT `service/overdue/failures.spec.ts` | Savepoints and transactions need PostgreSQL; loop edges are cheaper without it | `automated` |
| AC-07, integration | a: the criterion's six complaints (catalog stand-in `resolutionHours` 336, 48, 24; clock + 3 days; run): order per role, "Unrouted", "Priority only"; IT `service/overdue/order.spec.ts`. Paging and cursor stay in `staff/list-order.spec.ts`. b: **API-08** `SLA-02 PRT-02`, API `complaint-overdue.spec.ts` (new): own complaints A then B in one unit, `UPDATE complaint SET due_at = now() - interval '1 second'` on B only, `expect.poll` for the mark, B before A in EX1's list read to its end, history "overdue" by `SYSTEM`, one `complaint.overdue.v1` | Order and scope are one query; API-08 is required by TESTING.md and proves the real stack | `ui` |
| AC-08, integration | a: exact strings `Термін до 9 січня 2027 р. о 14:20` and `Deadline 9 January 2027 at 14:20`; unit, `packages/ui/src/complaints/dates.spec.ts` (new case). b: list and card show the time (`moment()` of `SP/story-kit.tsx`), mark with icon, history entry, resolved card keeps the mark; Storybook, `SP/complaints.stories.tsx`, `complaint-card.stories.tsx`. c: a resolved complaint keeps the flag: part b of AC-05 file, one assertion after `close` | Formatting is pure; layout and words are component behaviour | `ui` |
| AC-09, api | After the mark in API `complaint-overdue.spec.ts`: guest public page and object history, R1's own page and list, R2's followed list and page hold no `dueAt` or `isPriority` (text check as in `moderation-public-answers.spec.ts`, plus OpenAPI schema); the subjects in R1's and R2's mailboxes are the same before and after | Privacy of the real answers through the gateway | `ui` |
| AC-10, integration | a: `reopen` clears the mark and restarts; unit, existing `transitions.spec.ts` "SLA-04". b: mark P, resolve, reopen at `2027-01-20T10:00:00Z`: no mark, `dueAt` `2027-02-03T10:00:00Z`, P before Q in the non-priority group; run at that moment + 1 s: second entry and event with the new `dueAt`; IT `service/overdue/reopen.spec.ts` | Two runs across stored state and a controlled clock | `ui` |
| AC-NFR-01, unit | `CS/src/settings.spec.ts`: unset and empty give 300; 600 passes; 601 throws `COMPLAINT_OVERDUE_SECONDS must be at most 600`; 0, -1, 1.5, text throw with the name. That the variable reaches the running job is proven by API-08 (`'1'`) | Parsing at start; `readSettings` calls it | `automated` |
| AC-NFR-02, integration | a: child process, 250 seeded, gate the job in its first batch, `SIGTERM`, release: process exits by itself, exactly 100 marked, each with one entry and event, log `count` 100; start again: all 250 once. The same with `SIGKILL`: nothing marked. A take of an ungated complaint answers 200 during the gate. IT `faults/overdue-stop.spec.ts` (new). b: 10,000 and the 15-minute bound: performance pass 7.4 | A real process and signal; the size is a measurement | `automated` |

## 2. What the tests must contain

### 2.1 Unit and contract
- `events.spec.ts`: add `complaint.overdue.v1` to the accepted list (with `unitId` and with null) and refusals for `resolutionNo`, a person and a text; update the snapshot.
- `change-event.spec.ts`: exact `data` (eight fields, no `resolutionNo`), also after a reopening (`resolutionNo` > 0); `parseEvent` accepts it.
- No message pact: the event has no consumer until stage 2.

### 2.2 Integration support (new file `IT/overdue-support.ts`; `harness.ts` is already large)
- **Seeding:** overdue complaints by `submitComplaint` and `insertComplaint`, without media; the job reads no files.
- **Gate:** the test connection takes `pg_advisory_lock`; a `BEFORE INSERT` trigger on `complaint_log` for action `overdue` takes the same lock. The job then waits inside its batch with rows locked. `waiting(n)` as in `Harness.hold` says when. Release at once: `statement_timeout` is 5 s. No fixed pauses.
- **Transactions:** the same trigger records `pg_current_xact_id()` in a side table (it names the outer transaction also inside a savepoint). Group counts for 250 with one fault: 99, 100, 50.
- **Log:** spy on `console.log` and `console.error`, parse the JSON lines.
- Time only through `TestClock`; the query must take it as a parameter.
- `Settings.overdueSeconds` in `harness.ts`: 600 by default, so that only the run at start happens in other tests; 1 where a test needs repeats. `child.ts` passes `COMPLAINT_OVERDUE_SECONDS`.
- After the upgrade case: `complaint_overdue` is in `pg_indexes`, a second migration changes nothing.

### 2.3 API
`complaint-overdue.spec.ts` holds API-08 and AC-09 with own residents, staff and complaints. Never move the complaint clock (port 4017) and never change `resolution_hours` in this stack. `log-scan.spec.ts` needs no change: the job's lines are in `complaint-service.log`, which is already checked for resident IDs and texts. Permission matrix: no endpoint, no change.

## 3. Existing tests, stories and scripts

### 3.1 Spec 5.5 against the code
All its rows are confirmed. Details and additions:

| File | Change |
|---|---|
| `CS/src/domain/transitions.spec.ts` | `version: 4` becomes 3 |
| `CS/src/settings.spec.ts` | "spec 5.6: the times have the agreed defaults" uses `toEqual`: stub and expect the new time |
| `IT/service/staff/upgrade-rows.spec.ts` | Add `overdue` to the dropped indexes |
| `IT/service/moderation/upgrade-rows.spec.ts` | Delete records with `created_at >= 1798207200000` (0002 and later); drop `complaint_overdue` too |
| `SP/complaints.stories.tsx` (line 62), `complaint-card.stories.tsx` (line 91) | `day(...)` becomes `moment(...)`; the helper exists |
| `scripts/env-file.spec.mjs` | Assert `COMPLAINT_OVERDUE_SECONDS` = `300` |
| `tests/api/stack/env.ts` | `'1'`; the browser suite uses the same stack and gets the job too |
| `tests/perf/complaint-staff-reads.mjs` | Without a change about 45,000 of its active complaints are overdue and would be marked. Set a future `dueAt` on the built objects without priority (keep `createdAt`: filters use it), and a past one on the 500 with priority |
| `tests/perf/complaint-reads.mjs`, `complaint-moderation-reads.mjs` | Set a future `dueAt` on active complaints |

`complaint-emails.mjs` and `complaint-submit.mjs` create only new complaints: no change. No change either in `CS/src/dependencies.spec.ts`, the portal contract tests, the permission matrix, `complaint-events.spec.ts` (the new event stays in its test queue only) or `help.spec.mjs`.

### 3.2 Effect of the job on API and E2E tests
**No existing test is affected.** `tests/api/stack/prepare.ts` empties the databases on every run, the deadline is 336 hours, and no test under `tests/api/src` or `tests/e2e/src` moves the complaint clock, writes `due_at` or changes `resolution_hours`. No staff list assertion depends on the first item, so API-08's marked complaint at the top of a shared unit disturbs nothing.

### 3.3 Integration tests that run the service with its regular work
**None is affected today.** Every `running()` and `child()` test submits with the present time and never sets the clock forward: `service/` `first-start`, `snapshots`, `reads-degraded`, `processing-files`, `account-events`, `media-events`, `notification-recipients`, `broker-outage`, `staff/staff-access`, `staff/staff-access-order`, `moderation/processing`, `moderation/races-files`; `faults/` `deletion-race`, `deletion-staff-actions`, `deletion-reopen`, `deletion-offline`, `crash-before-attach`, `crash-after-attach`, `close-crash`, `close-outages`, `reopen-outages`, `late-attach`, `event-race`. Their SQL backdating touches `submission`, `closing_attempt` and `erased_citizen` only.

`staff/list-order`, `staff/list-filters` and `history` do backdate complaints (20 to 23 December 2026), and pass their deadline in real time from 3 January 2027. They use `instance()`, which runs no job. They must stay so.

## 4. E2E budget

**Zero new UI journeys.** The only screen change is a time added to an existing line, proven by stories and `dates.spec.ts`. The mark, filter and history were built in 6a. That the mark arrives by itself through the gateway is proven by API-08; a browser would add only the same rendering. No journey is handed to the Playwright planner or generator. The existing browser suite is rerun unchanged.

## 5. Regression before acceptance

Once, on the final code: `pnpm lint`, `pnpm typecheck`, `pnpm test:unit` (includes `scripts/*.spec.mjs`), `pnpm test:contract`, `pnpm test:integration`, `pnpm test:api`, `pnpm test:e2e`, `pnpm test:storybook` (service-portal stories run there), `pnpm build`. The broad run is due: persistence, a migration, a shared contract.

During development: `complaint-service` unit and the named integration files, `@msrp/contracts`, `@msrp/ui`.

## 6. Deliberate breaks

Once, after the tests are green: make the change, run the test, see it fail for that reason, revert, check `git diff`, record in the pipeline report.

| # | Break | Must fail |
|---|---|---|
| 1 | SQL `now()` in the batch query instead of the `Clock` value | `overdue/job.spec.ts` (AC-01) |
| 2 | `due_at < now` instead of `<=` in the query | `overdue/job.spec.ts`, run at `12:20:00Z` |
| 3 | `markOverdue` raises `version` again, saved to match | `transitions.spec.ts`; `overdue/races.spec.ts` (AC-04: take answers 409) |
| 4 | `FOR UPDATE` without `SKIP LOCKED` | `overdue/races.spec.ts` (AC-05: the run waits for A) |
| 5 | No `ROLLBACK TO SAVEPOINT`: one transaction for the batch | `overdue/failures.spec.ts` (AC-06) |
| 6 | Cursor not advanced within a run | `mark-overdue.spec.ts` (AC-06, 100 or more failures) |
| 7 | Job not registered in `startComplaintService` | `overdue/upgrade-rows.spec.ts` (AC-02); API-08 |
| 8 | A stop does not end the run after the current batch | `faults/overdue-stop.spec.ts` (AC-NFR-02) |
| 9 | Deadline still formatted with `formatDay` | the two stories (AC-08) |

## 7. Acceptance, specialist passes, upgrade

### 7.1 A tester's overdue complaint by hand
**`resolution_hours` = 0 works, by reading the code:** `setting.value` allows 0 (`CHECK (value >= 0)`); `catalog-service` reads the settings from its database on every `submission-rules` request and treats only an absent key as missing; there is no cache in either service; `complaint-service` asks for the rules on every submission and reopening and does not validate the number; `addHours(now, 0)` is `now`; `due_at` has no constraint against `sla_started_at`; `isOverdue` includes equality. Initial settings are written once per city, so the synchronisation does not put 336 back. Not run.

```
docker exec -it msrp-postgres-1 psql -U "$POSTGRES_USER" -d <catalog database of the stack>
UPDATE setting SET value = 0 WHERE city_id = '<city A>' AND key = 'resolution_hours';
-- submit, then:
UPDATE setting SET value = 336 WHERE city_id = '<city A>' AND key = 'resolution_hours';
```

Timing of the job, needed because a run cannot be called by hand:
- **Mark soon:** `COMPLAINT_OVERDUE_SECONDS=10`.
- **Keep unmarked while preparing (AC-04, AC-05, AC-10):** `600`, then restart `complaint-service` when the run is wanted: it runs at start.
- **With the test clock** (`pnpm --filter complaint-service start:test`): a restart puts the clock back to real time, so use interval 10 and do not restart. The clock keeps running: set `12:20:00Z` and submit within the minute (AC-08, AC-10).

### 7.2 Testers
Two disposable local stacks, one per tester, each with its own databases (`*_acc_a`, `*_acc_b`), broker space, buckets and ports. Credentials from environment variables. Before the first run of a criterion that reads events, bind an own queue to `msrp.events` with `complaint.overdue.v1`: nothing else keeps it.

| Tester | `ui` criteria | Charters |
|---|---|---|
| `tester-a` | AC-01, AC-02, AC-04, AC-08, AC-10 | `risk.md` 6: 1 (card work while deadlines pass, two sessions, large closing), 2 (transfer, automatic return, closing, reopening, second deadline), 4 (`uk` and `en`, 360 px, another browser time zone, deadlines near midnight and the clock change of 28 March 2027) |
| `tester-b` | AC-07, AC-09 | 3 (restart and upgrade with several hundred overdue complaints of every kind while staff work), 5 (paging and "Priority only" in each staff role while the job marks) |

### 7.3 AC-02: old and new side by side
1. A second worktree at `ea70fff` with its own `.env`, empty volumes or own database names. Start its `complaint-service` with `start:test`; set the clock 17 days back, submit W1; reset the clock, submit W2. Stop it.
2. In the new tree: `pnpm infra:up` (adds the missing setting), `pnpm db:migrate` with the old version still able to start.
3. Start the old `complaint-service` again, then the new one on another port against the same database. The gateway points at the old one.
4. Note the time of the new start. Submit W3 with `resolution_hours` 0. See W1 and W3 marked, W2 not, both first after "Refresh".
5. Through the old version: take and release W1 with the version read earlier (flag stays), close it, reopen as the author (flag cleared).
6. Once, the rollback of spec 5.4: stop the new one; the old one works on the migrated database and keeps the marks.

### 7.4 Performance, narrow (`risk.md` 4, not a load test)
New script `tests/perf/complaint-overdue.mjs`, using `build` and `save` of `complaint-data.mjs`; disposable stack as for `complaint-emails.mjs`; the script starts and stops `complaint-service` itself.

| Step | Action | Record and limit |
|---|---|---|
| 1 | Make 100,000 complaints, 10,000 of them active, unmarked and overdue (at least 20 `OPEN` in EX1's unit), the rest not eligible | Data counts |
| 2 | Drop `complaint_overdue`, create it with `\timing` | Build time (R-5), recorded |
| 3 | Start the service. At once: EX1 takes 20 in turn; one closing for an author; poll `pg_stat_activity` for the oldest transaction every 50 ms | All 20 answer 200, longest action under 4.8 s; longest job transaction; time to mark all (limit 15 min) |
| 4 | Wait for `outbox` to have no unpublished row | Time to empty; time to the closing email (R-4), recorded |
| 5 | `EXPLAIN (ANALYZE, BUFFERS)` of the job's query with nothing left to mark | Uses `complaint_overdue`; time recorded |
| 6 | Make 10,000 overdue again in a fresh database, send `SIGTERM` when the first 1,000 are marked, check, start again | Exit by itself; flags = entries = events at the stop; all marked once after the restart (AC-NFR-02) |

Each step is expected to take seconds to a few minutes; the durations are not measured yet. Separately run the adjusted `complaint-staff-reads.mjs` once (p95 under 500 ms, NFR-04). Note the machine. Security and accessibility passes: none (`risk.md` 4).

## 8. Test data and environment

PostgreSQL, RabbitMQ, MinIO, Mailpit; `COMPLAINT_TEST_DATABASE_URL`; new optional setting `COMPLAINT_OVERDUE_SECONDS` in `.env.example` (not a secret). Unique `@example.test` addresses, marker `MARKER-4471`, no real personal data. Each test deletes only what is in its own disposable database. City off for a tester: `UPDATE city SET status = 'DISABLED'` in the geo database, and back.

## 9. Gaps and SPEC-ISSUEs

Not automated: two versions side by side (AC-02b); the wall-time bounds of 15 minutes and the size 10,000 (7.4); the default interval of 5 minutes in real time; native review of the `uk` text.

P-1 to P-6 were settled on 2026-12-26, before the lock, with the proposed wording: they are about how to test, not what the product does. As found:

| ID | Where | Problem | Proposed wording |
|---|---|---|---|
| P-1 | Test conditions, AC-04, AC-05 | With `resolution_hours` 0 and the default or a 10 s interval the job marks a complaint before its card is open, so "overdue, unmarked" cannot be arranged | Add: "To keep complaints unmarked while preparing, set `COMPLAINT_OVERDUE_SECONDS=600`; a run happens at each start of the service, so restart it when the run is wanted." |
| P-2 | AC-01, AC-10 | A tester cannot make the job run at an exact second: the test clock keeps running, moving it starts no run, a restart resets it | Add to AC-01: "The exact second is proved by automated tests; at acceptance the card has no mark a few minutes before the deadline and has it within one interval after it." |
| P-3 | AC-02 | (1) No way is given to make W1 overdue by 3 days on 7a. (2) "No `COMPLAINT_OVERDUE_SECONDS` set" contradicts the normal upgrade: `ensure-env` adds missing lines of `.env.example`, here `300` | (1) "W1 submitted on the previous version with its test clock 17 days back". (2) "`COMPLAINT_OVERDUE_SECONDS` absent or 300, as `ensure-env` writes it" |
| P-4 | Test conditions | "Other database tables are only read" forbids what AC-01 (city off), AC-05 (holding a row), AC-07 (`resolution_hours` 48 and 24), AC-06 and AC-NFR-02 (hundreds of complaints) need | "Testers may also: set `resolution_hours` to any value and restore it; switch city A off and on in the geo database; hold a complaint row with `SELECT ... FOR UPDATE`; create bulk complaints with a generator script in a disposable database." |
| P-5 | AC-03 | Nobody keeps `complaint.overdue.v1`, so "published once" cannot be observed; "both at the same time" cannot be forced by hand | Add: "Proved by an automated test. By hand, a queue bound to the event before the run holds one message." |
| P-6 | AC-NFR-02 | 20 actions and a `SIGTERM` inside one run, probably seconds long, cannot be done by hand; a `SIGTERM` before the 20th answer would refuse requests | "When it is started, a script lets EX1 take 20 of them one after another while the first run goes, and after the 20th answer, the run still going, the process gets `SIGTERM`" |

No change of the criteria is needed for this, but for spec 4.2: the `overdue` entry can never be taken for a repeat already because it has no actor ID and another action; the missing `version` key is a second guard. A test asserts the empty payload, and no break of section 6 relies on it.

## 10. Totals

| Layer | Criteria | Parts in other layers |
|---|---|---|
| unit | 1 (AC-NFR-01) | AC-01a, AC-03a, AC-04a, AC-06a, AC-08a, AC-10a |
| integration | 10 (AC-01 to AC-08, AC-10, AC-NFR-02) | |
| contract | 0 | AC-03b |
| api | 1 (AC-09) | AC-07b (API-08) |
| e2e | 0 | existing suite rerun |
| acceptance-only | 0 | AC-02b, AC-NFR-02b |
| **Total** | **12** | |

Acceptance check: `ui` 7 (AC-01, AC-02, AC-04, AC-07, AC-08, AC-09, AC-10), `automated` 5 (AC-03, AC-05, AC-06, AC-NFR-01, AC-NFR-02). The charters still walk through transfer, return and restart of AC-05 and AC-NFR-02. E2E budget: 0.
