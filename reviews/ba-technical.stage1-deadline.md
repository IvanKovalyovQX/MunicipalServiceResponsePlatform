# BA technical review: stage1-deadline (slice 7b)

Date: 2026-12-26 · HEAD `8caab70` plus the working tree · Verdict: **MINOR QUESTIONS**

**In short.** The domain rule, columns, sorting, cursor, filter, badge, history text and reopening exist and match the requirements. Missing are the job, its save path, the event `complaint.overdue.v1`, an index and a setting. The slice fits in `complaint-service` and `packages/contracts`; the portal needs no product change. The main decision is whether the job raises the `version` that staff actions check (Q-1).

`CS` below is `services/complaint-service`.

## 1. Inputs reviewed

- `docs/app-core/`: REQUIREMENTS sections 4, 5, 7.2; ARCHITECTURE sections 5, 9, 10, 12; TESTING; SLICES; app.md. `docs/PROJECT-SPECIFICATION.md` sections 1, 3.1, 3.4, 3.6, 3.7, 7.
- `docs/specs/stage1-queue/spec.md` and `docs/specs/stage1-moderation/spec.md`, only where they concern versions, order and the job.
- `CS`: domain, staff actions and reads, reopening, row mapping, locks, outbox, background loops, entry points, migrations 0000 to 0002, test harness.
- `packages/contracts` (events, OpenAPI), the outbox relay in `packages/service-kit`, portal list, card and history, i18n, help articles, `tests/api/stack`, `tests/perf`.

Everything below comes from reading. Nothing was run: no tests, no query plans, no timings.

## 2. Requirement to implementation map

| ID | Exists (evidence) | Missing | Status |
|---|---|---|---|
| SLA-01 | `submitComplaint` sets `slaStartedAt` and `dueAt = now + resolutionHours` (`CS/src/domain/submit.ts`); the catalog's initial value is `14 * 24`; card test expects 336 h | Nothing | IMPLEMENTED |
| SLA-02 | `isOverdue` (`now >= dueAt`, active only) and `markOverdue` with unit tests for 1 s before, exactly at and 1 s after the deadline | Job, query, save path, event, index, setting. `markOverdue` has no production caller | PARTIALLY IMPLEMENTED |
| SLA-03 | Order in `postgres-staff-reads.ts`; flag icon plus the word "Priority" in `apps/service-portal/src/complaints/facts.tsx`, used by list and card; `uk` and `en` texts; filter | Real data that sets it | IMPLEMENTED on the screen, never seen with real data |
| SLA-04 | `reopen` in `CS/src/domain/transitions.ts`: new `slaStartedAt` and `dueAt`, `isPriority: false`; `reopen.spec.ts` proves it on the database | A second overdue cycle after reopening has no test | IMPLEMENTED |
| PRT-02 | `ORDER BY (NOT is_priority), created_at, id`; the queue indexes of migration 0001 have the same order; the cursor holds the priority group, time and ID | Behaviour when the job runs between two pages (C-5) | IMPLEMENTED |

Also ready: the log action `overdue` with actor `SYSTEM` in OpenAPI and in the portal history ("Became a priority" / "Набуло пріоритету"). `complaint_log.action` has no CHECK constraint, so the table needs no change.

## 3. Feasibility and boundaries

- **Size:** one service, one shared package, no new dependency, no new endpoint and so no new permission-matrix row. It should fit in 12 criteria.
- **Runner:** `Background.every` (`CS/src/infrastructure/background.ts`) runs at once on start, never overlaps itself, logs a failure and goes on, and repeats immediately when the work returns `true`. This covers restarts and large backlogs.
- **Several instances:** ARCHITECTURE 10 prescribes `FOR UPDATE SKIP LOCKED`; the outbox already uses it.
- **Clock:** `buildComplaintService` receives a `Clock`. The query must take "now" from it, not from SQL `now()`, or tests cannot control the job.
- **Settings per complaint:** `due_at` is stored on the row, so the job needs no catalog call and works while the catalog is down. A later change of the setting (8b) cannot move existing deadlines.
- **Time zones:** the deadline is an absolute 336 hours, so clock changes do not affect the rule. The portal shows only the day, in the city's zone.
- **No enterprise or edition split** exists in this repository.

## 4. Conflicts and gaps

**C-1 (HIGH). The job would make staff actions fail.** `markOverdue` raises `version`, and `requireAllowed` refuses any action with an older one. An executor who opened the card before the deadline then gets 409 on take, close, reject, return or transfer, although no person changed anything. Closing is the worst case: it checks, records the attempt, attaches evidence and only then saves, so the job can land in between. Nothing is lost, because the portal keeps text and files and a retry works. Moderation was deliberately built not to do this (6b spec, "Independence"). See Q-1.

