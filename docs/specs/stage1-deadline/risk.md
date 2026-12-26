# Risk triage: stage1-deadline (slice 7b)

Date: 2026-12-26, code at `8caab70` plus the working tree. Read-only: nothing was run. Inputs: REQUIREMENTS, `reviews/reconcile.stage1-deadline.md` (Q-1 to Q-4 and DF-01 to DF-11 accepted), both BA reports, targeted code reads. `spec.md` did not exist. `CS` is `services/complaint-service`.

## 1. Tier: Standard stays

| Critical trigger | Finding |
|---|---|
| Changes the rules of auth, permissions, personal data or money | No. No new endpoint, reader or personal data. Q-1 and Q-4 change a concurrency rule and a text |
| Migrates existing data | No: the migration adds one index. The first run sets `is_priority` on existing rows through the domain, with log and outbox (DF-03). This is the closest call: nobody can unset the mark by hand (DF-06), but it is the behaviour SLA-02 requires |
| Breaks a contract a deployed consumer uses | No. `complaint.overdue.v1` is new and no queue is bound to it |
| The human asks | No (DF-11) |

**The tier becomes Critical if the design** sets the flag in a migration, deletes or rewrites existing rows, or changes the payload of an existing event.

## 2. Risk labels

| Label | Applies | Evidence |
|---|---|---|
| `auth` | no | No route or permission changes; the job acts as `SYSTEM` |
| `pii` | no | Event and log carry IDs and times only (DF-04, invariant 8); residents see nothing new (Q-3) |
| `money` | no | No billing or entitlements |
| `data-integrity` | yes | Background bulk write beside staff actions, several instances, no version raise (Q-1), one index |
| `external-input` | no | Nothing new from users or third parties; one technical setting (DF-01) |
| `perf` | yes | New periodic query on `complaint`, unbounded first backlog, events in the shared outbox (DF-02, DF-03) |
| `ui` | yes, low | Time added to the deadline text in staff list and card (Q-4); the mark gets real data for the first time |
| `public-contract` | yes, internal | New event in `packages/contracts`, new setting `COMPLAINT_OVERDUE_SECONDS` |

## 3. High risks

| ID | Risk | What the spec or plan must settle |
|---|---|---|
| R-1 | Without a version raise the current save path cannot be used: `saveChange` calls `updateComplaint`, which requires `version = new - 1` (`complaint-rows.ts`), and `markOverdue` raises it. It also removes a safety net: that check would no longer catch a writer that saves a stale `is_priority = false` over the mark | A separate statement for the job that changes only `is_priority`, under the row lock, repeating "active and not marked". The domain returns the same version. Every other writer must build its change from the row read under `FOR UPDATE` (staff actions, reopening and access changes do today). Test both orders: job then action with the old version, action then job. No `version` key in the log payload (`repeat.ts` readers match on it). The event carries the unchanged version, so two events can share it: state that consumers must not order or deduplicate by it |
| R-2 | "One that fails does not stop the others" (DF-02) does not come free: an error aborts the whole PostgreSQL transaction, and the same oldest rows return in the next batch. `Background` repeats at once when the work returns `true`, so failing or skipped rows can make a tight loop | Savepoint or own transaction per complaint; how later rows are reached when 100 or more fail; go on at once only when something was marked; one failure line per complaint ID per run, without the database message |
| R-3 | The job holds rows that staff requests wait for (4.8 s budget). A job that waits for a row while holding others can deadlock with account deletion or a blocked executor, which lock several | `FOR UPDATE SKIP LOCKED`, at most 100 per transaction, no call to another service inside it, "now" from `Clock` |
| R-4 | First run: all old overdue complaints are written at once, and their events wait in the outbox before later ones. The relay sends 50 per transaction, oldest first, so a closing email waits behind the backlog. The effect is expected to be small (no queue bound, nothing consumed) but is not measured. Release of complaints to residents still waits for this step, so a large production backlog is unlikely | Accept the delay and record it, or bound the rate. No reordering of the outbox. Measure once (section 4). Marks and events stay after a rollback: say so |
| R-5 | A plain `CREATE INDEX` in the drizzle transaction blocks writes to `complaint` until built; requests give up after 5 s. A journal `when` not above 1798207200000 skips the migration on existing databases | Accept the short block at this size, or document that the migration runs with the service stopped (`CONCURRENTLY` does not work in the migrator's transaction). The partial index condition appears literally in the query. Add the index to `upgrade-rows.spec.ts` |
| R-6 | SLA-02 stops silently if the job is not registered in `startComplaintService`, or the interval is wrong. Tests that call the job directly would not see it, and there is no alert until slice 9 (DF-09) | One test through the started service with a short interval (API-08). Refuse to start above 600 s. Do not move the clock in the shared API stack; set `due_at` of the test's own complaint |
| R-7 | The job changes data that other tests and scripts own: `tests/perf` creates old active complaints that will all be marked, so earlier measured data plans no longer hold | Adjust the scripts' deadlines; name them in the plan |

## 4. Required specialist passes

| Pass | Required? | Triggered by | Focus |
|---|---|---|---|
| security | **no** | none | No auth, personal data or external input. Code review and a contract test check that event and log lines hold IDs and times only |
| performance | **yes**, narrow | perf, data-integrity | R-3 to R-5 on the local stack with own data: a backlog of a few thousand overdue complaints. Time to mark all, longest batch transaction, a staff action during the run, query plan of the idle run (uses the new index), time until the outbox is empty and a closing email leaves, index build time. Not a load test |
| accessibility | **no** | `ui` is one longer text | Icon, word and layout were built and checked in 6a. Story and component tests cover date with time in `uk` and `en`; charter 4 covers narrow screens. NFR-03 stays in slice 9 |

## 5. NFR criteria needed

The business set has 11 criteria, so add at most one and merge the rest.

1. **Backlog (merge into draft AC-3).** With 1,000 complaints already overdue at start, all are marked within 15 minutes, and a staff action sent during the run succeeds the first time. The figure 1,000 is a proposal.
2. **Failure isolation (new, the 12th).** When marking one complaint fails, the others are still marked in the same run, the failure is logged with its ID, and the job runs again after the normal interval.
3. **Content (merge into draft AC-4).** The event and the job's log lines hold no text, resident ID or staff ID.

Recorded as **not in this slice** (to the spec or backlog):
- alert for a stopped job, metrics (slice 9); until then a silent stop shows only in logs;
- emails or other notice about an overdue complaint (DF-10); help sentence (slice 8c);
- settings screen for the deadline (8b, SLA-05), deadline or mark for residents (Q-3);
- analytics consumer of the event, and replay of events published before it exists;
- live update of an open list or card, a stable order across pages (DF-08);
- load test (slice 9).

## 6. Exploratory charters

1. Explore working on a card (take, return, transfer, close with large files) with two sessions and deadlines set to pass during the work, to discover refusals, a lost mark, or a screen that stays wrong after the action.
2. Explore a priority complaint through transfer, automatic return of a blocked executor, closing, reopening and a second deadline, to discover a mark that stays, disappears or returns wrongly, and confusing history.
3. Explore a restart and an upgrade with several hundred overdue complaints (unrouted, unmoderated, switched-off city, deleted author) while staff work and a complaint is closed, to discover missed rows, errors on screens or a late email.
4. Explore list and card in `uk` and `en` at 360 px and in a browser with another time zone, with deadlines near midnight and near a clock change, to discover a time that disagrees with the moment the mark appears.
5. Explore paging and "Priority only" in each staff role while the job marks complaints, to discover complaints that stay missing after "Refresh" or appear outside the person's units or city.