**C-2 (HIGH). Saving an overdue change fails today.** `saveChange` always calls `toChangeEvent`, which throws `No event for overdue`. `complaint.overdue.v1` is in ARCHITECTURE 9 but not in `packages/contracts/src/events.ts`. The contract comes first, including its snapshot. No queue is bound to it, as with `complaint.taken.v1`, so the message is dropped after publishing; the row stays in `outbox`. See Q-2.

**C-3 (MEDIUM). No index serves the job.** No index contains `due_at`. Every run would scan the active complaints. A partial index on `(due_at, id)` for active complaints without priority fits; the query must repeat the index condition literally, as the comment in `postgres-staff-reads.ts` explains. A plain `CREATE INDEX` blocks writes to `complaint` while it is built, as in migrations 0001 and 0002.

**C-4 (MEDIUM). Batch size and one bad row.** Staff requests wait for rows that the job holds and have 4.8 s in total. One transaction for a whole backlog would make them time out. Also, if one row always fails, a batch ordered by `due_at` rolls back and meets the same row again, so nothing behind it is ever marked. Batches must be small, and one failure must not stop the others. See Q-4.

**C-5 (MEDIUM). A complaint can be missed between two pages.** If the job marks a complaint that lies after the reader's cursor, it moves in front of the cursor and is not on the next page. "Refresh" or returning to the window reads all pages again. The accepted 6a spec (4.5) already allows this. It is most visible in the first run after the upgrade. See Q-5.

**C-6 (MEDIUM). First run after the upgrade.** Every active complaint already past its deadline is marked at once, each with a log entry and an event. The log time is the time of marking, not the deadline. The relay publishes 50 events at a time in order of time, so a large backlog can delay `complaint.closed.v1` and its email. A migration must not set the flag instead: that would skip the domain, the log and the outbox. See Q-6.

**C-7 (MEDIUM). Nothing would notice a stopped job.** ARCHITECTURE 12 asks for an alert on "a stopped deadline job", but the repository has no metrics or alerting; only JSON log lines exist. See Q-7.

**C-8 (LOW). The interval can break SLA-02.** ARCHITECTURE says every 5 minutes, which leaves room for a missed run. `readSeconds` accepts up to 86,400 s, so a setting could silently exceed 15 minutes. See Q-3.

**C-9 (LOW). Closed and rejected complaints keep the priority.** `close` and `reject` leave `isPriority` as it is, so lists of closed complaints also show priority ones first, with the badge. An accepted card story expects the badge on a closed complaint. The other way round, a complaint closed after its deadline but before the next run never gets the flag, so stage 2 must count lateness from `dueAt` and `closedAt`, which `complaint.closed.v1` holds. See Q-8.

### Races

All of these hold the complaint row with `FOR UPDATE` and read it again under the lock.

| Race | Result |
|---|---|
| Take, return, transfer | Both changes survive in either order. A transfer keeps deadline and priority; the event names the unit at the time of marking |
| Close, reject | If the action is first, the row is no longer active and is skipped. If the job is first, see C-1 |
| Reopen | A closed complaint is never marked, so the author's version stays valid. After reopening `due_at` is in the future |
| Moderation | Separate version and columns; no effect |
| Account deletion, blocked executor | They lock several complaints and wait. The job must never wait for a row while holding others; `SKIP LOCKED` ensures that |
| Two instances | Each takes other rows. A skipped row is found in the next run |

## 5. Specification and implementation drift

| Where | Says | Code | Correct side |
|---|---|---|---|
| PROJECT-SPECIFICATION 1, 3.6 | Moderation and reopening are not built | Built in `475f306` | Code. The change history says that 6b is still to be described |
| PROJECT-SPECIFICATION 3.4 | Reopening "exists only in the model" | `POST /complaints/{id}/reopen` works | Code |
| PROJECT-SPECIFICATION 3.4, 3.7 | No job runs `markOverdue`; nothing sets the priority | The same | Both; update after this slice |
| PROJECT-SPECIFICATION 3.4 | Each change raises a version | A moderation decision does not raise `version` | Code; Q-1 A adds a second exception |
| ARCHITECTURE 9, 10 | Event and 5-minute job, no list of event fields | Neither exists | ARCHITECTURE is the target; add the fields |

For reopening, rely on the code and the 6b spec, not on PROJECT-SPECIFICATION.

## 6. Regression risks

1. **`upgrade-rows.spec.ts` will fail.** It drops a fixed list of indexes and runs all later migrations again. A new index must be added to that list, or `CREATE INDEX` reports that it already exists.
2. **Moving the clock in the API suite.** `main.test.ts` moves the clock of the whole service, and API tests run in parallel. A jump past 14 days would mark the complaints of every other test, and marking cannot be undone. No API test moves this clock today. For API-08, set `due_at` of the test's own complaint by SQL and use a 1 s interval in `tests/api/stack/env.ts`. Leave the clock to integration tests, which have their own database.
3. **Performance scripts.** `complaint-staff-reads.mjs` and `complaint-moderation-reads.mjs` create active complaints up to 700 days old. With the job running most of them become priority, so the planned 500 priority rows no longer hold. The scripts need future deadlines or a new data plan.
4. **New required setting.** `Settings` is built by hand in the test harness and in `child.ts`; `.env.example`, `settings.spec.ts` and `scripts/env-file.spec.mjs` list the times.
5. **Domain test.** `transitions.spec.ts` expects version 4 after `markOverdue`; Q-1 A changes that expectation.
6. **Rollback.** The previous version ignores the index, already knows the log action and the flag, and its relay publishes any stored event type. Marked complaints keep their priority; new ones are no longer marked. No data has to be reverted.

## 7. Open questions

**Q-1. Does becoming a priority raise the complaint's `version`?**
- A. No. The job writes only the flag, a log entry and an event, under the row lock. No staff action fails because of it. Cost: its own UPDATE statement, one changed unit test, and an event whose `version` equals that of the previous change.
- B. Yes, as `markOverdue` does now. Least code. Cost: a person working at the moment of the deadline gets "This complaint has changed" and must send again.
- **Recommended: A.** It follows the accepted rule for moderation, and the deadline is when people are most likely to be closing. The log payload must then have no key `version`.

**Q-2. What does `complaint.overdue.v1` hold, and is it published before anything reads it?**
- A. Publish now: the usual place fields and `version`, plus `slaStartedAt` and `dueAt`.
- B. Add the event in stage 2 with analytics.
- **Recommended: A.** ARCHITECTURE 10 requires it, and the other complaint events already work this way. `dueAt` tells a second overdue period after a reopening from the first. With B, changes made until stage 2 leave no event.

**Q-3. How often does the job run?**
- A. Every 5 minutes by default, technical setting `COMPLAINT_OVERDUE_SECONDS`, refused above 600.
- B. Fixed at 5 minutes. C. Every 15 minutes.
- **Recommended: A.** Tests need a short interval, and the limit leaves time for the run itself. C cannot keep the promise of 15 minutes.

**Q-4. How is a large backlog handled?**
- A. Up to 100 complaints per transaction, oldest deadline first, repeated at once while batches are full; a complaint that fails is logged by ID and does not stop the others.
- B. One transaction per complaint. C. Everything in one transaction.
- **Recommended: A.** 100 is the batch size of the existing release job; the test plan should measure how long rows stay locked. B is simpler and also acceptable if it is fast enough. C blocks staff.

**Q-5. Is the paging behaviour of C-5 accepted?**
- A. Yes, as in the 6a spec: a complaint may be missed until the list is read again, and duplicates are dropped by the screen.
- B. Freeze the order for a reader with a snapshot.
- **Recommended: A.** B needs a new cursor and stored state for a rare case that a refresh repairs.

**Q-6. What happens to complaints that are already overdue at the upgrade?**
- A. The first run marks them like any other, with the time of marking in the log.
- B. Mark only complaints whose deadline passes after the upgrade.
- **Recommended: A.** SLA-02 has no exception for older complaints.

**Q-7. How is a stopped job noticed in this slice?**
- A. One log line per run that marked something, with the count, and an error line on failure; the alert goes to slice 9.
- B. Build the alert now.
- **Recommended: A.** There is no monitoring to connect an alert to. Consequence: until slice 9 a silent stop is seen only by reading logs.

**Q-8. Do closed and rejected complaints keep the priority mark?**
- A. Yes, as now. B. Remove it at closing and rejection.
- **Recommended: A.** It is accepted behaviour and shows that the deadline was missed. B changes closed slices.

## 8. Lower-priority notes

- A background change has no request, so each marked complaint needs a new random `correlationId`; the event schema requires a UUID.
- The new entry in the drizzle journal needs a `when` later than 1798207200000, or the migration is skipped on existing databases.
- Unrouted complaints and those of switched-off cities or inactive units are active too, so SLA-02 applies to them.
- Between the deadline and the next run the card shows a past date without the badge. This is within the 15 minutes.
- A reopened complaint keeps its submission date, so it returns near the top of the non-priority group. This follows PRT-02 literally.
- The help articles already say that priority complaints come first. Explaining when that happens belongs to 8c.

## 9. Not inspected

Query plans and timings, the Pact broker, citizen screens beyond a text search, analytics (not built), and `reviews/ba-business.stage1-deadline.md`, which was not opened.

## 10. Readiness verdict

**MINOR QUESTIONS.** Nothing blocks the slice technically. Q-1 needs a human answer before the specification, because it changes a documented rule. Q-2 to Q-8 can be approved as recommended.
